import json
import os
from pathlib import Path
import numpy as np
from PIL import Image

OUT_JSON = Path(r"C:\Users\tilak\tatooine-master\work\agy-character-pbr-aaa-v001\face_hand_fur_audit.json")

NORMAL_CHECKS = {
    "anakin_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_anakin_01_ns__normal.png",
    "anakin_haircap_nrm": r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_anakin_01_haircap_ns__normal.png",
    "anakin_hairplanes_nrm": r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_anakin_01_hairplanes_ns__normal.png",
    "luke_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_luke_01_ns__normal.png",
    "obiwan_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_obiwan_01_ns__normal.png",
    "han_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\han_i6_21e906e0_nrm.png",
    "han_hand_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\han_i4_ca107f99_nrm.png",
    "rodian_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\t_heads_rodian_naos__normal_1b33a5_nrm.png",
    "chewie_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i1_44b968a2_nrm.png",
    "chewie_body_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i7_9516bd24_nrm.png",
    "chewie_hair_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i4_9fd661b9_nrm.png",
    "chewie_squig_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i10_d866521f_nrm.png",
    "twilek_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\t_headss_twilek_face_naos__normal_ec0a8a_nrm.png",
    "bossk_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\bossk_i8_977ea561_nrm.png",
    "town_a_head_nrm": r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\Image_1.png",
    "town_a_hair_nrm": r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\Image_6.png",
    "town_a_hands_nrm": r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\Image_21.png",
    "landoskiff_helm_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\landoskiff_i1_1520641e_nrm.png",
    "bantha_hair_nrm": r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\t_bantha_01_haircards_n__normal_a41fd0_nrm.png",
}

def box_blur(a):
    return (a[:-2, 1:-1] + a[2:, 1:-1] + a[1:-1, :-2] + a[1:-1, 2:] + a[1:-1, 1:-1]) * 0.2

def check_normal_polarity(path: str):
    if not os.path.exists(path):
        return {"exists": False, "path": path}
    im = Image.open(path).convert("RGB")
    arr = np.array(im, dtype=np.float32) / 255.0
    nx = arr[..., 0] * 2.0 - 1.0
    ny = arr[..., 1] * 2.0 - 1.0
    nz = arr[..., 2] * 2.0 - 1.0
    # Wait: verify curl sign carefully!
    # OpenGL tangent-space normalmap (top row = v=1, bottom row = v=0, row idx j increases downward):
    #   nx = -dh/dx,  ny = +dh/dv = -dh/dj
    #   dnx/dj = -d^2h/(dx dj),  dny/dx = -d^2h/(dj dx)  => EQUAL! (+corr)
    # DirectX tangent-space normalmap (G flipped):
    #   ny_dx = -ny_gl = +dh/dj
    #   dny_dx/dx = +d^2h/(dj dx) = -dnx/dj              => OPPOSITE! (-corr)
    nx_s = box_blur(box_blur(nx))
    ny_s = box_blur(box_blur(ny))
    dnx_dj = (nx_s[2:, 1:-1] - nx_s[:-2, 1:-1]) * 0.5
    dny_dx = (ny_s[1:-1, 2:] - ny_s[1:-1, :-2]) * 0.5
    num = float((dnx_dj * dny_dx).sum())
    den = float(np.sqrt((dnx_dj ** 2).sum() * (dny_dx ** 2).sum()) + 1e-12)
    corr = num / den
    # Also check vertical nose slope (middle vs lower nose — nostrils face downward: v=- -> ny<0 in OpenGL, ny>0 in DX)
    # And check Frostbite roughness/glossiness baked in Z channel (mean nz)
    return {
        "exists": True,
        "path": path,
        "size": list(im.size),
        "r_range": [round(float(arr[..., 0].min()), 3), round(float(arr[..., 0].max()), 3)],
        "g_range": [round(float(arr[..., 1].min()), 3), round(float(arr[..., 1].max()), 3)],
        "b_range": [round(float(arr[..., 2].min()), 3), round(float(arr[..., 2].max()), 3)],
        "mean_xyz": [round(float(nx.mean()), 3), round(float(ny.mean()), 3), round(float(nz.mean()), 3)],
        "b_mean_u8": round(float(arr[..., 2].mean() * 255.0), 1),
        "curl_corr": round(corr, 4),
        "polarity": "OpenGL(+Y)" if corr > 0.03 else ("DirectX(-Y)_FLIPPED" if corr < -0.03 else "AMBIGUOUS"),
    }

