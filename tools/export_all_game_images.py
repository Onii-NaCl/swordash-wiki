#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
100% READ-ONLY full image exporter for Swordash -> Swordash/swordash_all_images.zip
Extracts:
  - All Texture2D images from 219 base AssetBundles (RGBA32, RGB24, Alpha8, ETC1_RGB4, ETC2_RGBA8)
  - Individual sliced sprites from SpriteAtlas (cid=687078895) in icon/UI bundles
  - Custom mod UI/icon bundles from Swordash/assets/ (image_icon_custom_*, image_ui_skins_custom_*, battle_ui_custom_*)
  - Direct .png/.jpg/.jpeg/.webp files from 04_Extracted_Raw_APK/ (placed under apk_raw/)
  - INDEX.txt summary inside the zip
"""
import os
import re
import struct
import sys
import time
import zipfile
import zlib
from collections import Counter
from concurrent.futures import ProcessPoolExecutor, as_completed

SCRIPT_DIR = os.path.dirname(os.path.abspath(__file__))
WIKI_DIR = os.path.abspath(os.path.join(SCRIPT_DIR, ".."))
SW_DIR = os.path.abspath(os.path.join(WIKI_DIR, ".."))
TOOLS_DIR = os.path.join(SW_DIR, "tools")
RAW_APK_DIR = os.path.join(SW_DIR, "reference", "source_extracted", "04_Extracted_Raw_APK")
RAW_ASSETS_DIR = os.path.join(RAW_APK_DIR, "assets")
MOD_ASSETS_DIR = os.path.join(SW_DIR, "assets")
OUT_ZIP = os.path.join(SW_DIR, "swordash_all_images.zip")

sys.path.insert(0, TOOLS_DIR)
sys.path.insert(0, SCRIPT_DIR)

import build_icons_v243 as b
from extract_pet_web_assets import (
    _EAC_MOD_TABLES,
    _ETC2_DIST_TABLE,
    _ETC_MOD_TABLES,
    _clamp8,
    _s3,
    crop_bottom_up_rgba,
    decode_etc2_rgba8,
    encode_rgba_png_topdown,
)


def decode_etc1_rgb4(width: int, height: int, data: bytes) -> bytes:
    """Decode ETC_RGB4 (Unity TextureFormat=34, 8 bytes per 4x4 block) to bottom-up RGBA8."""
    bw = (width + 3) >> 2
    bh = (height + 3) >> 2
    out = bytearray(width * height * 4)
    stride = width * 4
    pos = 0
    for by in range(bh):
        for bx in range(bw):
            if pos + 8 > len(data):
                break
            hi, lo = struct.unpack_from(">II", data, pos)
            pos += 8
            diff = (hi >> 1) & 1
            flip = hi & 1
            if diff:
                r0 = (hi >> 27) & 0x1F
                dr = _s3((hi >> 24) & 0x07)
                g0 = (hi >> 19) & 0x1F
                dg = _s3((hi >> 16) & 0x07)
                b0 = (hi >> 11) & 0x1F
                db = _s3((hi >> 8) & 0x07)
                r1, g1, b1 = r0 + dr, g0 + dg, b0 + db
                br0 = (r0 << 3) | (r0 >> 2)
                bg0 = (g0 << 3) | (g0 >> 2)
                bb0 = (b0 << 3) | (b0 >> 2)
                br1 = (r1 << 3) | (r1 >> 2)
                bg1 = (g1 << 3) | (g1 >> 2)
                bb1 = (b1 << 3) | (b1 >> 2)
            else:
                ra, rb = (hi >> 28) & 0x0F, (hi >> 24) & 0x0F
                ga, gb = (hi >> 20) & 0x0F, (hi >> 16) & 0x0F
                ba, bb = (hi >> 12) & 0x0F, (hi >> 8) & 0x0F
                br0, bg0, bb0 = (ra << 4) | ra, (ga << 4) | ga, (ba << 4) | ba
                br1, bg1, bb1 = (rb << 4) | rb, (gb << 4) | gb, (bb << 4) | bb
            t0 = _ETC_MOD_TABLES[(hi >> 5) & 7]
            t1 = _ETC_MOD_TABLES[(hi >> 2) & 7]
            for px in range(4):
                tx = bx * 4 + px
                if tx >= width:
                    continue
                for py in range(4):
                    ty = by * 4 + py
                    if ty >= height:
                        continue
                    i = px * 4 + py
                    sub = (py >= 2) if flip else (px >= 2)
                    br, bg, bb_c = (br1, bg1, bb1) if sub else (br0, bg0, bb0)
                    tbl = t1 if sub else t0
                    ms = (lo >> (16 + i)) & 1
                    ls = (lo >> i) & 1
                    delta = tbl[(ms << 1) | ls]
                    o = ty * stride + tx * 4
                    out[o] = _clamp8(br + delta)
                    out[o + 1] = _clamp8(bg + delta)
                    out[o + 2] = _clamp8(bb_c + delta)
                    out[o + 3] = 255
    return bytes(out)


def decode_texture_to_rgba(w: int, h: int, fmt: int, chunk: bytes):
    """Return bottom-up RGBA8 bytes, or None if unsupported."""
    if fmt == 4:
        expected = w * h * 4
        if len(chunk) >= expected:
            return chunk[:expected]
        return None
    if fmt == 3:
        expected = w * h * 3
        if len(chunk) < expected:
            return None
        out = bytearray(w * h * 4)
        out[0::4] = chunk[0:expected:3]
        out[1::4] = chunk[1:expected:3]
        out[2::4] = chunk[2:expected:3]
        out[3::4] = b"\xFF" * (w * h)
        return bytes(out)
    if fmt == 1:
        expected = w * h
        if len(chunk) < expected:
            return None
        out = bytearray(w * h * 4)
        a = chunk[:expected]
        out[0::4] = a
        out[1::4] = a
        out[2::4] = a
        out[3::4] = b"\xFF" * expected
        return bytes(out)
    if fmt == 47:
        return decode_etc2_rgba8(w, h, chunk)
    if fmt == 34:
        return decode_etc1_rgb4(w, h, chunk)
    return None


def safe_name(name: str) -> str:
    s = re.sub(r'[<>:"/\\|?*\x00-\x1f]', "_", name).strip().strip(".")
    return s or "unnamed"


def classify_bundle(ab_name: str, is_mod: bool) -> str:
    stem = ab_name[:-3] if ab_name.endswith(".ab") else ab_name
    if is_mod:
        return f"mod_custom/{safe_name(stem)}"
    if ab_name.startswith("image_icon_"):
        return f"icons/{safe_name(stem[len('image_icon_'):])}"
    if ab_name.startswith("image_"):
        return f"image/{safe_name(stem[len('image_'):])}"
    if ab_name.startswith("ui"):
        return f"ui/{safe_name(stem)}"
    if ab_name.startswith("battle_character_"):
        return f"battle_character/{safe_name(stem[len('battle_character_'):])}"
    if ab_name.startswith("battle_"):
        return f"battle_other/{safe_name(stem[len('battle_'):])}"
    return f"other_ab/{safe_name(stem)}"


def parse_sprite_atlas_rects(cab: bytes, doff: int, obj: dict):
    """Return list of (name, ix, iy, iw, ih, tex_path_id)."""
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
            tex_pid = struct.unpack_from("<q", apl, pos + 4)[0]
            rx, ry, rw, rh = struct.unpack_from("<4f", apl, pos + 48)
            nm = names[i] if i < len(names) else f"sprite_{i}"
            out.append((nm, int(round(rx)), int(round(ry)), int(round(rw)), int(round(rh)), tex_pid))
            pos += 108
        return out
    except Exception:
        return []


def process_one_bundle(args):
    ab_path, ab_name, is_mod = args
    sys.path.insert(0, TOOLS_DIR)
    sys.path.insert(0, SCRIPT_DIR)
    results = []  # (zip_rel_path, png_bytes)
    skipped = []
    errors = []
    folder = classify_bundle(ab_name, is_mod)
    used_names = set()

    def unique_path(rel_dir: str, base_nm: str) -> str:
        bn = safe_name(base_nm)
        cand = f"{rel_dir}/{bn}.png"
        idx = 2
        while cand.lower() in used_names:
            cand = f"{rel_dir}/{bn}_{idx}.png"
            idx += 1
        used_names.add(cand.lower())
        return cand

    try:
        raw = open(ab_path, "rb").read()
        ur, nodes, st = b.decode_unityfs_bundle(raw)
        ress_map = {}
        for n in nodes:
            n_name, n_off, n_sz = n[0], n[1], n[2]
            if n_name.endswith(".resS") or n_name.endswith(".resource"):
                ress_map[n_name] = st[n_off : n_off + n_sz]
        default_ress = next(iter(ress_map.values()), b"")

        for n in nodes:
            n_name, n_off, n_sz = n[0], n[1], n[2]
            if n_name.endswith(".resS") or n_name.endswith(".resource"):
                continue
            cab = st[n_off : n_off + n_sz]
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
                    # Try matching .resS filename string
                    for rn, rb in ress_map.items():
                        if sd_off + sd_sz <= len(rb):
                            chunk = rb[sd_off : sd_off + sd_sz]
                            break
                elif sd_sz == 0:
                    # Inline image data directly in payload before m_StreamData
                    # Find bytes block right after image data length field
                    for off in range(p + 60, len(pl) - csz - 4, 4):
                        dlen = struct.unpack_from("<I", pl, off)[0]
                        if dlen == csz and off + 4 + csz <= len(pl):
                            chunk = pl[off + 4 : off + 4 + csz]
                            break

                if chunk is None:
                    skipped.append(f"{ab_name}:{nm} (missing data, fmt={fmt}, {w}x{h})")
                    continue

                rgba = decode_texture_to_rgba(w, h, fmt, chunk)
                if rgba is None:
                    skipped.append(f"{ab_name}:{nm} (unsupported fmt={fmt}, {w}x{h})")
                    continue

                tex_by_pid[o["pid"]] = (nm, w, h, rgba)
                if nm.startswith("sactx-"):
                    sactx_list.append((nm, w, h, rgba))
                # Save full texture (for atlases, save in _atlas subfolder so clean sprites sit right outside)
                target_dir = f"{folder}/_atlas" if nm.startswith("sactx-") else folder
                png_b = encode_rgba_png_topdown(w, h, rgba)
                results.append((unique_path(target_dir, nm), png_b))

            # Slice SpriteAtlas objects into crisp individual PNGs
            for o in objs:
                if o["cid"] != 687078895:
                    continue
                rects = parse_sprite_atlas_rects(cab, doff, o)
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
                    cropped = crop_bottom_up_rgba(rgba, tw, th, ix, iy, iw, ih)
                    png_b = encode_rgba_png_topdown(iw, ih, cropped)
                    results.append((unique_path(folder, snm), png_b))
    except Exception as ex:
        errors.append(f"{ab_name}: {ex}")

    return results, skipped, errors


def main():
    t0 = time.time()
    tasks = []
    for fn in sorted(os.listdir(RAW_ASSETS_DIR)):
        if fn.endswith(".ab"):
            tasks.append((os.path.join(RAW_ASSETS_DIR, fn), fn, False))

    if os.path.isdir(MOD_ASSETS_DIR):
        for fn in sorted(os.listdir(MOD_ASSETS_DIR)):
            if fn.endswith(".ab") and (
                fn.startswith("image_icon_custom_")
                or fn.startswith("image_ui_skins_custom_")
                or fn.startswith("battle_ui_custom_")
                or fn.startswith("battle_magic_unit_weapon")
            ):
                tasks.append((os.path.join(MOD_ASSETS_DIR, fn), fn, True))

    workers = max(2, min(8, os.cpu_count() or 4))
    print(f"Exporting {len(tasks)} AssetBundles using {workers} workers -> {OUT_ZIP}")

    all_skipped = []
    all_errors = []
    folder_counts = Counter()
    total_written = 0

    with zipfile.ZipFile(OUT_ZIP, "w", compression=zipfile.ZIP_DEFLATED, compresslevel=1) as zf:
        with ProcessPoolExecutor(max_workers=workers) as ex:
            futs = [ex.submit(process_one_bundle, t) for t in tasks]
            done = 0
            for fut in as_completed(futs):
                done += 1
                res, sk, er = fut.result()
                all_skipped.extend(sk)
                all_errors.extend(er)
                for zpath, pbytes in res:
                    zf.writestr(zpath, pbytes)
                    folder_counts[zpath.split("/")[0]] += 1
                    total_written += 1
                if done % 25 == 0 or done == len(tasks):
                    print(f"  [{done}/{len(tasks)}] images written: {total_written} ({time.time()-t0:.1f}s)")

        # Copy direct .png/.jpg/.jpeg/.webp from extracted APK
        apk_count = 0
        for root, _, files in os.walk(RAW_APK_DIR):
            if root.startswith(RAW_ASSETS_DIR):
                continue
            for fn in sorted(files):
                if fn.lower().endswith((".png", ".jpg", ".jpeg", ".webp")):
                    full = os.path.join(root, fn)
                    rel = os.path.relpath(full, RAW_APK_DIR).replace("\\", "/")
                    zf.write(full, f"apk_raw/{rel}")
                    apk_count += 1
                    total_written += 1
        folder_counts["apk_raw"] = apk_count

        summary_lines = [
            f"Swordash All Game Images Export",
            f"Total files: {total_written}",
            f"Elapsed: {time.time()-t0:.1f}s",
            "",
            "Counts by top-level folder:",
        ]
        for k, v in sorted(folder_counts.items()):
            summary_lines.append(f"  {k}: {v}")
        if all_skipped:
            summary_lines.append(f"\nSkipped textures ({len(all_skipped)}):")
            summary_lines.extend(f"  {s}" for s in all_skipped)
        if all_errors:
            summary_lines.append(f"\nErrors ({len(all_errors)}):")
            summary_lines.extend(f"  {e}" for e in all_errors)
        zf.writestr("INDEX.txt", "\n".join(summary_lines))

    sz_mb = os.path.getsize(OUT_ZIP) / (1024 * 1024)
    print(f"\nDONE! {total_written} images -> {OUT_ZIP} ({sz_mb:.1f} MB) in {time.time()-t0:.1f}s")
    print(f"Skipped: {len(all_skipped)}, Errors: {len(all_errors)}")
    for k, v in sorted(folder_counts.items()):
        print(f"  {k}: {v}")


if __name__ == "__main__":
    main()
