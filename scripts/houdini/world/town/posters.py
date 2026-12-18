"""The game's Mos Eisley poster atlas 01 (t_moseisleywallposters_01_ca, 1024 px, colour and alpha; _01_n) for the
posters 01 to 06, whose GLBs lost the map: fetched, decoded, sun-faded and dusted like paper months on a Tatooine
wall, and made 2K (Lanczos with a paper grain). dress.py binds it where a kit poster has no image.

    python -I posters.py        writes M/town/scans/tat_posters/{posters01_faded_2k.png, posters01_nor_2k.png}
"""
import os
import subprocess
import sys

import numpy as np
from PIL import Image

MASTER = 'C:/Users/tilak/tatooine-master'
OUT = f'{MASTER}/town/scans/tat_posters'
TEX = 'models/galaxy/bf2017/levels/tatooine/tex'
HERE = os.path.dirname(os.path.abspath(__file__))


def main():
    sys.path.insert(0, f'{MASTER}/models/_bucket/tools')
    import fetch
    os.makedirs(OUT, exist_ok=True)
    ca = fetch.get(f'{TEX}/t_moseisleywallposters_01_ca.1024.ktx2')
    nn = fetch.get(f'{TEX}/t_moseisleywallposters_01_n.256.ktx2')
    for src, dst in ((ca, f'{OUT}/posters01_ca.png'), (nn, f'{OUT}/posters01_n.png')):
        subprocess.check_call(['node', f'{HERE}/ktx2png.mjs', src, dst])
    im = Image.open(f'{OUT}/posters01_ca.png').convert('RGBA').resize((2048, 2048), Image.LANCZOS)
    a = np.asarray(im, np.float32) / 255.0
    rgb, alpha = a[..., :3], a[..., 3]
    lin = np.where(rgb <= 0.04045, rgb / 12.92, ((rgb + 0.055) / 1.055) ** 2.4)
    rng = np.random.default_rng(7)
    # sun-faded: the inks lose half their saturation and drift to the paper's warm grey; dust settles from the top
    lum = lin @ np.array([0.2126, 0.7152, 0.0722], np.float32)
    lin = lin * 0.5 + lum[..., None] * 0.5
    paper = np.array([0.42, 0.36, 0.27], np.float32)
    lin = lin * 0.62 + paper * 0.38
    y = np.linspace(0, 1, 2048, dtype=np.float32)[:, None, None]
    blot = np.asarray(Image.fromarray((rng.random((64, 64)) * 255).astype(np.uint8)).resize((2048, 2048), Image.BICUBIC), np.float32)[..., None] / 255
    dust = np.clip(0.25 * (1 - y) + 0.35 * blot - 0.1, 0, 0.45)
    lin = lin * (1 - dust) + np.array([0.36, 0.28, 0.19], np.float32) * dust
    grain = 1 + (rng.random((2048, 2048, 1)).astype(np.float32) - 0.5) * 0.08     # the paper's own fibre
    lin = np.clip(lin * grain, 0, 0.75)                                            # paper, never white
    srgb = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
    out = np.dstack([srgb, alpha])
    Image.fromarray((out * 255 + 0.5).astype(np.uint8), 'RGBA').save(f'{OUT}/posters01_faded_2k.png')
    Image.open(f'{OUT}/posters01_n.png').convert('RGB').resize((2048, 2048), Image.BICUBIC).save(f'{OUT}/posters01_nor_2k.png')
    print('ok', OUT, 'albedo max', round(float(lin.max()), 3), 'mean', np.round(lin.reshape(-1, 3)[alpha.reshape(-1) > 0.5].mean(0), 3))


if __name__ == '__main__':
    main()
