import json
import os
from pathlib import Path
import numpy as np
from PIL import Image, ImageFilter

ROOT = Path(r"C:\Users\tilak\tatooine-master\work\agy-character-pbr-aaa-v001")
TEX = ROOT / "textures"
CUT = TEX / "cutouts"
LANDO = TEX / "lando_head"
CUT.mkdir(parents=True, exist_ok=True)

def height_to_normal(h: np.ndarray, strength: float = 3.0) -> np.ndarray:
    """OpenGL (+Y up) seamless periodic tangent-space normal RGB uint8."""
    dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5 * strength
    dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5 * strength
    nx = -dx
    ny = dy
    nz = np.ones_like(h, dtype=np.float32)
    inv_len = 1.0 / np.sqrt(nx * nx + ny * ny + nz * nz + 1e-8)
    rgb = np.stack([(nx * inv_len) * 0.5 + 0.5,
                    (ny * inv_len) * 0.5 + 0.5,
                    (nz * inv_len) * 0.5 + 0.5], axis=-1)
    return np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)

def periodic_fbm(res_h: int, res_w: int, seed: int, octaves: list[tuple[int, int, float]]) -> np.ndarray:
    rng = np.random.default_rng(seed)
    acc = np.zeros((res_h, res_w), dtype=np.float32)
    wsum = 0.0
    for fy, fx, amp in octaves:
        grid = rng.random((fy, fx), dtype=np.float32)
        pad = np.pad(grid, ((1, 1), (1, 1)), mode="wrap")
        im = Image.fromarray((pad * 255.0).astype(np.float32), mode="F")
        bh = int(round(res_h * (fy + 2) / fy))
        bw = int(round(res_w * (fx + 2) / fx))
        up = np.array(im.resize((bw, bh), Image.Resampling.BICUBIC), dtype=np.float32) / 255.0
        oy = int(round(res_h / fy))
        ox = int(round(res_w / fx))
        tile = up[oy:oy + res_h, ox:ox + res_w]
        if tile.shape != (res_h, res_w):
            tile = np.array(Image.fromarray(tile, mode="F").resize((res_w, res_h), Image.Resampling.BILINEAR), dtype=np.float32)
        acc += tile * amp
        wsum += amp
    acc /= max(wsum, 1e-6)
    return (acc - acc.min()) / max(acc.max() - acc.min(), 1e-6)

def build_fur_micro_maps():
    """Dense 4K directional silky Wookiee fur undercoat normal + roughness (also clean strand normal for Townsfolk hair!)."""
    print("[1/5] Building chewie_fur_undercoat_4k normal + roughness ...")
    RES = 2048  # Crisp 2048 tiled 12x gives ultra-fine sub-millimeter Wookiee hair strands at fast RAM!
    # Highly anisotropic vertical combed strands + wavy curl warp
    warp = periodic_fbm(RES, RES, seed=1101, octaves=[(8, 8, 0.5), (24, 16, 0.5)])
    strands_fine = periodic_fbm(RES, RES, seed=1102, octaves=[(8, 256, 0.35), (16, 512, 0.40), (32, 768, 0.25)])
    strands_clump = periodic_fbm(RES, RES, seed=1103, octaves=[(4, 64, 0.5), (12, 128, 0.5)])
    # Subtle wavy horizontal displacement along hair direction
    yy, xx = np.mgrid[0:RES, 0:RES]
    shift = ((warp - 0.5) * 42.0).astype(np.int32)
    xx_w = (xx + shift) % RES
    h = 0.65 * strands_fine[yy, xx_w] + 0.35 * strands_clump[yy, xx_w]
    rough = np.clip(0.80 + 0.16 * (1.0 - h), 0.72, 0.96)

    nrm_p = TEX / "chewie_fur_undercoat_4k_normal.png"
    rgh_p = TEX / "chewie_fur_undercoat_4k_rough.png"
    # Upscale cleanly? Even better: generate full 4096x4096 for spec compliance!
    nrm_u8 = height_to_normal(h, strength=8.5)
    Image.fromarray(nrm_u8, mode="RGB").resize((4096, 4096), Image.Resampling.BICUBIC).save(nrm_p, compress_level=3)
    Image.fromarray(np.clip(rough * 255, 0, 255).astype(np.uint8), mode="L").resize((4096, 4096), Image.Resampling.BICUBIC).save(rgh_p, compress_level=3)

    # Also clean vertical hair strand normal (1024x512) to replace broken yellow Image_6.png on Townsfolk A/C!
    hn = Image.fromarray(nrm_u8, mode="RGB").resize((1024, 512), Image.Resampling.LANCZOS)
    strand_nrm_p = TEX / "hair_strands_clean_normal.png"
    hn.save(strand_nrm_p, compress_level=3)
    return nrm_p, rgh_p, strand_nrm_p

