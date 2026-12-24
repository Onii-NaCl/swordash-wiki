#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Read-only pure-Python extractor: Swordash/assets/battle_character_hero01.ab
-> Swordash/wiki_web/public/assets/spine/{unit_hr.skel, unit_hr.atlas, unit_hr.png, hero01_manifest.json}
+ copies uploaded Swordash(1).jpg -> Swordash/wiki_web/public/favicon.jpg.

Zero external dependencies (no Pillow / numpy / UnityPy).
100% READ-ONLY on all game bundles and config_raw files.
"""
import json
import os
import shutil
import struct
import sys
import zlib

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
WIKI_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SW_DIR = os.path.abspath(os.path.join(WIKI_DIR, ".."))
TOOLS_DIR = os.path.join(SW_DIR, "tools")
KIT_DIR = os.path.join(TOOLS_DIR, "skin_template_kit")
CFG_DIR = os.path.join(SW_DIR, "reference", "config_raw")

sys.path.insert(0, TOOLS_DIR)
sys.path.insert(0, KIT_DIR)

import build_icons_v243 as b
import spine41_core as sc

AB_HERO01 = os.path.join(SW_DIR, "assets", "battle_character_hero01.ab")
OUT_SPINE = os.path.join(WIKI_DIR, "public", "assets", "spine")
OUT_FAVICON = os.path.join(WIKI_DIR, "public", "favicon.jpg")
FAVICON_SRC = (
    r"C:\Users\PC\.gemini\antigravity\brain\895477d4-7b88-4efd-8c34-a353d07fa558"
    r"\.user_uploaded\media_1798037321512_7b871312.jpg"
)

# Verified mod weapon mappings (from Swordash/tools/beta_532_rows.py & build_hero_weapons_v243.py)
MOD_WEAPON_META = {
    "weapon/weapon18": {"id": "1010", "name": "Kiếm Giả Mạo", "enName": "weapon_x_faker", "source": "Mod v2.4.3"},
    "weapon/weapon19": {"id": "1011", "name": "Lưỡi Hái Hồn", "enName": "weapon_x_blackghost", "source": "Mod v2.4.3"},
    "weapon/weapon20": {"id": "1012", "name": "Huyết Kiếm (1012)", "enName": "weapon_x_crimson", "source": "Mod v2.4.4"},
    "weapon/weapon21": {"id": "1013", "name": "Elucidator", "enName": "weapon_x_elucidator", "source": "Mod v2.4.5"},
    "weapon/weapon22": {"id": "533", "name": "Dark Repulser", "enName": "Equipment_Disc_dark_repulser", "source": "Mod v2.4.5"},
    "weapon/weapon23": {"id": "1014", "name": "Tia chớp", "enName": "weapon_x_tiachop", "source": "Mod v2.4.7"},
}

SERIES_LABELS = {
    "sailor": "Thủy thủ (Sailor)",
    "maid": "Hầu gái (Maid)",
    "swim": "Đồ bơi (Swim)",
    "sport": "Thể thao (Sport)",
    "bunny": "Thỏ (Bunny)",
    "samurai": "Samurai",
    "faker": "Faker",
    "chp": "Chữ thập / CHP",
    "ink": "Thủy mặc (Ink)",
    "mod": "Mod",
}


def png_chunk(chunk_type: bytes, data: bytes) -> bytes:
    crc = zlib.crc32(chunk_type + data) & 0xFFFFFFFF
    return struct.pack(">I", len(data)) + chunk_type + data + struct.pack(">I", crc)


def encode_rgba_png_topdown(width: int, height: int, rgba_bottom_up: bytes) -> bytes:
    stride = width * 4
    expected = stride * height
    assert len(rgba_bottom_up) == expected, f"RGBA len {len(rgba_bottom_up)} != {expected}"
    raw = bytearray((stride + 1) * height)
    dst = 0
    for y in range(height):
        src_y = height - 1 - y
        src_off = src_y * stride
        raw[dst] = 0  # filter type 0 (None)
        raw[dst + 1 : dst + 1 + stride] = rgba_bottom_up[src_off : src_off + stride]
        dst += stride + 1
    compressed = zlib.compress(bytes(raw), level=6)
    ihdr = struct.pack(">IIBBBBB", width, height, 8, 6, 0, 0, 0)
    return (
        b"\x89PNG\r\n\x1a\n"
        + png_chunk(b"IHDR", ihdr)
        + png_chunk(b"IDAT", compressed)
        + png_chunk(b"IEND", b"")
    )


def detect_pma(rgba: bytes) -> tuple[bool, int, int]:
    """Empirically detect premultiplied alpha by sampling semi-transparent pixels."""
    semi = 0
    exceed = 0
    step = 4 * 16  # sample every 16th pixel for speed
    for i in range(0, len(rgba), step):
        a = rgba[i + 3]
        if 8 < a < 245:
            semi += 1
            if rgba[i] > a + 3 or rgba[i + 1] > a + 3 or rgba[i + 2] > a + 3:
                exceed += 1
    if semi == 0:
        return False, 0, 0
    return (exceed / semi) < 0.02, semi, exceed


def read_tsv(path: str):
    if not os.path.isfile(path):
        return [], []
    with open(path, "r", encoding="utf-8", errors="replace") as f:
        lines = [ln.rstrip("\r\n") for ln in f]
    if len(lines) < 3:
        return [], []
    headers = lines[1].split("\t")
    rows = []
    for ln in lines[3:]:
        if not ln.strip():
            continue
        vals = ln.split("\t")
        if len(vals) < len(headers):
            vals.extend([""] * (len(headers) - len(vals)))
        rows.append(dict(zip(headers, vals)))
    return headers, rows


def load_lang_map():
    _, rows = read_tsv(os.path.join(CFG_DIR, "language.txt"))
    mp = {}
    for r in rows:
        name = (r.get("name") or "").strip()
        if not name:
            continue
        vi = (r.get("viVN") or "").strip()
        en = (r.get("enUS") or "").strip()
        mp[name] = (vi, en)
    return mp


def parse_tex2d_wh_fmt(payload: bytes):
    nl = struct.unpack_from("<I", payload, 0)[0]
    p = (4 + nl + 3) & ~3
    # Unity 2022.3 Texture2D: m_ForcedFallbackFormat(4), m_DownscaleFallback(1->4), m_IsAlphaChannelOptional(1->4)
    p += 4 + 4  # skip fallback fields (4 + 1 + 1 padded to 4)
    w, h, complete_sz, mips_stripped, tex_fmt = struct.unpack_from("<IIIII", payload, p)
    return payload[4 : 4 + nl].decode("utf-8", "replace"), w, h, complete_sz, tex_fmt


def classify_anim(name: str) -> str:
    if name in ("idle", "idle_outdoor", "idle_outdoor_short", "stand"):
        return "lobby"
    if name in ("run", "dash", "dash_execute", "float_1", "float_2", "stairs_on", "stairs_off", "walk_off", "come_1", "motor_come", "motor_on", "motor_off"):
        return "move"
    if name.startswith("attack_skill_"):
        return "skill"
    if name.startswith("attack_") or name == "attack_execute":
        return "attack"
    if name.startswith("ult_"):
        return "ult"
    return "other"


def main():
    os.makedirs(OUT_SPINE, exist_ok=True)
    assert os.path.isfile(AB_HERO01), f"Missing bundle: {AB_HERO01}"

    print(f"[1/4] Reading {AB_HERO01} (read-only)...")
    raw = open(AB_HERO01, "rb").read()
    ur, nodes, st = b.decode_unityfs_bundle(raw)
    cab = st[nodes[0][1] : nodes[0][1] + nodes[0][2]]
    ress = st[nodes[1][1] : nodes[1][1] + nodes[1][2]]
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
                at_txt = pl[p2 + 4 : p2 + 4 + sl].decode("utf-8")
            elif nm.endswith(".skel"):
                sk_raw = pl[p2 + 4 : p2 + 4 + sl]
        elif o["cid"] == 28:
            # Find Texture2D header safely using known resS size match
            nl = struct.unpack_from("<I", pl, 0)[0]
            tname = pl[4 : 4 + nl].decode("utf-8", "replace")
            # Scan 4-byte aligned offsets near start for (w, h, len(ress))
            found = None
            for off in range((4 + nl + 3) & ~3, min(64 + nl, len(pl) - 20), 4):
                w, h, csz = struct.unpack_from("<III", pl, off)
                if w in (1024, 2048, 4096) and h in (1024, 2048, 4096) and csz == w * h * 4 and csz <= len(ress):
                    fmt = struct.unpack_from("<I", pl, off + 16)[0]
                    found = (tname, w, h, csz, fmt)
                    break
            if found:
                tex_meta = found

    assert sk_raw and at_txt and tex_meta, f"Missing asset in bundle (skel={len(sk_raw)}, atlas={len(at_txt)}, tex={tex_meta})"
    tname, tw, th, tsz, tfmt = tex_meta
    print(f"      unity={ur} | tex={tname} {tw}x{th} fmt={tfmt} ({tsz} B) | resS={len(ress)} B")
    rgba = ress[:tsz]
    is_pma, semi_cnt, exceed_cnt = detect_pma(rgba)
    print(f"      PMA check: is_pma={is_pma} (semi={semi_cnt}, rgb>a+3={exceed_cnt})")

    # 2. Write Spine files (normalize atlas page filename line 1 -> unit_hr.png)
    print("[2/4] Writing unit_hr.skel, unit_hr.atlas, unit_hr.png...")
    atlas_norm = at_txt.replace("\r\n", "\n")
    atlas_lines = atlas_norm.split("\n")
    for idx, ln in enumerate(atlas_lines):
        if ln.strip():
            if ln.strip() != "unit_hr.png":
                print(f"      Normalizing atlas page name '{ln.strip()}' -> 'unit_hr.png'")
                atlas_lines[idx] = "unit_hr.png"
            break
    atlas_norm = "\n".join(atlas_lines)
    with open(os.path.join(OUT_SPINE, "unit_hr.skel"), "wb") as f:
        f.write(sk_raw)
    with open(os.path.join(OUT_SPINE, "unit_hr.atlas"), "w", encoding="utf-8", newline="\n") as f:
        f.write(atlas_norm)
    png_bytes = encode_rgba_png_topdown(tw, th, rgba)
    with open(os.path.join(OUT_SPINE, "unit_hr.png"), "wb") as f:
        f.write(png_bytes)
    print(f"      unit_hr.png={len(png_bytes):,} B | unit_hr.skel={len(sk_raw):,} B | unit_hr.atlas={len(at_txt):,} B")

    # 3. Parse Spine & map verified config metadata
    print("[3/4] Building verified hero01_manifest.json...")
    sk = sc.FullSkel41(sk_raw)
    sk.parse()
    lang = load_lang_map()

    _, skin_rows = read_tsv(os.path.join(CFG_DIR, "skin.txt"))
    skin_by_body = {}
    for r in skin_rows:
        sn = (r.get("skinName") or "").strip()
        if sn:
            skin_by_body[sn] = r

    _, eq_rows = read_tsv(os.path.join(CFG_DIR, "equipment.txt"))
    eq_by_skin = {}
    for r in eq_rows:
        if (r.get("valid") or "").strip() != "1":
            continue
        skn = (r.get("skin") or "").strip()
        if skn.startswith("weapon/"):
            eq_by_skin[skn] = r

    all_skin_names = [s["name"] for s in sk.skins]
    body_names = [n for n in all_skin_names if not n.startswith("weapon/") and n != "default"]
    weapon_names = sorted(
        [n for n in all_skin_names if n.startswith("weapon/")],
        key=lambda x: int(x.split("weapon")[-1]) if x.split("weapon")[-1].isdigit() else 999,
    )

    body_skins = []
    for n in body_names:
        is_douyin = n.endswith("_douyin")
        base_n = n[:-7] if is_douyin else n
        row = skin_by_body.get(base_n)
        is_mod = (n == "asuna")
        if is_mod:
            body_skins.append({
                "id": n,
                "name": "Asuna (V2.3)",
                "enName": "asuna",
                "series": "mod",
                "seriesLabel": "Mod",
                "source": "Mod v2.4.6 / V2.3 (Mã ASUNA)",
                "note": "Thân liền 1 mảnh KoB (slot[22]/[23]) + lót váy 2 lớp slot[49].",
                "isMod": True,
                "isDouyin": False,
            })
        elif row:
            sid = (row.get("id") or "").strip()
            vi, en = lang.get(sid, ("", ""))
            if not vi:
                vi, en = lang.get(f"skin_name_{base_n}", ("", ""))
            serie = (row.get("serie") or "").strip()
            display = vi or en or base_n.upper()
            if is_douyin:
                display = f"{display} (Douyin)"
            body_skins.append({
                "id": n,
                "skinId": sid,
                "name": display,
                "enName": en or base_n,
                "series": serie or "other",
                "seriesLabel": SERIES_LABELS.get(serie, serie or "Khác"),
                "source": (row.get("getWay") or "").strip(),
                "isMod": False,
                "isDouyin": is_douyin,
            })
        else:
            body_skins.append({
                "id": n,
                "name": f"{base_n.upper()} (Douyin)" if is_douyin else n.upper(),
                "enName": n,
                "series": base_n[0] if base_n else "other",
                "seriesLabel": "Biến thể" if is_douyin else "Khác",
                "source": "",
                "isMod": False,
                "isDouyin": is_douyin,
            })

    weapon_skins = []
    for wn in weapon_names:
        if wn in MOD_WEAPON_META:
            mm = MOD_WEAPON_META[wn]
            weapon_skins.append({
                "id": wn,
                "equipId": mm["id"],
                "name": mm["name"],
                "enName": mm["enName"],
                "source": mm["source"],
                "isMod": True,
            })
        elif wn in eq_by_skin:
            er = eq_by_skin[wn]
            ename = (er.get("name") or "").strip()
            vi, en = lang.get(ename, ("", ""))
            weapon_skins.append({
                "id": wn,
                "equipId": (er.get("id") or "").strip(),
                "name": vi or en or ename or wn.replace("weapon/", ""),
                "enName": en or ename or wn,
                "source": "Gốc v2.3.4",
                "isMod": False,
            })
        else:
            weapon_skins.append({
                "id": wn,
                "name": wn.replace("weapon/", "Vũ khí "),
                "enName": wn,
                "source": "Gốc (không có tên trong equipment.txt)",
                "isMod": False,
            })

    anims = [
        {"name": an, "group": classify_anim(an)}
        for an in sk.animations.keys()
    ]

    manifest = {
        "spineVersion": sk.version,
        "atlasFile": "unit_hr.atlas",
        "skelFile": "unit_hr.skel",
        "textureFile": "unit_hr.png",
        "textureSize": [tw, th],
        "pma": is_pma,
        "slotCount": len(sk.slots),
        "bodySkins": body_skins,
        "weaponSkins": weapon_skins,
        "animations": anims,
    }
    manifest_path = os.path.join(OUT_SPINE, "hero01_manifest.json")
    with open(manifest_path, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(
        f"      hero01_manifest.json: spine={sk.version}, {len(body_skins)} skins, "
        f"{len(weapon_skins)} weapons, {len(anims)} anims, pma={is_pma}"
    )

    # 4. Copy Swordash(1).jpg -> public/favicon.jpg
    print("[4/4] Copying favicon.jpg...")
    if os.path.isfile(FAVICON_SRC):
        os.makedirs(os.path.dirname(OUT_FAVICON), exist_ok=True)
        shutil.copy2(FAVICON_SRC, OUT_FAVICON)
        print(f"      favicon.jpg copied ({os.path.getsize(OUT_FAVICON):,} B)")
    else:
        print(f"      WARNING: missing {FAVICON_SRC}")

    print("DONE!")


if __name__ == "__main__":
    main()
