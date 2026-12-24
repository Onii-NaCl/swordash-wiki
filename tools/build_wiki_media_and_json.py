#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
100% READ-ONLY curated Wiki Media & JSON builder from vanilla Swordash v2.3.4 assets.
Produces:
  1. Swordash/wiki_web/public/assets/wiki_media/<9_categories>/*.png (hosted on GitHub Pages)
  2. Swordash/wiki_json_export/<9_categories>.json (ready to merge-import into Wiki)
  3. Swordash/swordash_wiki_media.zip (all 9 media folders + json/ + INDEX.txt)

Categories (exact 9 requested):
  trang_bi, skin, tco, pet, quai, vat_pham, cot_truyen, background, hieu_ung

Fixes multi-page SpriteAtlas slicing via exact tex_pid offset = 28 in m_RenderDataMap.
Strictly excludes Mod assets, APK SDK/res clutter, SDF fonts, shader ramps/masks, and raw sactx sheets.
"""
import hashlib
import json
import os
import re
import shutil
import struct
import sys
import time
import zipfile
from collections import Counter, defaultdict
from concurrent.futures import ProcessPoolExecutor, as_completed

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
WIKI_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SW_DIR = os.path.abspath(os.path.join(WIKI_DIR, ".."))
TOOLS_DIR = os.path.join(SW_DIR, "tools")
RAW_ASSETS_DIR = os.path.join(SW_DIR, "reference", "source_extracted", "04_Extracted_Raw_APK", "assets")
CFG_DIR = os.path.join(SW_DIR, "reference", "config_raw")

OUT_MEDIA_DIR = os.path.join(WIKI_DIR, "public", "assets", "wiki_media")
OUT_JSON_DIR = os.path.join(SW_DIR, "wiki_json_export")
OUT_ZIP = os.path.join(SW_DIR, "swordash_wiki_media.zip")

sys.path.insert(0, TOOLS_DIR)
sys.path.insert(0, SCRIPT_DIR)

import build_icons_v243 as b
from export_all_game_images import decode_texture_to_rgba, safe_name
from extract_pet_web_assets import crop_bottom_up_rgba, encode_rgba_png_topdown, read_tsv, resolve_lang_tokens

CATEGORIES = [
    "trang_bi",
    "skin",
    "tco",
    "pet",
    "quai",
    "vat_pham",
    "cot_truyen",
    "background",
    "hieu_ung",
]

# Vanilla bundles to inspect (strictly curated, zero SDK / mod / font / test clutter)
TARGET_BUNDLES = [
    # 1. Trang bi
    "image_icon_equipment.ab",
    # 2. Skin
    "image_ui_skins.ab",
    # 3. TCO / Skill / Potential / Genius
    "image_icon_ability.ab",
    "image_icon_potential.ab",
    "image_icon_ult_skill_icon.ab",
    "image_icon_attack_skill_icon.ab",
    "image_icon_genius.ab",
    # 4. Pet
    "image_icon_pet.ab",
    # 5. Quai & Boss portraits / covers / hunter
    "image_ui_cover.ab",
    "image_ui_hunter.ab",
    "image_icon_bosshero.ab",
    # 6. Vat pham
    "image_icon_item.ab",
    "image_icon_common.ab",
    "image_icon_quality.ab",
    "battle_drop_items.ab",
    # 7. Cot truyen
    "image_ui_storyboard.ab",
    "image_ui_dialog.ab",
    "ui_panel.ab",
    # 8. Background / Scenes / Rooms / Events
    "image_ui_bg.ab",
    "image_ui_activity.ab",
    "image_ui_event.ab",
    "image_ui_announcement.ab",
    "scenes.ab",
    "battle_room_bridge.ab",
    "battle_room_common.ab",
    "battle_room_desert.ab",
    "battle_room_factory.ab",
    "battle_room_forest.ab",
    "battle_room_street.ab",
    "battle_room_tomb.ab",
    # 9. Hieu ung (icons + selected clean FX)
    "image_icon_buff.ab",
    "image_icon_attr.ab",
]

JUNK_NAME_RE = re.compile(
    r"(sdf\s*atlas|default-particle|default-checker|icon_test|room_ruler|uisprite|^knob$|^square$|"
    r"^background$|inputfieldbackground|dropdownarrow|portalnormal|generatedramp|ramp\d|noise|circlemask|"
    r"circle_soft|circle_hard|t_trail|^line\d|wwhite|canvasnormal|indicatortex|^1$|^y\s*1?$|"
    r"ui_line|connecting|greybtn|blank$|_btn|_tap_|_bar$|_bd$|_bd_|_hit$|_off$|^ta_btn|arrow|"
    r"skinboard|btntop|weared|bgui|login_btn|seekfg|workingbd|levelbar|price_bd|itm_bd)",
    re.I,
)


def parse_sprite_atlas_rects_v2(cab: bytes, doff: int, obj: dict):
    """Multi-page safe SpriteAtlas parser using exact tex_pid at offset +28 in m_RenderDataMap."""
    try:
        apl = cab[doff + obj["bstart"] : doff + obj["bstart"] + obj["bsize"]]
        nl0 = struct.unpack_from("<I", apl, 0)[0]
        pos = (4 + nl0 + 3) & ~3
        cnt = struct.unpack_from("<I", apl, pos)[0]
        pos += 4 + cnt * 12
        cnt2 = struct.unpack_from("<I", apl, pos)[0]
        pos += 4
        names = []
        for _ in range(cnt2):
            l = struct.unpack_from("<I", apl, pos)[0]
            pos += 4
            names.append(apl[pos : pos + l].decode("utf-8", "replace"))
            pos = (pos + l + 3) & ~3
        rcnt = struct.unpack_from("<I", apl, pos)[0]
        pos += 4
        out = []
        for i in range(rcnt):
            if pos + 108 > len(apl):
                break
            tex_pid = struct.unpack_from("<q", apl, pos + 28)[0]
            rx, ry, rw, rh = struct.unpack_from("<4f", apl, pos + 48)
            nm = names[i] if i < len(names) else f"sprite_{i}"
            out.append((nm, int(round(rx)), int(round(ry)), int(round(rw)), int(round(rh)), tex_pid))
            pos += 108
        return out
    except Exception:
        return []


def classify_sprite(ab_name: str, spr_name: str, w: int, h: int):
    """Return target category in CATEGORIES, or None to drop as junk."""
    low = spr_name.lower()
    if w < 24 or h < 24:
        return None
    if low.startswith("sactx-"):
        return None
    if JUNK_NAME_RE.search(low):
        return None

    # 1. Trang bi
    if ab_name == "image_icon_equipment.ab":
        return "trang_bi"

    # 2. Skin
    if ab_name == "image_ui_skins.ab":
        if low.startswith(("ui_skin_illus_", "ui_skin_s_", "ui_skin_sh_")):
            return "skin"
        return None
    if ab_name == "image_icon_item.ab" and low.startswith("ui_item_skin_"):
        return "skin"

    # 3. TCO / Skill / Potential / Genius
    if ab_name in (
        "image_icon_ability.ab",
        "image_icon_potential.ab",
        "image_icon_ult_skill_icon.ab",
        "image_icon_attack_skill_icon.ab",
        "image_icon_genius.ab",
    ):
        return "tco"

    # 4. Pet
    if ab_name == "image_icon_pet.ab":
        return "pet"

    # 5. Quai / Boss covers / Hunter
    if ab_name == "image_icon_bosshero.ab":
        return "quai"
    if ab_name == "image_ui_cover.ab":
        if "main_d_bg" in low or "_bg" in low:
            return "background"
        if "cover" in low:
            # Skip dimmed _off duplicates, keep crisp _on / base covers
            if low.endswith("_off"):
                return None
            return "quai"
        return None
    if ab_name == "image_ui_hunter.ab":
        if w >= 90 and h >= 90 and ("boss" in low or "hunter" in low or "head" in low or "pic" in low or "cover" in low or "card" in low):
            return "quai"
        return None

    # 6. Vat pham
    if ab_name in ("image_icon_item.ab", "image_icon_common.ab", "image_icon_quality.ab", "battle_drop_items.ab"):
        if ab_name == "battle_drop_items.ab" and low in ("cylinder", "dht_tran"):
            return None
        return "vat_pham"

    # 7. Cot truyen
    if ab_name == "image_ui_storyboard.ab":
        return "cot_truyen"
    if ab_name == "ui_panel.ab":
        if low.startswith("ui_stb_"):
            return "cot_truyen"
        return None
    if ab_name == "image_ui_dialog.ab":
        if low.startswith(("ui_dia_p_", "ui_pic_")):
            return "cot_truyen"
        return None

    # 8. Background
    if ab_name in ("image_ui_bg.ab", "scenes.ab", "image_ui_announcement.ab"):
        if w >= 200 and h >= 120:
            return "background"
        return None
    if ab_name in ("image_ui_activity.ab", "image_ui_event.ab"):
        if w >= 240 and h >= 140 and ("bg" in low or "banner" in low or "act_" in low):
            return "background"
        return None
    if ab_name.startswith("battle_room_"):
        if w >= 200 and h >= 120:
            return "background"
        return None

    # 9. Hieu ung
    if ab_name in ("image_icon_buff.ab", "image_icon_attr.ab"):
        return "hieu_ung"
    if ab_name.startswith(("battle_fx_", "battle_magic_unit_")):
        if w >= 64 and h >= 64 and not re.search(r"(^\w{16,}$|^[0-9a-f]{20,}$|[@$])", low):
            return "hieu_ung"
        return None

    return None


def process_bundle_worker(ab_name: str):
    sys.path.insert(0, TOOLS_DIR)
    sys.path.insert(0, SCRIPT_DIR)
    ab_path = os.path.join(RAW_ASSETS_DIR, ab_name)
    if not os.path.isfile(ab_path):
        return [], f"missing {ab_name}"

    out = []  # (category, spr_name, w, h, png_bytes, ab_name)
    try:
        raw = open(ab_path, "rb").read()
        ur, nodes, st = b.decode_unityfs_bundle(raw)
        ress_map = {}
        for n in nodes:
            if n[0].endswith(".resS") or n[0].endswith(".resource"):
                ress_map[n[0]] = st[n[1] : n[1] + n[2]]
        default_ress = next(iter(ress_map.values()), b"")

        for n in nodes:
            if n[0].endswith(".resS") or n[0].endswith(".resource"):
                continue
            cab = st[n[1] : n[1] + n[2]]
            if len(cab) < 32:
                continue
            _, doff, _, _, objs = b.parse_sf_layout(cab)

            tex_by_pid = {}
            sactx_list = []

            for o in objs:
                if o["cid"] != 28:
                    continue
                pl = cab[doff + o["bstart"] : doff + o["bstart"] + o["bsize"]]
                nl = struct.unpack_from("<I", pl, 0)[0]
                nm = pl[4 : 4 + nl].decode("utf-8", "replace")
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
                elif sd_sz == csz:
                    for rb in ress_map.values():
                        if sd_off + sd_sz <= len(rb):
                            chunk = rb[sd_off : sd_off + sd_sz]
                            break
                elif sd_sz == 0:
                    for off in range(p + 60, len(pl) - csz - 4, 4):
                        if struct.unpack_from("<I", pl, off)[0] == csz and off + 4 + csz <= len(pl):
                            chunk = pl[off + 4 : off + 4 + csz]
                            break
                if chunk is None:
                    continue
                rgba = decode_texture_to_rgba(w, h, fmt, chunk)
                if rgba is None:
                    continue

                tex_by_pid[o["pid"]] = (nm, w, h, rgba)
                if nm.startswith("sactx-"):
                    sactx_list.append((nm, w, h, rgba))
                else:
                    cat = classify_sprite(ab_name, nm, w, h)
                    if cat:
                        out.append((cat, nm, w, h, encode_rgba_png_topdown(w, h, rgba), ab_name))

            for o in objs:
                if o["cid"] != 687078895:
                    continue
                rects = parse_sprite_atlas_rects_v2(cab, doff, o)
                for snm, ix, iy, iw, ih, tex_pid in rects:
                    if iw <= 0 or ih <= 0:
                        continue
                    tex_info = tex_by_pid.get(tex_pid)
                    if tex_info is None and len(sactx_list) == 1:
                        tex_info = sactx_list[0]
                    if tex_info is None:
                        continue
                    _, tw, th, rgba = tex_info
                    if ix < 0 or iy < 0 or ix + iw > tw or iy + ih > th:
                        continue
                    cat = classify_sprite(ab_name, snm, iw, ih)
                    if not cat:
                        continue
                    cropped = crop_bottom_up_rgba(rgba, tw, th, ix, iy, iw, ih)
                    out.append((cat, snm, iw, ih, encode_rgba_png_topdown(iw, ih, cropped), ab_name))
    except Exception as ex:
        return [], f"{ab_name}: {ex}"

    return out, None


def load_lang_full():
    _, rows = read_tsv(os.path.join(CFG_DIR, "language.txt"))
    mp = {}
    for r in rows:
        grp = (r.get("group") or "").strip()
        name = (r.get("name") or "").strip()
        if not name:
            continue
        vi = (r.get("viVN") or "").strip()
        en = (r.get("enUS") or "").strip()
        mp[(grp, name)] = (vi, en)
    return mp


def clean_lang(txt: str, lang: dict) -> str:
    if not txt:
        return ""
    s = resolve_lang_tokens(txt, lang)
    # Strip Unity rich-text color tags like <color=#...>...</color>
    s = re.sub(r"</?color[^>]*>", "", s)
    s = s.replace("\\n", "\n").strip()
    return s


def lang_pick(lang: dict, groups: tuple, key: str) -> str:
    for g in groups:
        v = lang.get((g, key))
        if v:
            t = clean_lang(v[0] or v[1], lang)
            if t:
                return t
    return ""


def pretty_stem(name: str) -> str:
    s = re.sub(r"^(ui_item_|ui_ability_icon_|ui_ad_cover_|ui_stb_|ui_dia_p_|ui_skin_|ui_sk_icon_|ui_te_ic_|icon_|fx_ability_|fx_)", "", name, flags=re.I)
    s = s.replace("_", " ").strip()
    return s[:1].upper() + s[1:] if s else name


def build_category_jsons(saved_files: dict):
    """Build 9 structured Wiki JSON files with Vietnamese metadata from vanilla config_raw."""
    lang = load_lang_full()

    def load_rows(fn):
        _, rows = read_tsv(os.path.join(CFG_DIR, fn))
        return rows

    equip_rows = load_rows("equipment.txt")
    attr_rows = load_rows("attribute.txt")
    skin_rows = load_rows("skin.txt")
    tco_rows = load_rows("tco.txt")
    pot_rows = load_rows("potential.txt")
    tech_rows = load_rows("technology.txt")
    item_rows = load_rows("item.txt")
    pet_rows = load_rows("pet.txt")
    char_rows = load_rows("character.txt")

    attr_by_id = {r["id"].strip(): r for r in attr_rows if (r.get("id") or "").strip()}

    # Index saved media files by lowercase stem inside each category
    cat_by_stem = {c: {} for c in CATEGORIES}
    for c, entries in saved_files.items():
        for fname, stem, w, h, ab in entries:
            cat_by_stem[c][stem.lower()] = (fname, stem, w, h, ab)

    def media_url(cat: str, fname: str) -> str:
        return f"./assets/wiki_media/{cat}/{fname}"

    all_jsons = {}

    # ── 1. TRANG BI ───────────────────────────────────────────────────────────
    equip_type_vi = {
        "weapon": "Vũ khí",
        "helmet": "Mũ",
        "armor": "Áo giáp",
        "pants": "Quần",
        "shoes": "Giày",
        "ornament": "Phụ kiện",
    }
    equip_items = []
    used_equip_stems = set()
    for r in equip_rows:
        if (r.get("valid") or "").strip() != "1":
            continue
        eid = (r.get("id") or "").strip()
        ename_key = (r.get("name") or "").strip()
        icon_raw = (r.get("icon") or "").strip()
        stem = os.path.splitext(os.path.basename(icon_raw))[0].lower()
        found = cat_by_stem["trang_bi"].get(stem)
        if not found:
            continue
        fname, orig_stem, _, _, _ = found
        used_equip_stems.add(stem)
        title = lang_pick(lang, ("EQUIP",), eid) or lang_pick(lang, ("EQUIP", "ITEM_NAME", "COMMON"), ename_key) or pretty_stem(orig_stem)
        etype = (r.get("type") or "").strip()
        cat_vi = equip_type_vi.get(etype, etype or "Trang bị")
        flag = (r.get("flag") or "").strip()
        set_vi = lang_pick(lang, ("COMMON", "EQUIP"), flag) or flag
        prop = (r.get("property") or "").strip()
        std_val = (r.get("standardValue") or "").strip()
        spec_id = (r.get("specAttr") or "").strip()
        desc_parts = []
        if prop and std_val:
            prop_vi = "ATK" if prop == "attack" else ("HP" if prop == "maxHp" else prop)
            desc_parts.append(f"- Chỉ số nền: **{prop_vi} {std_val}**")
        if spec_id and spec_id in attr_by_id:
            aname = (attr_by_id[spec_id].get("name") or "").strip()
            abuff = (attr_by_id[spec_id].get("buff_1") or "").strip()
            sdesc = lang_pick(lang, ("BUFF_DESC", "COMMON"), aname) or lang_pick(lang, ("BUFF_DESC",), abuff)
            if sdesc:
                desc_parts.append(f"- Nội tại đặc biệt: {sdesc}")
        is_special = (r.get("special") or "").strip() == "1"
        equip_items.append({
            "id": f"eq_{eid}",
            "title": title,
            "subtitle": f"#{eid}" + (f" · {set_vi}" if set_vi else ""),
            "icon": "sword" if etype == "weapon" else "shield",
            "imageUrl": media_url("trang_bi", fname),
            "badge": "S" if is_special else "",
            "badgeTone": "gold" if is_special else "neutral",
            "tags": [t for t in [cat_vi, set_vi, "S" if is_special else ""] if t],
            "category": cat_vi,
            "setName": set_vi,
            "source": "Rương / Rơi màn chơi",
            "description": "\n".join(desc_parts),
            "stats": [],
            "trackable": True,
        })
    # Add remaining unmapped equipment icons so none are lost
    for fname, orig_stem, _, _, _ in saved_files["trang_bi"]:
        if orig_stem.lower() in used_equip_stems:
            continue
        equip_items.append({
            "id": f"eq_img_{safe_name(orig_stem.lower())}",
            "title": pretty_stem(orig_stem),
            "subtitle": orig_stem,
            "icon": "sword",
            "imageUrl": media_url("trang_bi", fname),
            "tags": ["Trang bị"],
            "category": "Khác",
            "description": "",
            "stats": [],
            "trackable": True,
        })
    all_jsons["trang_bi"] = equip_items

    # ── 2. SKIN ───────────────────────────────────────────────────────────────
    skin_items = []
    used_skin_stems = set()
    for r in skin_rows:
        sid = (r.get("id") or "").strip()
        if not sid.startswith("skin_"):
            continue
        sname_code = (r.get("skinName") or "").strip()
        serie = (r.get("serie") or "").strip()
        body_stem = os.path.splitext(os.path.basename((r.get("skinBody") or "").strip()))[0].lower()
        head_stem = os.path.splitext(os.path.basename((r.get("skinIcon") or "").strip()))[0].lower()
        bg_stem = os.path.splitext(os.path.basename((r.get("skinBg") or "").strip()))[0].lower()
        item_stem = f"ui_item_skin_{sname_code.lower()}" if sname_code else ""

        thumb = (
            cat_by_stem["skin"].get(body_stem)
            or cat_by_stem["skin"].get(item_stem)
            or cat_by_stem["skin"].get(head_stem)
            or cat_by_stem["skin"].get(bg_stem)
        )
        if not thumb:
            continue
        for st_used in (body_stem, head_stem, bg_stem, item_stem):
            if st_used:
                used_skin_stems.add(st_used)
        title = lang_pick(lang, ("SKIN_NAME", "ITEM_NAME", "COMMON"), sid) or lang_pick(lang, ("SKIN_NAME", "COMMON"), sname_code) or pretty_stem(sname_code or sid)
        serie_vi = lang_pick(lang, ("COMMON", "SKIN_NAME"), serie) or serie
        buff_raw = (r.get("buffId") or "").strip()
        get_way = (r.get("getWay") or "").strip()
        source_vi = lang_pick(lang, ("ITEM_GET_WAY", "COMMON"), get_way) or get_way
        desc_lines = []
        if buff_raw:
            bparts = buff_raw.split(";")
            bdesc = lang_pick(lang, ("BUFF_DESC", "COMMON"), bparts[0])
            desc_lines.append(f"- Buff vĩnh viễn: {bdesc or buff_raw}")
        extra_blocks = []
        bg_found = cat_by_stem["skin"].get(bg_stem)
        if bg_found:
            extra_blocks.append({
                "id": f"eb_cg_{sid}",
                "type": "gallery",
                "title": "Ảnh minh họa",
                "data": {
                    "columns": 1,
                    "items": [{"id": f"img_{sid}", "url": media_url("skin", bg_found[0]), "caption": title}],
                },
            })
        if sname_code:
            extra_blocks.append({
                "id": f"eb_mdl_{sid}",
                "type": "character-model",
                "title": "Model trang phục",
                "data": {
                    "layoutMode": "wardrobe",
                    "defaultSkin": sname_code,
                    "defaultWeapon": "weapon/weapon1",
                    "defaultAnim": "idle_outdoor",
                    "onlyModel": True,
                    "showControlsByDefault": False,
                    "showPickerByDefault": False,
                    "autoPlay": True,
                    "stageHeight": 420,
                },
            })
        skin_items.append({
            "id": sid,
            "title": title,
            "subtitle": sname_code or sid,
            "icon": "shirt",
            "imageUrl": media_url("skin", thumb[0]),
            "tags": [t for t in [serie_vi, "Skin"] if t],
            "category": serie_vi or "Trang phục",
            "setName": serie_vi,
            "source": source_vi,
            "description": "\n".join(desc_lines),
            "stats": [],
            "extraBlocks": extra_blocks,
            "trackable": True,
        })
    # Add remaining standalone skin illustrations/thumbnails not mapped in skin.txt
    for fname, orig_stem, _, _, _ in saved_files["skin"]:
        if orig_stem.lower() in used_skin_stems:
            continue
        skin_items.append({
            "id": f"skin_img_{safe_name(orig_stem.lower())}",
            "title": pretty_stem(orig_stem),
            "subtitle": orig_stem,
            "icon": "shirt",
            "imageUrl": media_url("skin", fname),
            "tags": ["Skin"],
            "category": "Ảnh bổ sung",
            "description": "",
            "stats": [],
            "trackable": False,
        })
    all_jsons["skin"] = skin_items

    # ── 3. TCO / SKILL / POTENTIAL / GENIUS ───────────────────────────────────
    tco_items = []
    used_tco_stems = set()
    tco_qual_tone = {"normal": "neutral", "rare": "teal", "epic": "brown", "legend": "gold", "myth": "red"}
    seen_tco_ids = set()
    for r in tco_rows:
        tid = (r.get("id") or "").strip()
        if not tid or tid in seen_tco_ids:
            continue
        icon_raw = (r.get("icon") or "").strip()
        stem = os.path.splitext(os.path.basename(icon_raw))[0].lower()
        found = cat_by_stem["tco"].get(stem)
        if not found:
            continue
        seen_tco_ids.add(tid)
        used_tco_stems.add(stem)
        title = lang_pick(lang, ("TCO_NAME", "COMMON"), tid) or (r.get("name") or "").strip() or pretty_stem(found[1])
        desc = lang_pick(lang, ("TCO_DESC",), tid)
        qual = (r.get("quality") or "").strip()
        ttype = (r.get("type") or "").strip()
        grp = (r.get("group") or "").strip()
        tco_items.append({
            "id": f"tco_{safe_name(tid)}",
            "title": title,
            "subtitle": grp or ttype or tid,
            "icon": "zap",
            "imageUrl": media_url("tco", found[0]),
            "badge": qual.upper() if qual else "",
            "badgeTone": tco_qual_tone.get(qual.lower(), "neutral"),
            "tags": [t for t in [ttype, grp, qual] if t],
            "category": ttype or "T.C.O",
            "setName": grp,
            "rarity": qual,
            "description": desc,
            "stats": [],
            "trackable": False,
        })
    # Potential
    for r in pot_rows:
        pid = (r.get("id") or "").strip()
        if not pid.isdigit():
            continue
        stem = os.path.splitext(os.path.basename((r.get("icon") or "").strip()))[0].lower()
        found = cat_by_stem["tco"].get(stem)
        if not found:
            continue
        used_tco_stems.add(stem)
        title = lang_pick(lang, ("POT_NAME",), pid) or pretty_stem(found[1])
        desc = lang_pick(lang, ("POT_DESC",), pid)
        tco_items.append({
            "id": f"pot_{pid}",
            "title": title,
            "subtitle": "Tiềm năng",
            "icon": "sparkles",
            "imageUrl": media_url("tco", found[0]),
            "tags": ["Tiềm năng"],
            "category": "Tiềm năng",
            "description": desc,
            "stats": [],
            "trackable": False,
        })
    # Technology / Genius
    for r in tech_rows:
        tid = (r.get("id") or "").strip()
        if not tid:
            continue
        stem = os.path.splitext(os.path.basename((r.get("icon") or "").strip()))[0].lower()
        found = cat_by_stem["tco"].get(stem)
        if not found:
            continue
        used_tco_stems.add(stem)
        title = lang_pick(lang, ("TNG_NAME",), tid) or pretty_stem(found[1])
        desc = lang_pick(lang, ("TNG_DESC",), tid)
        tco_items.append({
            "id": f"tech_{safe_name(tid)}",
            "title": title,
            "subtitle": "Công nghệ",
            "icon": "sliders",
            "imageUrl": media_url("tco", found[0]),
            "tags": ["Công nghệ"],
            "category": "Công nghệ",
            "description": desc,
            "stats": [],
            "trackable": False,
        })
    # Remaining TCO/Skill icons
    for fname, orig_stem, _, _, ab in saved_files["tco"]:
        if orig_stem.lower() in used_tco_stems:
            continue
        cat_lbl = "Chiêu cuối (ULT)" if "ult" in ab else ("Đòn đánh" if "attack_skill" in ab else "Kỹ năng / T.C.O")
        tco_items.append({
            "id": f"tco_img_{safe_name(orig_stem.lower())}",
            "title": pretty_stem(orig_stem),
            "subtitle": orig_stem,
            "icon": "zap",
            "imageUrl": media_url("tco", fname),
            "tags": [cat_lbl],
            "category": cat_lbl,
            "description": "",
            "stats": [],
            "trackable": False,
        })
    all_jsons["tco"] = tco_items

    # ── 4. PET ────────────────────────────────────────────────────────────────
    pet_manifest_path = os.path.join(WIKI_DIR, "public", "assets", "pets", "pet_manifest.json")
    pet_items = []
    used_pet_stems = set()
    if os.path.isfile(pet_manifest_path):
        pm = json.load(open(pet_manifest_path, "r", encoding="utf-8"))
        for p in pm.get("pets", []):
            stem = os.path.splitext(p.get("iconFile", ""))[0].lower()
            found = cat_by_stem["pet"].get(stem)
            if not found:
                continue
            used_pet_stems.add(stem)
            pet_items.append({
                "id": p["id"],
                "title": p["name"],
                "subtitle": p.get("groupLabel", ""),
                "icon": "paw-print",
                "imageUrl": media_url("pet", found[0]),
                "badge": "Hệ A" if p.get("petType") == 1 else "Hệ B",
                "badgeTone": "teal" if p.get("petType") == 1 else "gold",
                "tags": ["Hệ A" if p.get("petType") == 1 else "Hệ B", "Pet"],
                "category": "Hệ A" if p.get("petType") == 1 else "Hệ B",
                "source": p.get("source", ""),
                "description": p.get("skill", ""),
                "stats": [],
                "extraBlocks": [{
                    "id": f"eb_pet_{p['id']}",
                    "type": "pet-model",
                    "title": "Model Pet",
                    "data": {
                        "layoutMode": "wardrobe",
                        "defaultPet": p["id"],
                        "defaultAnim": p.get("defaultAnim", "idle"),
                        "onlyModel": True,
                        "showControlsByDefault": False,
                        "showPickerByDefault": False,
                        "autoPlay": True,
                        "stageHeight": 380,
                    },
                }],
                "trackable": True,
            })
    for fname, orig_stem, _, _, _ in saved_files["pet"]:
        if orig_stem.lower() in used_pet_stems:
            continue
        pet_items.append({
            "id": f"pet_img_{safe_name(orig_stem.lower())}",
            "title": pretty_stem(orig_stem),
            "subtitle": orig_stem,
            "icon": "paw-print",
            "imageUrl": media_url("pet", fname),
            "tags": ["Kỹ năng Pet"],
            "category": "Kỹ năng / Biểu tượng Pet",
            "description": "",
            "stats": [],
            "trackable": False,
        })
    all_jsons["pet"] = pet_items

    # ── 5. QUAI ───────────────────────────────────────────────────────────────
    quai_items = []
    for fname, orig_stem, _, _, ab in saved_files["quai"]:
        cat_lbl = "Hiệu ứng Boss" if "bosshero" in ab else ("Thợ săn" if "hunter" in ab else "Bìa Quái / Boss")
        quai_items.append({
            "id": f"quai_{safe_name(orig_stem.lower())}",
            "title": pretty_stem(orig_stem),
            "subtitle": orig_stem,
            "icon": "skull",
            "imageUrl": media_url("quai", fname),
            "tags": [cat_lbl],
            "category": cat_lbl,
            "description": "",
            "stats": [],
            "trackable": False,
        })
    all_jsons["quai"] = quai_items

    # ── 6. VAT PHAM ───────────────────────────────────────────────────────────
    vat_pham_items = []
    used_item_stems = set()
    for r in item_rows:
        iid = (r.get("id") or "").strip()
        if not iid:
            continue
        stem = os.path.splitext(os.path.basename((r.get("icon") or "").strip()))[0].lower()
        found = cat_by_stem["vat_pham"].get(stem)
        if not found:
            continue
        used_item_stems.add(stem)
        title = lang_pick(lang, ("ITEM_NAME", "COMMON"), iid) or pretty_stem(found[1])
        desc = lang_pick(lang, ("ITEM_DESC",), iid)
        qual = (r.get("quality") or "").strip()
        itype = (r.get("type") or "").strip()
        get_way = lang_pick(lang, ("ITEM_GET_WAY", "COMMON"), (r.get("getWay") or "").strip())
        vat_pham_items.append({
            "id": f"item_{safe_name(iid)}",
            "title": title,
            "subtitle": itype or iid,
            "icon": "package",
            "imageUrl": media_url("vat_pham", found[0]),
            "badge": qual.upper() if qual else "",
            "badgeTone": tco_qual_tone.get(qual.lower(), "neutral"),
            "tags": [t for t in [itype, qual] if t],
            "category": itype or "Vật phẩm",
            "rarity": qual,
            "source": get_way,
            "description": desc,
            "stats": [],
            "trackable": False,
        })
    for fname, orig_stem, _, _, ab in saved_files["vat_pham"]:
        if orig_stem.lower() in used_item_stems:
            continue
        lbl = "Khung phẩm chất" if "quality" in ab else ("Rơi trong màn" if "drop_items" in ab else "Vật phẩm / Biểu tượng")
        vat_pham_items.append({
            "id": f"item_img_{safe_name(orig_stem.lower())}",
            "title": pretty_stem(orig_stem),
            "subtitle": orig_stem,
            "icon": "package",
            "imageUrl": media_url("vat_pham", fname),
            "tags": [lbl],
            "category": lbl,
            "description": "",
            "stats": [],
            "trackable": False,
        })
    all_jsons["vat_pham"] = vat_pham_items

    # ── 7. COT TRUYEN ─────────────────────────────────────────────────────────
    cot_truyen_items = []
    for fname, orig_stem, w, h, ab in saved_files["cot_truyen"]:
        is_char = "dialog" in ab or orig_stem.lower().startswith("ui_dia_p_")
        cat_lbl = "Nhân vật hội thoại" if is_char else "Tranh cốt truyện"
        cot_truyen_items.append({
            "id": f"story_{safe_name(orig_stem.lower())}",
            "title": pretty_stem(orig_stem),
            "subtitle": f"{w}×{h}",
            "icon": "book",
            "imageUrl": media_url("cot_truyen", fname),
            "tags": [cat_lbl],
            "category": cat_lbl,
            "description": "",
            "stats": [],
            "extraBlocks": [{
                "id": f"eb_st_{safe_name(orig_stem.lower())}",
                "type": "gallery",
                "title": "Ảnh đầy đủ",
                "data": {"columns": 1, "items": [{"id": f"img_{safe_name(orig_stem.lower())}", "url": media_url("cot_truyen", fname), "caption": pretty_stem(orig_stem)}]},
            }],
            "trackable": False,
        })
    all_jsons["cot_truyen"] = cot_truyen_items

    # ── 8. BACKGROUND ─────────────────────────────────────────────────────────
    bg_items = []
    for fname, orig_stem, w, h, ab in saved_files["background"]:
        if ab.startswith("battle_room_"):
            cat_lbl = "Cảnh màn chơi · " + ab.replace("battle_room_", "").replace(".ab", "")
        elif "event" in ab or "activity" in ab:
            cat_lbl = "Banner Sự kiện"
        elif "cover" in ab:
            cat_lbl = "Nền Chương / Bản đồ"
        else:
            cat_lbl = "Ảnh nền UI / Sảnh"
        bg_items.append({
            "id": f"bg_{safe_name(orig_stem.lower())}",
            "title": pretty_stem(orig_stem),
            "subtitle": f"{w}×{h}",
            "icon": "image",
            "imageUrl": media_url("background", fname),
            "tags": [cat_lbl],
            "category": cat_lbl,
            "description": "",
            "stats": [],
            "extraBlocks": [{
                "id": f"eb_bg_{safe_name(orig_stem.lower())}",
                "type": "gallery",
                "title": "Ảnh nền nguyên cỡ",
                "data": {"columns": 1, "items": [{"id": f"img_{safe_name(orig_stem.lower())}", "url": media_url("background", fname), "caption": pretty_stem(orig_stem)}]},
            }],
            "trackable": False,
        })
    all_jsons["background"] = bg_items

    # ── 9. HIEU UNG ───────────────────────────────────────────────────────────
    fx_items = []
    for fname, orig_stem, w, h, ab in saved_files["hieu_ung"]:
        if ab == "image_icon_buff.ab":
            cat_lbl = "Icon Buff / Trạng thái"
        elif ab == "image_icon_attr.ab":
            cat_lbl = "Icon Thuộc tính"
        else:
            cat_lbl = "Hiệu ứng chiến đấu"
        title = lang_pick(lang, ("BUFF_NAME", "COMMON"), orig_stem) or pretty_stem(orig_stem)
        desc = lang_pick(lang, ("BUFF_DESC",), orig_stem)
        fx_items.append({
            "id": f"fx_{safe_name(orig_stem.lower())}",
            "title": title,
            "subtitle": f"{w}×{h}" if cat_lbl == "Hiệu ứng chiến đấu" else orig_stem,
            "icon": "flame",
            "imageUrl": media_url("hieu_ung", fname),
            "tags": [cat_lbl],
            "category": cat_lbl,
            "description": desc,
            "stats": [],
            "trackable": False,
        })
    all_jsons["hieu_ung"] = fx_items

    # Guarantee strictly unique item IDs within every category
    for cat_key, cat_items in all_jsons.items():
        seen_ids = set()
        for it in cat_items:
            base_id = it["id"]
            cur = base_id
            suffix = 2
            while cur in seen_ids:
                cur = f"{base_id}_{suffix}"
                suffix += 1
            it["id"] = cur
            seen_ids.add(cur)

    return all_jsons


def main():
    t0 = time.time()
    # Add battle_fx_* and battle_magic_unit_* bundles for curated combat VFX
    bundles = list(TARGET_BUNDLES)
    for fn in sorted(os.listdir(RAW_ASSETS_DIR)):
        if fn.endswith(".ab") and (fn.startswith("battle_fx_") or fn.startswith("battle_magic_unit_")):
            if fn not in bundles:
                bundles.append(fn)

    # Clean output directories
    if os.path.isdir(OUT_MEDIA_DIR):
        shutil.rmtree(OUT_MEDIA_DIR)
    os.makedirs(OUT_MEDIA_DIR, exist_ok=True)
    for c in CATEGORIES:
        os.makedirs(os.path.join(OUT_MEDIA_DIR, c), exist_ok=True)
    os.makedirs(OUT_JSON_DIR, exist_ok=True)

    workers = max(2, min(8, os.cpu_count() or 4))
    print(f"Processing {len(bundles)} vanilla bundles with {workers} workers...")

    raw_by_cat = defaultdict(list)
    errors = []
    with ProcessPoolExecutor(max_workers=workers) as ex:
        futs = [ex.submit(process_bundle_worker, ab) for ab in bundles]
        for fut in as_completed(futs):
            res, err = fut.result()
            if err:
                errors.append(err)
            for item in res:
                raw_by_cat[item[0]].append(item)

    # Deduplicate by SHA-1 within each category & write to public/assets/wiki_media/<cat>/
    saved_files = {c: [] for c in CATEGORIES}
    for cat in CATEGORIES:
        seen_hashes = set()
        used_names = set()
        # Sort deterministically by source bundle & sprite name
        for _, spr_name, w, h, png_b, ab_name in sorted(raw_by_cat[cat], key=lambda x: (x[5], x[1].lower())):
            hsh = hashlib.sha1(png_b).hexdigest()
            if hsh in seen_hashes:
                continue
            seen_hashes.add(hsh)
            base = safe_name(spr_name)
            fname = f"{base}.png"
            idx = 2
            while fname.lower() in used_names:
                fname = f"{base}_{idx}.png"
                idx += 1
            used_names.add(fname.lower())
            out_p = os.path.join(OUT_MEDIA_DIR, cat, fname)
            with open(out_p, "wb") as f:
                f.write(png_b)
            saved_files[cat].append((fname, spr_name, w, h, ab_name))

    # Build 9 category JSON files
    all_jsons = build_category_jsons(saved_files)
    for cat, items in all_jsons.items():
        jpath = os.path.join(OUT_JSON_DIR, f"{cat}.json")
        payload = {
            "category": cat,
            "count": len(items),
            "items": items,
        }
        with open(jpath, "w", encoding="utf-8") as f:
            json.dump(payload, f, ensure_ascii=False, indent=2)

    # Write clean zip archive Swordash/swordash_wiki_media.zip
    total_imgs = 0
    summary = [
        "Swordash Curated Wiki Media Pack (Vanilla v2.3.4 Only)",
        f"Elapsed: {time.time() - t0:.1f}s",
        "",
        "Images & JSON items per category:",
    ]
    with zipfile.ZipFile(OUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=1) as zf:
        for cat in CATEGORIES:
            cat_dir = os.path.join(OUT_MEDIA_DIR, cat)
            cnt = 0
            for fn in sorted(os.listdir(cat_dir)):
                zf.write(os.path.join(cat_dir, fn), f"{cat}/{fn}")
                cnt += 1
            total_imgs += cnt
            jcnt = len(all_jsons[cat])
            zf.write(os.path.join(OUT_JSON_DIR, f"{cat}.json"), f"json/{cat}.json")
            summary.append(f"  {cat:12s}: {cnt:4d} PNGs  |  json/{cat}.json ({jcnt:4d} items)")
        summary.insert(1, f"Total curated PNGs: {total_imgs}")
        if errors:
            summary.append(f"\nErrors ({len(errors)}):")
            summary.extend(f"  {e}" for e in errors)
        zf.writestr("INDEX.txt", "\n".join(summary))

    sz_mb = os.path.getsize(OUT_ZIP) / (1024 * 1024)
    print("\n" + "\n".join(summary))
    print(f"\nZIP: {OUT_ZIP} ({sz_mb:.1f} MB)")
    print(f"JSON dir: {OUT_JSON_DIR}")
    print(f"Web media dir: {OUT_MEDIA_DIR}")


if __name__ == "__main__":
    main()
