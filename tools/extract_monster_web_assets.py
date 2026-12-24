#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Read-only pure-Python extractor for Swordash Monster / Elite / Boss Spine 4.1 bundles:
  -> public/assets/monsters/spine/<id>.{skel,atlas,png}
  -> public/assets/monsters/monster_manifest.json

100% READ-ONLY on all original APKs, bundles, and config files.
For bundles where spine41_core.py hits newer Spine 4.1 attachment types, the raw
.skel/.atlas/.png are still exported faithfully and skins/animations are populated
at runtime by @esotericsoftware/spine-webgl via onSkeletonLoaded().
"""
import json
import os
import struct
import sys

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
WIKI_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SW_DIR = os.path.abspath(os.path.join(WIKI_DIR, ".."))
TOOLS_DIR = os.path.join(SW_DIR, "tools")
KIT_DIR = os.path.join(TOOLS_DIR, "skin_template_kit")
RAW_ASSETS_DIR = os.path.join(SW_DIR, "reference", "source_extracted", "04_Extracted_Raw_APK", "assets")
CFG_DIR = os.path.join(SW_DIR, "reference", "config_raw")

sys.path.insert(0, TOOLS_DIR)
sys.path.insert(0, KIT_DIR)
sys.path.insert(0, SCRIPT_DIR)

import build_icons_v243 as b
import spine41_core as sc
from export_all_game_images import decode_texture_to_rgba
from extract_pet_web_assets import detect_pma, encode_rgba_png_topdown, read_tsv

OUT_MONSTERS = os.path.join(WIKI_DIR, "public", "assets", "monsters")
OUT_MONSTER_SPINE = os.path.join(OUT_MONSTERS, "spine")

# (id, ab_file, display_name_vi, tier, tier_label, prefab_prefix)
MONSTER_BUNDLES = [
    ("base_zombie", "battle_character_base_zombie.ab", "Zombie Thường", "normal", "Quái thường", "base_zombie/"),
    ("base_zombie_res", "battle_character_base_zombie_res.ab", "Zombie Biến Thể", "normal", "Quái thường", "base_zombie/"),
    ("base_mob", "battle_character_base_mob.ab", "Quái Cận Chiến (Mob)", "normal", "Quái thường", "base_mob/"),
    ("base_tank", "battle_character_base_tank.ab", "Quái Giáp Nặng (Tank)", "normal", "Quái thường", "base_tank/"),
    ("base_venom", "battle_character_base_venom.ab", "Quái Độc (Venom)", "normal", "Quái thường", "base_venom/"),
    ("base_witch", "battle_character_base_witch.ab", "Phù Thủy (Witch)", "normal", "Quái thường", "base_witch/"),
    ("base_giant", "battle_character_base_giant.ab", "Quái Khổng Lồ (Giant)", "normal", "Quái thường", "base_giant/"),
    ("base_fireman", "battle_character_base_fireman.ab", "Lính Cứu Hỏa (Fireman)", "normal", "Quái thường", "base_fireman/"),
    ("elite_fatkun", "battle_character_elite_fatkun.ab", "Tinh Anh · Fatkun", "elite", "Tinh anh", "elite_fatkun/"),
    ("elite_sawhead", "battle_character_elite_sawhead.ab", "Tinh Anh · Đầu Cưa", "elite", "Tinh anh", "elite_sawhead/"),
    ("boss_woodtomb", "battle_character_boss_woodtomb.ab", "Boss · Mộ Gỗ", "boss", "Boss", "boss_woodtomb/"),
    ("boss_sissiors", "battle_character_boss_sissiors.ab", "Boss · Kéo", "boss", "Boss", "boss_sissiors/"),
    ("boss_berserker", "battle_character_boss_berserker.ab", "Boss · Cuồng Chiến", "boss", "Boss", "boss_berserker/"),
    ("boss_power", "battle_character_boss_power.ab", "Boss · Power", "boss", "Boss", "boss_power/"),
    ("boss_faker", "battle_character_boss_faker.ab", "Boss · Faker", "boss", "Boss", "boss_faker/"),
    ("boss_magician", "battle_character_boss_magician.ab", "Boss · Pháp Sư", "boss", "Boss", "boss_magician/"),
]


def classify_monster_anim(name: str) -> str:
    n = name.lower()
    if n in ("idle", "idle_1", "idle_2", "stand", "come", "born", "show"):
        return "lobby"
    if any(n.startswith(p) for p in ("walk", "run", "move", "jump", "dash", "flash", "fly", "down")):
        return "move"
    if any(n.startswith(p) for p in ("attack", "atk", "skill", "cast", "ult", "charge", "throw", "boom", "shoot")):
        return "attack"
    if any(n.startswith(p) for p in ("hit", "hurt", "dead", "die", "stun", "fall", "break")):
        return "hit_dead"
    return "other"


def load_character_summary():
    _, rows = read_tsv(os.path.join(CFG_DIR, "character.txt"))
    return rows


def extract_one_monster(mid: str, ab_name: str, name_vi: str, tier: str, tier_label: str, prefab_prefix: str, char_rows: list):
    ab_path = os.path.join(RAW_ASSETS_DIR, ab_name)
    assert os.path.isfile(ab_path), f"Missing bundle: {ab_path}"
    raw = open(ab_path, "rb").read()
    ur, nodes, st = b.decode_unityfs_bundle(raw)

    ress_map = {}
    for n in nodes:
        if n[0].endswith(".resS") or n[0].endswith(".resource"):
            ress_map[n[0]] = st[n[1] : n[1] + n[2]]
    default_ress = next(iter(ress_map.values()), b"")

    cab = next(st[n[1] : n[1] + n[2]] for n in nodes if not (n[0].endswith(".resS") or n[0].endswith(".resource")))
    _, doff, _, _, objs = b.parse_sf_layout(cab)

    at_txt = ""
    sk_raw = b""
    tex_meta = None

    for o in objs:
        pl = cab[doff + o["bstart"] : doff + o["bstart"] + o["bsize"]]
        if o["cid"] == 49:
            nl = struct.unpack_from("<I", pl, 0)[0]
            nm = pl[4 : 4 + nl].decode("utf-8", "replace")
            p2 = (4 + nl + 3) & ~3
            sl = struct.unpack_from("<I", pl, p2)[0]
            if nm.endswith(".atlas"):
                at_txt = pl[p2 + 4 : p2 + 4 + sl].decode("utf-8", "replace")
            elif nm.endswith(".skel"):
                sk_raw = pl[p2 + 4 : p2 + 4 + sl]
        elif o["cid"] == 28 and tex_meta is None:
            nl = struct.unpack_from("<I", pl, 0)[0]
            tname = pl[4 : 4 + nl].decode("utf-8", "replace")
            p = (4 + nl + 3) & ~3
            if p + 112 > len(pl):
                continue
            w, h, csz, _mip, fmt = struct.unpack_from("<5I", pl, p + 8)
            if w <= 0 or h <= 0 or csz <= 0:
                continue
            sd_off, sd_sz = struct.unpack_from("<QI", pl, p + 96)
            chunk = None
            if sd_sz == csz and sd_off + sd_sz <= len(default_ress):
                chunk = default_ress[sd_off : sd_off + sd_sz]
            elif sd_sz == 0:
                for off in range(p + 60, len(pl) - csz - 4, 4):
                    if struct.unpack_from("<I", pl, off)[0] == csz and off + 4 + csz <= len(pl):
                        chunk = pl[off + 4 : off + 4 + csz]
                        break
            if chunk is not None:
                rgba = decode_texture_to_rgba(w, h, fmt, chunk)
                if rgba is not None:
                    tex_meta = (tname, w, h, fmt, rgba)

    assert sk_raw and at_txt and tex_meta, f"Incomplete Spine bundle in {ab_name}"
    _, tw, th, fmt, rgba = tex_meta
    # Avoid false-positive PMA when fully transparent background pixels carry white/non-zero RGB
    has_dirty_zero_alpha = any(
        rgba[i + 3] == 0 and (rgba[i] > 8 or rgba[i + 1] > 8 or rgba[i + 2] > 8)
        for i in range(0, len(rgba), 4 * 256)
    )
    is_pma = False if has_dirty_zero_alpha else detect_pma(rgba)

    skel_file = f"{mid}.skel"
    atlas_file = f"{mid}.atlas"
    tex_file = f"{mid}.png"

    atlas_lines = at_txt.replace("\r\n", "\n").split("\n")
    for idx, ln in enumerate(atlas_lines):
        if ln.strip():
            atlas_lines[idx] = tex_file
            break
    atlas_norm = "\n".join(atlas_lines)

    with open(os.path.join(OUT_MONSTER_SPINE, skel_file), "wb") as f:
        f.write(sk_raw)
    with open(os.path.join(OUT_MONSTER_SPINE, atlas_file), "w", encoding="utf-8", newline="\n") as f:
        f.write(atlas_norm)
    with open(os.path.join(OUT_MONSTER_SPINE, tex_file), "wb") as f:
        f.write(encode_rgba_png_topdown(tw, th, rgba))

    skins = []
    anims = []
    spine_ver = "4.1"
    parsed_ok = False
    try:
        sk = sc.FullSkel41(sk_raw)
        sk.parse()
        spine_ver = sk.version
        skins = [s["name"] for s in sk.skins if s["name"] != "default"]
        anims = [{"name": an, "group": classify_monster_anim(an)} for an in sk.animations.keys()]
        parsed_ok = True
    except Exception as ex:
        print(f"  [WARN] {mid}: runtime-only meta ({ex})")

    # Gather basic game config stats/count from character.txt
    matched = [r for r in char_rows if (r.get("prefab") or "").strip().startswith(prefab_prefix) and (r.get("type") or "").strip() == "monster"]
    variant_count = len(matched)
    sample = matched[0] if matched else None
    stats_hint = {}
    if sample:
        if (sample.get("wSpeed") or "").strip():
            stats_hint["walkSpeed"] = sample["wSpeed"].strip()
        if (sample.get("rSpeed") or "").strip():
            stats_hint["runSpeed"] = sample["rSpeed"].strip()
        if (sample.get("scale") or "").strip():
            stats_hint["scale"] = sample["scale"].strip()
    if variant_count > 0:
        stats_hint["configVariants"] = str(variant_count)

    def_anim = "idle"
    if anims and not any(a["name"] == "idle" for a in anims):
        def_anim = next((a["name"] for a in anims if "idle" in a["name"].lower() or "walk" in a["name"].lower()), anims[0]["name"])
    def_form = skins[0] if skins else "default"

    print(f"  [MONSTER] {mid:16s} {tw}x{th} fmt={fmt} pma={is_pma} parsed={parsed_ok} skins={len(skins)} anims={len(anims)} cfg={variant_count}")
    return {
        "id": mid,
        "name": name_vi,
        "tier": tier,
        "tierLabel": tier_label,
        "bundleFile": ab_name,
        "skelFile": skel_file,
        "atlasFile": atlas_file,
        "textureFile": tex_file,
        "textureSize": [tw, th],
        "pma": is_pma,
        "spineVersion": spine_ver,
        "skins": skins,
        "animations": anims,
        "defaultForm": def_form,
        "defaultAnim": def_anim,
        "stats": stats_hint,
    }


def main():
    os.makedirs(OUT_MONSTER_SPINE, exist_ok=True)
    char_rows = load_character_summary()
    monsters = []
    for mid, ab_name, name_vi, tier, tier_label, pref in MONSTER_BUNDLES:
        monsters.append(extract_one_monster(mid, ab_name, name_vi, tier, tier_label, pref, char_rows))
    out_json = os.path.join(OUT_MONSTERS, "monster_manifest.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump({"monsters": monsters}, f, ensure_ascii=False, indent=2)
    print(f"\nDONE! {len(monsters)} monsters -> {out_json}")


if __name__ == "__main__":
    main()
