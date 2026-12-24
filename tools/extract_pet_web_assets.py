#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
Read-only pure-Python extractor for Swordash Pet Spine 4.1 models & Pet UI icons:
  - battle_character_assist_a_marksman.ab -> public/assets/pets/spine/assist_a_marksman.{skel,atlas,png}
  - battle_character_assist_a_m_1.ab      -> public/assets/pets/spine/unit_npc_1.{skel,atlas,png}
  - battle_character_assist_a_heal.ab     -> public/assets/pets/spine/assist_a_turtle.{skel,atlas,png}
  - image_icon_pet.ab                     -> public/assets/pets/icons/ui_ass_{a_1..5,b_1..6}.png
                                             (RGBA32 direct + pure-Python EAC_RGBA8/ETC2_RGBA8 decoder for atlas)
  -> public/assets/pets/pet_manifest.json (11 pets from pet.txt + character.txt + language.txt)

Zero external dependencies (no Pillow / numpy / UnityPy). 100% READ-ONLY on all game files.
"""
import json
import os
import re
import struct
import sys
import zlib

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
WIKI_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SW_DIR = os.path.abspath(os.path.join(WIKI_DIR, ".."))
TOOLS_DIR = os.path.join(SW_DIR, "tools")
KIT_DIR = os.path.join(TOOLS_DIR, "skin_template_kit")
RAW_ASSETS_DIR = os.path.join(SW_DIR, "reference", "source_extracted", "04_Extracted_Raw_APK", "assets")
CFG_DIR = os.path.join(SW_DIR, "reference", "config_raw")
SD_CFG_DIR = os.path.join(SW_DIR, "assets", "sd_offline")

sys.path.insert(0, TOOLS_DIR)
sys.path.insert(0, KIT_DIR)

import build_icons_v243 as b
import spine41_core as sc

OUT_PETS = os.path.join(WIKI_DIR, "public", "assets", "pets")
OUT_PET_SPINE = os.path.join(OUT_PETS, "spine")
OUT_PET_ICONS = os.path.join(OUT_PETS, "icons")

PET_SPINE_BUNDLES = [
    ("marksman", "battle_character_assist_a_marksman.ab", "assist_a_marksman"),
    ("dandelion", "battle_character_assist_a_m_1.ab", "unit_npc_1"),
    ("turtle", "battle_character_assist_a_heal.ab", "assist_a_turtle"),
]

# Khronos ETC2 / EAC tables
_ETC_MOD_TABLES = (
    (2, 8, -2, -8),
    (5, 17, -5, -17),
    (9, 29, -9, -29),
    (13, 42, -13, -42),
    (18, 60, -18, -60),
    (24, 80, -24, -80),
    (33, 106, -33, -106),
    (47, 183, -47, -183),
)
_ETC2_DIST_TABLE = (3, 6, 11, 16, 23, 32, 41, 64)
_EAC_MOD_TABLES = (
    (-3, -6, -9, -15, 2, 5, 8, 14),
    (-3, -7, -10, -13, 2, 6, 9, 12),
    (-2, -5, -8, -13, 1, 4, 7, 12),
    (-2, -4, -6, -13, 1, 3, 5, 12),
    (-3, -6, -8, -12, 2, 5, 7, 11),
    (-3, -7, -9, -11, 2, 6, 8, 10),
    (-4, -7, -8, -11, 3, 6, 7, 10),
    (-3, -5, -8, -11, 2, 4, 7, 10),
    (-2, -6, -8, -10, 1, 5, 7, 9),
    (-2, -5, -8, -10, 1, 4, 7, 9),
    (-2, -4, -8, -10, 1, 3, 7, 9),
    (-2, -5, -7, -10, 1, 4, 6, 9),
    (-3, -4, -7, -10, 2, 3, 6, 9),
    (-1, -2, -3, -10, 0, 1, 2, 9),
    (-4, -6, -8, -9, 3, 5, 7, 8),
    (-3, -5, -7, -9, 2, 4, 6, 8),
)


def _clamp8(x: int) -> int:
    return 0 if x < 0 else (255 if x > 255 else x)


def _s3(v: int) -> int:
    return v - 8 if v >= 4 else v


def _s8(v: int) -> int:
    return v - 256 if v >= 128 else v


def decode_etc2_rgba8(width: int, height: int, data: bytes) -> bytes:
    """Decode Khronos ETC2_RGBA8 (Unity TextureFormat=47) into bottom-up RGBA8 bytes."""
    bw = (width + 3) >> 2
    bh = (height + 3) >> 2
    out = bytearray(width * height * 4)
    stride = width * 4
    pos = 0
    for by in range(bh):
        for bx in range(bw):
            blk = data[pos : pos + 16]
            pos += 16
            if len(blk) < 16:
                break

            # 1. Decode 64-bit EAC alpha
            a_base = blk[0]
            a_mul = blk[1] >> 4
            a_tbl = _EAC_MOD_TABLES[blk[1] & 0x0F]
            a_bits = int.from_bytes(blk[2:8], "big")

            # 2. Decode 64-bit ETC2 RGB
            hi, lo = struct.unpack_from(">II", blk, 8)
            diff = (hi >> 1) & 1
            flip = hi & 1
            r0 = (hi >> 27) & 0x1F
            dr = _s3((hi >> 24) & 0x07)
            g0 = (hi >> 19) & 0x1F
            dg = _s3((hi >> 16) & 0x07)
            b0 = (hi >> 11) & 0x1F
            db = _s3((hi >> 8) & 0x07)

            rgb = [None] * 16
            if diff == 1 and not (0 <= r0 + dr <= 31):
                # T mode
                ra = (((hi >> 27) & 0x03) << 2) | ((hi >> 24) & 0x03)
                ga = (hi >> 20) & 0x0F
                ba = (hi >> 16) & 0x0F
                rb = (hi >> 12) & 0x0F
                gb = (hi >> 8) & 0x0F
                bb = (hi >> 4) & 0x0F
                d_idx = (((hi >> 2) & 0x03) << 1) | (hi & 0x01)
                dist = _ETC2_DIST_TABLE[d_idx]
                c0 = ((ra << 4) | ra, (ga << 4) | ga, (ba << 4) | ba)
                c2_base = ((rb << 4) | rb, (gb << 4) | gb, (bb << 4) | bb)
                pal = (
                    c0,
                    (_clamp8(c2_base[0] + dist), _clamp8(c2_base[1] + dist), _clamp8(c2_base[2] + dist)),
                    c2_base,
                    (_clamp8(c2_base[0] - dist), _clamp8(c2_base[1] - dist), _clamp8(c2_base[2] - dist)),
                )
                for i in range(16):
                    pidx = (((lo >> (16 + i)) & 1) << 1) | ((lo >> i) & 1)
                    rgb[i] = pal[pidx]
            elif diff == 1 and not (0 <= g0 + dg <= 31):
                # H mode (Khronos GLES 3.0 Spec Section C.1.3)
                # R1 = bits[62:59], G1 = bits[58:56]|bit[52], B1 = bit[51]|bits[49:47]
                # R2 = bits[46:43], G2 = bits[42:39], B2 = bits[38:35], da = bit[34], db = bit[32]
                ra = (hi >> 27) & 0x0F
                ga = (((hi >> 24) & 0x07) << 1) | ((hi >> 20) & 0x01)
                ba = (((hi >> 19) & 0x01) << 3) | ((hi >> 15) & 0x07)
                rb = (hi >> 11) & 0x0F
                gb = (hi >> 7) & 0x0F
                bb = (hi >> 3) & 0x0F
                c0v = ((ra << 4) | ra, (ga << 4) | ga, (ba << 4) | ba)
                c1v = ((rb << 4) | rb, (gb << 4) | gb, (bb << 4) | bb)
                d_idx = (hi & 0x04) | ((hi & 0x01) << 1)
                c0_packed = (c0v[0] << 16) | (c0v[1] << 8) | c0v[2]
                c1_packed = (c1v[0] << 16) | (c1v[1] << 8) | c1v[2]
                if c0_packed >= c1_packed:
                    d_idx |= 1
                dist = _ETC2_DIST_TABLE[d_idx]
                pal = (
                    (_clamp8(c0v[0] + dist), _clamp8(c0v[1] + dist), _clamp8(c0v[2] + dist)),
                    (_clamp8(c0v[0] - dist), _clamp8(c0v[1] - dist), _clamp8(c0v[2] - dist)),
                    (_clamp8(c1v[0] + dist), _clamp8(c1v[1] + dist), _clamp8(c1v[2] + dist)),
                    (_clamp8(c1v[0] - dist), _clamp8(c1v[1] - dist), _clamp8(c1v[2] - dist)),
                )
                for i in range(16):
                    pidx = (((lo >> (16 + i)) & 1) << 1) | ((lo >> i) & 1)
                    rgb[i] = pal[pidx]
            elif diff == 1 and not (0 <= b0 + db <= 31):
                # Planar mode
                ro = (hi >> 25) & 0x3F
                go = (((hi >> 24) & 1) << 6) | ((hi >> 17) & 0x3F)
                bo = (((hi >> 16) & 1) << 5) | (((hi >> 11) & 3) << 3) | ((hi >> 7) & 7)
                rh = (((hi >> 2) & 0x1F) << 1) | (hi & 1)
                gh = (lo >> 25) & 0x7F
                bh = (lo >> 19) & 0x3F
                rv = (lo >> 13) & 0x3F
                gv = (lo >> 6) & 0x7F
                bv = lo & 0x3F
                ro8 = (ro << 2) | (ro >> 4)
                go8 = (go << 1) | (go >> 6)
                bo8 = (bo << 2) | (bo >> 4)
                rh8 = (rh << 2) | (rh >> 4)
                gh8 = (gh << 1) | (gh >> 6)
                bh8 = (bh << 2) | (bh >> 4)
                rv8 = (rv << 2) | (rv >> 4)
                gv8 = (gv << 1) | (gv >> 6)
                bv8 = (bv << 2) | (bv >> 4)
                for px in range(4):
                    for py in range(4):
                        i = px * 4 + py
                        r = (px * (rh8 - ro8) + py * (rv8 - ro8) + 4 * ro8 + 2) >> 2
                        g = (px * (gh8 - go8) + py * (gv8 - go8) + 4 * go8 + 2) >> 2
                        b_v = (px * (bh8 - bo8) + py * (bv8 - bo8) + 4 * bo8 + 2) >> 2
                        rgb[i] = (_clamp8(r), _clamp8(g), _clamp8(b_v))
            else:
                # Individual or Differential ETC1 mode
                if diff == 1:
                    r1, g1, b1 = r0 + dr, g0 + dg, b0 + db
                    br0, bg0, bb0 = (r0 << 3) | (r0 >> 2), (g0 << 3) | (g0 >> 2), (b0 << 3) | (b0 >> 2)
                    br1, bg1, bb1 = (r1 << 3) | (r1 >> 2), (g1 << 3) | (g1 >> 2), (b1 << 3) | (b1 >> 2)
                else:
                    ra, rb = (hi >> 28) & 0x0F, (hi >> 24) & 0x0F
                    ga, gb = (hi >> 20) & 0x0F, (hi >> 16) & 0x0F
                    ba, bb = (hi >> 12) & 0x0F, (hi >> 8) & 0x0F
                    br0, bg0, bb0 = (ra << 4) | ra, (ga << 4) | ga, (ba << 4) | ba
                    br1, bg1, bb1 = (rb << 4) | rb, (gb << 4) | gb, (bb << 4) | bb
                t0 = _ETC_MOD_TABLES[(hi >> 5) & 7]
                t1 = _ETC_MOD_TABLES[(hi >> 2) & 7]
                for px in range(4):
                    for py in range(4):
                        i = px * 4 + py
                        sub = (py >= 2) if flip else (px >= 2)
                        br, bg, bb_c = (br1, bg1, bb1) if sub else (br0, bg0, bb0)
                        tbl = t1 if sub else t0
                        ms = (lo >> (16 + i)) & 1
                        ls = (lo >> i) & 1
                        # ETC1 index mapping: (ms,ls) -> (0,0)->+small, (0,1)->+large, (1,0)->-small, (1,1)->-large
                        mod_i = (ms << 1) | ls
                        delta = tbl[mod_i]
                        rgb[i] = (_clamp8(br + delta), _clamp8(bg + delta), _clamp8(bb_c + delta))

            for px in range(4):
                tx = bx * 4 + px
                if tx >= width:
                    continue
                for py in range(4):
                    ty = by * 4 + py
                    if ty >= height:
                        continue
                    i = px * 4 + py
                    a_idx = (a_bits >> ((15 - i) * 3)) & 7
                    alpha = _clamp8(a_base + a_mul * a_tbl[a_idx])
                    r, g, b_v = rgb[i]
                    o = ty * stride + tx * 4
                    out[o] = r
                    out[o + 1] = g
                    out[o + 2] = b_v
                    out[o + 3] = alpha
    return bytes(out)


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
        raw[dst] = 0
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


def crop_bottom_up_rgba(src_bu: bytes, sw: int, sh: int, rx: int, ry: int, rw: int, rh: int) -> bytes:
    """Crop rectangle (Unity bottom-up coordinates: rx, ry from bottom-left) from bottom-up RGBA."""
    out = bytearray(rw * rh * 4)
    for y in range(rh):
        sy = ry + y
        if 0 <= sy < sh:
            src_off = (sy * sw + rx) * 4
            dst_off = y * rw * 4
            copy_w = min(rw, sw - rx) * 4
            if copy_w > 0:
                out[dst_off : dst_off + copy_w] = src_bu[src_off : src_off + copy_w]
    return bytes(out)


def detect_pma(rgba: bytes) -> bool:
    semi = 0
    exceed = 0
    for i in range(0, len(rgba), 4 * 12):
        a = rgba[i + 3]
        if 8 < a < 245:
            semi += 1
            if rgba[i] > a + 3 or rgba[i + 1] > a + 3 or rgba[i + 2] > a + 3:
                exceed += 1
    return semi > 0 and (exceed / semi) < 0.02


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


def resolve_lang_tokens(txt: str, lang_mp: dict) -> str:
    if not txt:
        return ""
    def rep_bracket(m):
        tag = m.group(1)
        vi, en = lang_mp.get(("COMMON", tag)) or lang_mp.get(("ATTR", tag)) or lang_mp.get(("PET", tag)) or ("", "")
        return vi or en or tag
    def rep_ref(m):
        grp, key = m.group(1), m.group(2)
        vi, en = lang_mp.get((grp, key)) or ("", "")
        return resolve_lang_tokens(vi or en or key, lang_mp)
    out = re.sub(r"#<([A-Z0-9_]+)>\[([^\]]+)\]", rep_ref, txt)
    out = re.sub(r"#\[([^\]]+)\]", rep_bracket, out)
    return out


def classify_pet_anim(name: str) -> str:
    if name in ("idle", "come", "levelup"):
        return "lobby"
    if name in ("run", "walk", "walk_off", "float_1", "float_2", "flash_in", "flash_out", "down"):
        return "move"
    if name.startswith("attack"):
        return "attack"
    return "other"


def extract_pet_spine_bundle(key: str, ab_name: str, out_prefix: str):
    ab_path = os.path.join(RAW_ASSETS_DIR, ab_name)
    assert os.path.isfile(ab_path), f"Missing bundle: {ab_path}"
    raw = open(ab_path, "rb").read()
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
            nl = struct.unpack_from("<I", pl, 0)[0]
            tname = pl[4 : 4 + nl].decode("utf-8", "replace")
            for off in range((4 + nl + 3) & ~3, min(64 + nl, len(pl) - 20), 4):
                w, h, csz = struct.unpack_from("<III", pl, off)
                if w in (128, 256, 512, 1024, 2048) and h in (128, 256, 512, 1024, 2048) and csz == w * h * 4 and csz <= len(ress):
                    tex_meta = (tname, w, h, csz)
                    break

    assert sk_raw and at_txt and tex_meta, f"Incomplete Spine bundle in {ab_name}"
    _, tw, th, tsz = tex_meta
    rgba = ress[:tsz]
    is_pma = detect_pma(rgba)

    skel_file = f"{out_prefix}.skel"
    atlas_file = f"{out_prefix}.atlas"
    tex_file = f"{out_prefix}.png"

    atlas_lines = at_txt.replace("\r\n", "\n").split("\n")
    for idx, ln in enumerate(atlas_lines):
        if ln.strip():
            atlas_lines[idx] = tex_file
            break
    atlas_norm = "\n".join(atlas_lines)

    with open(os.path.join(OUT_PET_SPINE, skel_file), "wb") as f:
        f.write(sk_raw)
    with open(os.path.join(OUT_PET_SPINE, atlas_file), "w", encoding="utf-8", newline="\n") as f:
        f.write(atlas_norm)
    png_bytes = encode_rgba_png_topdown(tw, th, rgba)
    with open(os.path.join(OUT_PET_SPINE, tex_file), "wb") as f:
        f.write(png_bytes)

    sk = sc.FullSkel41(sk_raw)
    sk.parse()
    anims = [{"name": an, "group": classify_pet_anim(an)} for an in sk.animations.keys()]
    skins = [s["name"] for s in sk.skins if s["name"] != "default"]
    print(f"  [SPINE] {key}: {tex_file} ({tw}x{th}), skins={skins}, anims={len(anims)}")
    return {
        "bundleInfo": {
            "skelFile": skel_file,
            "atlasFile": atlas_file,
            "textureFile": tex_file,
            "textureSize": [tw, th],
            "pma": is_pma,
            "slotCount": len(sk.slots),
            "spineVersion": sk.version,
        },
        "skins": skins,
        "animations": anims,
    }


def extract_pet_icons():
    ab_path = os.path.join(RAW_ASSETS_DIR, "image_icon_pet.ab")
    raw = open(ab_path, "rb").read()
    ur, nodes, st = b.decode_unityfs_bundle(raw)
    cab = st[nodes[0][1] : nodes[0][1] + nodes[0][2]]
    ress = st[nodes[1][1] : nodes[1][1] + nodes[1][2]]
    _, doff, _, _, objs = b.parse_sf_layout(cab)

    extracted = {}
    sactx_rgba = None
    sactx_w = 512
    sactx_h = 512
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
        if fmt not in (4, 47) or csz <= 0:
            continue
        sd_off, sd_sz = struct.unpack_from("<QI", pl, p + 96)
        if sd_sz != csz or sd_off + sd_sz > len(ress):
            continue
        chunk = ress[sd_off : sd_off + sd_sz]
        if fmt == 4 and nm.startswith("ui_ass_"):
            png_b = encode_rgba_png_topdown(w, h, chunk)
            out_p = os.path.join(OUT_PET_ICONS, f"{nm}.png")
            open(out_p, "wb").write(png_b)
            extracted[nm] = f"{nm}.png"
        elif fmt == 47 and "pet_icon" in nm:
            sactx_w, sactx_h = w, h
            sactx_rgba = decode_etc2_rgba8(w, h, chunk)

    # Parse exact m_RenderDataMap rects from SpriteAtlas for ui_ass_a_1..3
    if sactx_rgba:
        sa = next((o for o in objs if o["cid"] == 687078895), None)
        if sa:
            apl = cab[doff + sa["bstart"] : doff + sa["bstart"] + sa["bsize"]]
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
                names.append(apl[pos : pos + l].decode("ascii", "replace"))
                pos = (pos + l + 3) & ~3
            rcnt = struct.unpack_from("<I", apl, pos)[0]
            pos += 4
            for i in range(rcnt):
                rx, ry, rw, rh = struct.unpack_from("<4f", apl, pos + 48)
                nm = names[i] if i < len(names) else ""
                if nm in ("ui_ass_a_1", "ui_ass_a_2", "ui_ass_a_3"):
                    ix, iy, iw, ih = int(round(rx)), int(round(ry)), int(round(rw)), int(round(rh))
                    cropped = crop_bottom_up_rgba(sactx_rgba, sactx_w, sactx_h, ix, iy, iw, ih)
                    # Pad to 117x117 canvas centered horizontally & bottom-aligned
                    cw, ch = 117, 117
                    canvas = bytearray(cw * ch * 4)
                    ox = max(0, (cw - iw) // 2)
                    for row in range(min(ih, ch)):
                        copy_w = min(iw, cw - ox) * 4
                        s_off = row * iw * 4
                        d_off = (row * cw + ox) * 4
                        canvas[d_off : d_off + copy_w] = cropped[s_off : s_off + copy_w]
                    out_p = os.path.join(OUT_PET_ICONS, f"{nm}.png")
                    open(out_p, "wb").write(encode_rgba_png_topdown(cw, ch, bytes(canvas)))
                    extracted[nm] = f"{nm}.png"
                pos += 108
    print(f"  [ICONS] Extracted {len(extracted)} pet icons -> {OUT_PET_ICONS}")
    return extracted


def build_pet_manifest(spine_bundles: dict, icons: dict):
    lang = load_lang_full()
    pet_tsv = os.path.join(SD_CFG_DIR, "pet.txt")
    if not os.path.isfile(pet_tsv):
        pet_tsv = os.path.join(CFG_DIR, "pet.txt")
    _, pet_rows = read_tsv(pet_tsv)
    pet_row_by_id = {r["id"].strip(): r for r in pet_rows if (r.get("id") or "").strip()}

    pets_meta = [
        ("assist_1", "ui_ass_a_1.png", "marksman", "a1", 1, "Hệ A · Súng máy", "Làm chậm 50%", "Gacha Pet / Cửa hàng"),
        ("assist_2", "ui_ass_a_2.png", "marksman", "a2", 1, "Hệ A · Bắn tỉa", "+10% Tỉ lệ chí mạng", "Gacha Pet / Cửa hàng"),
        ("assist_3", "ui_ass_a_3.png", "marksman", "a3", 1, "Hệ A · Shotgun", "Gây Trọng thương +10% ST", "Gacha Pet / Cửa hàng"),
        ("assist_4", "ui_ass_a_4.png", "dandelion", "f1", 1, "Hệ A · Bồ Công Anh", "Chiến đấu tầm xa (Hero/NPC)", "Tài nguyên trong game (assist_a_m_1)"),
        ("assist_5", "ui_ass_a_5.png", "turtle", "a1", 1, "Hệ A · Rùa đầu bếp", "Trợ chiến hỗ trợ hồi phục", "Tài nguyên trong game (assist_a_heal)"),
        ("assist_6", "ui_ass_b_1.png", None, None, 2, "Hệ B · Tấn công α", "Tăng Tấn công vĩnh viễn cho nhân vật", "Cửa hàng / Sự kiện"),
        ("assist_7", "ui_ass_b_2.png", None, None, 2, "Hệ B · Tấn công β", "Tăng mạnh Tấn công cho nhân vật", "Cửa hàng / Sự kiện"),
        ("assist_8", "ui_ass_b_3.png", None, None, 2, "Hệ B · ST Chí mạng α", "Tăng Sát thương Chí mạng", "Cửa hàng / Sự kiện"),
        ("assist_9", "ui_ass_b_4.png", None, None, 2, "Hệ B · ST Chí mạng β", "Tăng mạnh Sát thương Chí mạng", "Cửa hàng / Sự kiện"),
        ("assist_10", "ui_ass_b_5.png", None, None, 2, "Hệ B · Máu tối đa α", "Tăng Máu tối đa", "Cửa hàng / Sự kiện"),
        ("assist_11", "ui_ass_b_6.png", None, None, 2, "Hệ B · Máu tối đa β", "Tăng mạnh Máu tối đa", "Cửa hàng / Sự kiện"),
    ]

    pets = []
    for pid, icon_fn, bkey, sskin, ptype, sub_lbl, fallback_skill, source in pets_meta:
        vi_raw, en_raw = lang.get(("PET_NAME", pid)) or ("", pid)
        name_vi = resolve_lang_tokens(vi_raw, lang) or en_raw or pid
        # Capitalize single-word lowercase Vietnamese name ('rùa' -> 'Rùa') and tidy B-pet names
        if name_vi == "rùa":
            name_vi = "Rùa"
        if name_vi.startswith("khả năng·"):
            name_vi = "Hệ B · " + name_vi[len("khả năng·"):]
        name_en = resolve_lang_tokens(en_raw, lang)

        desc_vi, desc_en = lang.get(("PET_DESC", pid)) or ("", "")
        skill_txt = resolve_lang_tokens(desc_vi or desc_en, lang) or fallback_skill
        row = pet_row_by_id.get(pid)
        b_anims = spine_bundles[bkey]["animations"] if bkey and bkey in spine_bundles else []
        def_anim = "idle"
        if b_anims and not any(a["name"] == "idle" for a in b_anims):
            def_anim = b_anims[0]["name"]

        pets.append({
            "id": pid,
            "name": name_vi,
            "enName": name_en,
            "petType": ptype,
            "groupLabel": sub_lbl,
            "iconFile": icon_fn if icon_fn.replace(".png", "") in icons else icon_fn,
            "bundle": bkey,
            "spineSkin": sskin,
            "defaultAnim": def_anim,
            "skill": skill_txt,
            "source": source,
            "maxEnergy": int(row["max_energy"]) if row and (row.get("max_energy") or "").isdigit() else 100,
        })

    bundles_out = {
        k: {
            **v["bundleInfo"],
            "animations": v["animations"],
        }
        for k, v in spine_bundles.items()
    }
    manifest = {
        "bundles": bundles_out,
        "pets": pets,
    }
    out_json = os.path.join(OUT_PETS, "pet_manifest.json")
    with open(out_json, "w", encoding="utf-8") as f:
        json.dump(manifest, f, ensure_ascii=False, indent=2)
    print(f"  [MANIFEST] {out_json}: {len(bundles_out)} Spine bundles, {len(pets)} pets")


if __name__ == "__main__":
    os.makedirs(OUT_PET_SPINE, exist_ok=True)
    os.makedirs(OUT_PET_ICONS, exist_ok=True)
    bundles = {}
    for k, ab, pref in PET_SPINE_BUNDLES:
        bundles[k] = extract_pet_spine_bundle(k, ab, pref)
    icons = extract_pet_icons()
    build_pet_manifest(bundles, icons)
    print("DONE!")