def check_cutout_alpha(path: str):
    if not os.path.exists(path):
        return {"exists": False, "path": path}
    arr = np.array(Image.open(path).convert("RGBA"))
    a = arr[..., 3]
    tot = float(a.size)
    return {
        "exists": True,
        "path": path,
        "shape": list(arr.shape),
        "pct_a_0": round(float((a == 0).sum() / tot * 100), 2),
        "pct_a_1_63": round(float(((a >= 1) & (a <= 63)).sum() / tot * 100), 2),
        "pct_a_64_127": round(float(((a >= 64) & (a <= 127)).sum() / tot * 100), 2),
        "pct_a_128_220": round(float(((a >= 128) & (a <= 220)).sum() / tot * 100), 2),
        "pct_a_221_255": round(float((a >= 221).sum() / tot * 100), 2),
        "fg_rgb_mean": [round(float(x), 1) for x in arr[a > 128, :3].mean(0)] if (a > 128).any() else None,
        "bg_rgb_mean": [round(float(x), 1) for x in arr[a < 16, :3].mean(0)] if (a < 16).any() else None,
    }

def check_image_info(path: str):
    if not os.path.exists(path):
        return {"exists": False, "path": path}
    im = Image.open(path)
    arr = np.array(im.convert("RGB"))
    return {"exists": True, "path": path, "mode": im.mode, "size": list(im.size), "mean_rgb": [round(float(x), 1) for x in arr.mean((0, 1))]}

audit = {
    "normals": {},
    "chewie_cutouts": {},
    "chewie_undercoat": {},
    "anakin_textures": {},
    "townsfolk_textures": {},
    "lando_r2_status": {},
}

print("=== NORMAL MAP POLARITY AUDIT (CURL TEST) ===")
for k, p in NORMAL_CHECKS.items():
    res = check_normal_polarity(p)
    audit["normals"][k] = res
    if res["exists"]:
        print(f"  {k:22s} {str(res['size']):14s} b_u8={res['b_mean_u8']:5.1f} curl={res['curl_corr']:+.4f} -> {res['polarity']}")
    else:
        print(f"  {k:22s} MISSING")

print("\n=== CHEWIE FUR ALPHA & UNDERCOAT ===")
for p in [
    r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i3_ddc74181_cut.png",
    r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i9_ca369ca6_cut.png",
    r"C:\Users\tilak\tatooine-master\work\agy-character-pbr-aaa-v001\textures\cutouts\cast_chewie_i3_ddc74181_cut.png",
    r"C:\Users\tilak\tatooine-master\work\agy-character-pbr-aaa-v001\textures\cutouts\cast_chewie_i9_ca369ca6_cut.png",
    r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\t_bantha_01_haircards_c_32a1ac_cut.png",
]:
    res = check_cutout_alpha(p)
    audit["chewie_cutouts"][os.path.basename(p)] = res
    print(f"  {os.path.basename(p):40s} a0={res.get('pct_a_0')}% a1-63={res.get('pct_a_1_63')}% a64-127={res.get('pct_a_64_127')}% a128-220={res.get('pct_a_128_220')}% a221+={res.get('pct_a_221_255')}% bg={res.get('bg_rgb_mean')}")

for p in [
    r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i0_215fa852_bc.png",
    r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i6_1f9b22d1_bc.png",
    r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\cast_creatures_usds\textures\chewie_i12_ddfb099d_bc.png",
]:
    audit["chewie_undercoat"][os.path.basename(p)] = check_image_info(p)

# Also inspect Chewie/Anakin/Townsfolk head albedo + ORM
for p in [
    r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\mat_head_10_albedo.png",
    r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_anakin_01_haircap_ns__orm_2261d679.png",
    r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\t_heads_anakin_01_hairplanes_ns__orm_3d02f766.png",
]:
    audit["anakin_textures"][os.path.basename(p)] = check_image_info(p)

for p in [
    r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\mat_head_8_albedo.png",
    r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\mat_head_6_albedo.png",
    r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\mat_head_7_albedo.png",
    r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures\Image_1.png",
]:
    audit["townsfolk_textures"][os.path.basename(p)] = check_image_info(p)

# Also check if there is a separate town_b/town_c Image_1.png or shared texture name collision!
print("\n=== CHECK TOWNSFOLK NORMAL FILENAME COLLISION & MAT_HEAD_10 ===")
for d in [r"C:\Users\tilak\tatooine-master\work\agy-nedo-cloth-v001\cloth_usds\textures"]:
    for fn in sorted(os.listdir(d)):
        if fn.startswith("Image_"):
            print("  nedo_tex:", fn, os.path.getsize(os.path.join(d, fn)))

# Check R2 / raw_cast listing for lando head
raw_dir = Path(r"C:\Users\tilak\tatooine-master\work\agy-bucket-restore-v001\raw_cast")
lando_files = [str(p) for p in raw_dir.rglob("*lando*")]
audit["lando_r2_status"] = {
    "local_raw_cast_matches": lando_files,
    "note": "Checking R2 / bucket scripts next",
}

OUT_JSON.write_text(json.dumps(audit, indent=2), encoding="utf-8")
print(f"\nWROTE {OUT_JSON}")
