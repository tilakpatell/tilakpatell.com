"""The CC0 scans scripts/model-skins.mjs lays on models that came without a
skin: each ambientCG set downloaded at 2K and written into
node_modules/.cache/model-skins/ at 2,048 to 128 px as three pictures:
<set>-color-<size> (a detail map: luminance only, its linear mean at 0.78,
contrast at 85 %, so a material's own colour, set as its factor, shows
through), <set>-normal-<size> (OpenGL) and <set>-arm-<size> (red occlusion,
green roughness, blue metalness; 1 where a scan has none, so the material's
factor sets it). meta.json holds each set's means. All CC0 (ambientCG).

Run: python3 scripts/model-skin-sets.py   (needs numpy and Pillow)
"""
import io, urllib.request, zipfile
import json, pathlib, numpy as np
from PIL import Image
ROOT = pathlib.Path(__file__).resolve().parent.parent
O = ROOT / 'node_modules/.cache/model-skins'; S = O / 'scans'; S.mkdir(parents=True, exist_ok=True)
IDS = ['Bark012', 'Wood049', 'PaintedWood005', 'Rock035', 'Rock030', 'PaintedPlaster017', 'PaintedMetal009', 'MetalPlates006', 'Metal034',
       'Fabric026', 'Carpet008', 'Plastic006', 'Leather026', 'Rubber004', 'Clay002', 'Ground054', 'Smear007', 'Marble006', 'Moss002', 'Concrete034']
# How much of a scan's own light and dark a detail map keeps: a paint or a plastic
# is one colour, a scan of one shows its chips and stains, so most is taken out.
CONTRAST = {'Smear007': 0.1, 'Plastic006': 0.3, 'PaintedMetal009': 0.2, 'Metal034': 0.6, 'Leather026': 0.6}
for sid in IDS:
    if not (S / sid).exists():
        req = urllib.request.Request(f'https://ambientcg.com/get?file={sid}_2K-JPG.zip', headers={'User-Agent': 'tilakpatell.com model skins'})
        zipfile.ZipFile(io.BytesIO(urllib.request.urlopen(req).read())).extractall(S / sid)
meta = {}
def load(d, k, size, mode='L'):
    f = list(d.glob(f'*_{k}.jpg'))
    if not f: return None
    return np.asarray(Image.open(f[0]).convert(mode).resize((size, size), Image.LANCZOS)).astype(np.float32) / 255
for d in sorted(p for p in S.iterdir() if p.is_dir()):
    sid = d.name; meta[sid] = {}
    for size in (2048, 1024, 512, 256, 128):
        c = load(d, 'Color', size, 'RGB'); lum = c @ np.array([0.2126, 0.7152, 0.0722])
        lin = np.where(lum <= 0.04045, lum / 12.92, ((lum + 0.055) / 1.055) ** 2.4)
        ratio = lin / lin.mean(); ratio = 1 + (ratio - 1) * CONTRAST.get(sid, 0.85)
        target = 0.78  # linear mean of the detail map
        outlin = np.clip(ratio * target, 0, 1)
        srgb = np.where(outlin <= 0.0031308, outlin * 12.92, 1.055 * outlin ** (1 / 2.4) - 0.055)
        Image.fromarray((srgb * 255 + .5).astype(np.uint8), 'L').convert('RGB').save(O / f'{sid}-color-{size}.png')
        n = load(d, 'NormalGL', size, 'RGB'); Image.fromarray((n * 255 + .5).astype(np.uint8)).save(O / f'{sid}-normal-{size}.png')
        ao = load(d, 'AmbientOcclusion', size); r = load(d, 'Roughness', size); m = load(d, 'Metalness', size)
        ao = np.ones((size, size), np.float32) if ao is None else ao
        r = np.full((size, size), 0.6, np.float32) if r is None else r
        m = np.ones((size, size), np.float32) if m is None else m
        if sid == 'Smear007': r = 0.04 + 0.3 * (1 - load(d, 'Color', size))
        arm = np.stack([ao, r, m], -1)
        Image.fromarray((arm * 255 + .5).astype(np.uint8)).save(O / f'{sid}-arm-{size}.png')
        meta[sid] = {'detailMean': float(np.clip(ratio * target, 0, 1).mean()), 'rough': float(r.mean()), 'metal': float(m.mean()), 'ao': float(ao.mean())}
json.dump(meta, open(O / 'meta.json', 'w'), indent=1)
print(json.dumps(meta)[:1500])