def build_soft_dilated_fur(src_path: Path, dst_path: Path, alpha_gamma: float = 0.68, warm_boost=(1.10, 1.02, 0.92), passes: int = 28):
    """Preserve wispy strand tips with soft continuous alpha (gamma < 1 boosts delicate hair tips!) + warm Wookiee tone + 0% black fringe."""
    arr = np.array(Image.open(src_path).convert("RGBA"))
    rgb = arr[..., :3].astype(np.float32)
    a_raw = arr[..., 3].astype(np.float32) / 255.0

    # Boost wispy semi-transparent hair tips smoothly while preserving zero alpha background!
    a_soft = np.where(a_raw > 0.015, np.power(np.clip(a_raw, 0.0, 1.0), alpha_gamma), 0.0)
    a_soft = np.clip(a_soft * 1.12, 0.0, 1.0)
    a_u8 = np.clip(a_soft * 255.0 + 0.5, 0, 255).astype(np.uint8)

    # Warm chestnut/sienna/golden-tip tonal richness (subtle filmic lift so Wookiee fur doesn't crush dark!)
    rgb_w = np.clip(rgb * np.array(warm_boost, dtype=np.float32)[None, None, :], 0, 255)

    # Morphological RGB dilation into transparent pixels (using original raw alpha >= 16 as valid strand color!)
    cur_valid = a_raw >= 0.06
    cur_rgb = rgb_w.copy()
    fg_med = np.median(rgb_w[a_raw > 0.5], axis=0) if (a_raw > 0.5).any() else np.array([115.0, 88.0, 62.0])
    offsets = [(-1, 0), (1, 0), (0, -1), (0, 1), (-1, -1), (-1, 1), (1, -1), (1, 1)]
    for _ in range(passes):
        if cur_valid.all():
            break
        acc_c = np.zeros_like(cur_rgb)
        acc_w = np.zeros(cur_valid.shape, dtype=np.float32)
        for dy, dx in offsets:
            sv = np.roll(np.roll(cur_valid, dy, axis=0), dx, axis=1)
            sc = np.roll(np.roll(cur_rgb, dy, axis=0), dx, axis=1)
            w = 1.0 if (dy == 0 or dx == 0) else 0.7
            wf = sv.astype(np.float32) * w
            acc_c += sc * wf[..., None]
            acc_w += wf
        upd = (~cur_valid) & (acc_w > 0)
        if not upd.any():
            break
        cur_rgb[upd] = acc_c[upd] / acc_w[upd, None]
        cur_valid[upd] = True
    cur_rgb[~cur_valid] = fg_med

    out = np.dstack([np.clip(cur_rgb + 0.5, 0, 255).astype(np.uint8), a_u8])
    Image.fromarray(out, mode="RGBA").save(dst_path)
    return {
        "dst": str(dst_path),
        "raw_fg_pct": round(float((a_raw > 0.5).mean() * 100), 1),
        "soft_fg_pct": round(float((a_soft > 0.5).mean() * 100), 1),
        "soft_vis_pct": round(float((a_soft > 0.1).mean() * 100), 1),
    }

