"""The bucket's Tatooine texture sets for the town (textures/tatooine/{adobe,stucco,paintedmetal,baremetal}) as maps
Karma reads, at their full size: colour PNG (sRGB), roughness and metal PNG split from arm (AO, rough, metal),
normal PNG, height as a 16-bit PNG and EXR. Measures each set's mean linear colour, luminance and height median
for house_look.py.

    python -I bucket_textures.py      fetches what is missing, writes M/town/scans/tat_<set>/ and stats.json there
"""
import json
import os
import sys

import numpy as np
from PIL import Image

MASTER = 'C:/Users/tilak/tatooine-master'
RAW = f'{MASTER}/models/_bucket/raw/textures/tatooine'
OUT = f'{MASTER}/town/scans'
SETS = ('adobe', 'stucco', 'paintedmetal', 'baremetal')


def srgb_to_lin(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4)


def main():
    sys.path.insert(0, f'{MASTER}/models/_bucket/tools')
    import fetch
    for s in SETS:
        for m in ('color', 'normal', 'arm', 'height'):
            fetch.get(f'textures/tatooine/{s}/{m}.webp')
    stats = {}
    for s in SETS:
        d = f'{OUT}/tat_{s}'
        os.makedirs(d, exist_ok=True)
        col = Image.open(f'{RAW}/{s}/color.webp').convert('RGB')
        col.save(f'{d}/{s}_diff.png')
        Image.open(f'{RAW}/{s}/normal.webp').convert('RGB').save(f'{d}/{s}_nor.png')
        arm = np.asarray(Image.open(f'{RAW}/{s}/arm.webp').convert('RGB'))
        Image.fromarray(arm[..., 0]).save(f'{d}/{s}_ao.png')
        Image.fromarray(arm[..., 1]).save(f'{d}/{s}_rough.png')
        Image.fromarray(arm[..., 2]).save(f'{d}/{s}_metal.png')
        h = np.asarray(Image.open(f'{RAW}/{s}/height.webp').convert('L'), np.float32) / 255.0
        Image.fromarray((h * 65535).astype(np.uint16)).save(f'{d}/{s}_disp.png')
        try:
            import OpenEXR
            import Imath
            hd = OpenEXR.Header(h.shape[1], h.shape[0])
            hd['channels'] = {'Y': Imath.Channel(Imath.PixelType(Imath.PixelType.HALF))}
            ex = OpenEXR.OutputFile(f'{d}/{s}_disp.exr', hd)
            ex.writePixels({'Y': h.astype(np.float16).tobytes()})
            ex.close()
        except ImportError:
            pass
        c = srgb_to_lin(np.asarray(col.resize((512, 512)), np.float32) / 255.0).reshape(-1, 3).mean(0)
        stats[s] = dict(px=list(col.size), mean=[round(float(x), 4) for x in c],
                        lum=round(float(0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2]), 4),
                        disp_mid=round(float(np.median(h)), 3), disp_span=round(float(np.percentile(h, 98) - np.percentile(h, 2)), 3),
                        rough_mean=round(float(arm[..., 1].mean() / 255), 3), metal_mean=round(float(arm[..., 2].mean() / 255), 3))
        print(s, stats[s], flush=True)
    json.dump(stats, open(f'{OUT}/tat_stats.json', 'w'), indent=1)


if __name__ == '__main__':
    main()