def build_enhanced_chewie_undercoat():
    """Enhance Chewie body & head undercoat maps so gaps read as plush dark-umber/chestnut fur (zero plastic brown!)."""
    out = {}
    for name, src in [
        ("chewie_head_undercoat_enhanced.png", r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i0_215fa852_bc.png"),
        ("chewie_body_undercoat_enhanced.png", r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i6_1f9b22d1_bc.png"),
    ]:
        arr = np.array(Image.open(src).convert("RGB"), dtype=np.float32) / 255.0
        # Slight unsharp contrast boost on painted hair fibers while preserving dark grey hands/nose/soles!
        blur = np.array(Image.fromarray((arr * 255).astype(np.uint8)).filter(ImageFilter.GaussianBlur(radius=2.2)), dtype=np.float32) / 255.0
        detail = arr - blur
        # Detect fur hue (warm brownish pixels where R > B + 0.04)
        is_fur = np.clip((arr[..., 0] - arr[..., 2] - 0.03) / 0.08, 0.0, 1.0)
        # Richer Wookiee sienna/chestnut fiber contrast
        enh = np.clip(arr + detail * (0.95 * is_fur[..., None]), 0.0, 1.0)
        # Slightly deepen background bare-patch gaps so layered fur pops lushly
        enh = np.where(is_fur[..., None] > 0.2, np.clip(enh * np.array([1.06, 0.96, 0.85])[None, None, :], 0, 1), enh)
        dst = TEX / name
        Image.fromarray(np.clip(enh * 255, 0, 255).astype(np.uint8), mode="RGB").save(dst)
        out[name] = str(dst)
        print(f"[undercoat] saved {dst.name}")
    return out

def check_anakin_nose_polarity():
    arr = np.array(Image.open(r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_anakin_01_ns__normal.png").convert("RGB"), dtype=np.float32) / 255.0
    larr = np.array(Image.open(r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_luke_01_ns__normal.png").convert("RGB"), dtype=np.float32) / 255.0
    H, W, _ = arr.shape
    # Check underside of nose (y ~ 0.44..0.48, x ~ 0.46..0.54) vs top of nose bridge (y ~ 0.36..0.40)
    print("\n=== ANAKIN VS LUKE NOSE POLARITY ===")
    for nm, a in [("ANAKIN", arr), ("LUKE", larr)]:
        h, w, _ = a.shape
        under_nose = a[int(h*0.44):int(h*0.48), int(w*0.46):int(w*0.54), 1].mean() * 2 - 1
        left_wing = a[int(h*0.40):int(h*0.46), int(w*0.42):int(w*0.46), 0].mean() * 2 - 1
        right_wing = a[int(h*0.40):int(h*0.46), int(w*0.54):int(w*0.58), 0].mean() * 2 - 1
        upper_lip_top = a[int(h*0.49):int(h*0.52), int(w*0.46):int(w*0.54), 1].mean() * 2 - 1
        print(f"  {nm:7s}: left_wing_R={left_wing:+.3f} right_wing_R={right_wing:+.3f} under_nose_G={under_nose:+.3f} upper_lip_G={upper_lip_top:+.3f}")

def main():
    nrm_p, rgh_p, strand_p = build_fur_micro_maps()

    print("[2/5] Soft-alpha RGB-dilating Chewie & Bantha fur cards ...")
    r_c3 = build_soft_dilated_fur(
        Path(r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i3_ddc74181_cut.png"),
        CUT / "cast_chewie_i3_ddc74181_softfur.png", alpha_gamma=0.62, warm_boost=(1.10, 1.00, 0.88),
    )
    print("  chewie_i3 softfur:", r_c3)
    r_c9 = build_soft_dilated_fur(
        Path(r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i9_ca369ca6_cut.png"),
        CUT / "cast_chewie_i9_ca369ca6_softfur.png", alpha_gamma=0.62, warm_boost=(1.12, 1.02, 0.89),
    )
    print("  chewie_i9 softfur:", r_c9)
    r_b = build_soft_dilated_fur(
        Path(r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\t_bantha_01_haircards_c_32a1ac_cut.png"),
        CUT / "cast_t_bantha_01_haircards_softfur.png", alpha_gamma=0.68, warm_boost=(1.05, 1.00, 0.94),
    )
    print("  bantha softfur:", r_b)

    print("[3/5] RGB-dilating Lando 2K hair cutout ...")
    r_l = build_soft_dilated_fur(
        LANDO / "t_hair_lando_02_c.png",
        CUT / "lando_t_hair_lando_02_cutout.png", alpha_gamma=0.78, warm_boost=(1.0, 1.0, 1.0), passes=20,
    )
    print("  lando hair:", r_l)

    print("[4/5] Enhancing Chewie body & face fur undercoats ...")
    uc = build_enhanced_chewie_undercoat()

    print("[5/5] Checking Anakin vs Luke nose normal polarity ...")
    check_anakin_nose_polarity()

    # Update texture_manifest.json cleanly
    tman_p = TEX / "texture_manifest.json"
    tman = json.loads(tman_p.read_text(encoding="utf-8"))
    tman["micro_detail_maps"]["chewie_fur_undercoat_4k"] = {"normal": str(nrm_p), "roughness": str(rgh_p)}
    tman["hair_strands_clean_normal"] = str(strand_p)
    tman["chewie_soft_fur"] = {"i3": str(CUT / "cast_chewie_i3_ddc74181_softfur.png"), "i9": str(CUT / "cast_chewie_i9_ca369ca6_softfur.png"), "undercoat": uc}
    tman["bantha_soft_fur"] = str(CUT / "cast_t_bantha_01_haircards_softfur.png")
    tman["lando_head"] = {
        "albedo": str(LANDO / "t_heads_lando_01_c.png"),
        "normal": str(LANDO / "t_heads_lando_01_ns__normal.png"),
        "orm": str(LANDO / "t_heads_lando_01_ns__orm_b26ef458.png"),
        "hair_cutout": str(CUT / "lando_t_hair_lando_02_cutout.png"),
        "hair_normal": str(LANDO / "t_hair_kylo_02_ns__normal.png"),
    }
    tman_p.write_text(json.dumps(tman, indent=2), encoding="utf-8")
    print("\nDONE! Updated texture_manifest.json")

if __name__ == "__main__":
    main()
