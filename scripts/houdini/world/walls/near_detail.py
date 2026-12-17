"""The close-up layer for the near rock, from Poly Haven's cliff_side at 16K
(1.83 m a tile, CC0): a height of 5 mm at most and a fine brightness ratio,
both high-passed so that they add only what the scans cannot hold (under ~8 cm).
Halved to 8K: 0.22 mm a texel, still finer than a pixel at 3 m in a 4K frame
(about 0.9 mm), and a quarter of the card's memory.

    python -I detail.py   -> walls/kit/detail/v001/{height.png, ratio.png, detail.json}
"""
import json
import os

import numpy as np
import OpenEXR
import Imath
from PIL import Image
from scipy import ndimage

Image.MAX_IMAGE_PIXELS = None
MASTER = 'C:/Users/tilak/tatooine-master'
SRC = os.path.join(MASTER, 'walls', 'scans', 'cliff_side')
TILE_M = 1.83
AMP_M = 0.005


def read_exr(p):
    f = OpenEXR.InputFile(p)
    h = f.header(); dw = h['dataWindow']
    W, H = dw.max.x - dw.min.x + 1, dw.max.y - dw.min.y + 1
    c = 'Y' if 'Y' in h['channels'] else sorted(h['channels'])[0]
    return np.frombuffer(f.channel(c, Imath.PixelType(Imath.PixelType.FLOAT)), np.float32).reshape(H, W)


def wrap_blur(x, s):
    return ndimage.gaussian_filter(x, s, mode='wrap')


def main():
    out = os.path.join(MASTER, 'walls', 'kit', 'detail', 'v001'); os.makedirs(out, exist_ok=True)
    h = read_exr(os.path.join(SRC, 'cliff_side_disp_16k.exr')).astype(np.float32)
    h = h.reshape(h.shape[0] // 2, 2, h.shape[1] // 2, 2).mean((1, 3))
    S = h.shape[0]
    px = TILE_M / S
    hp = h - wrap_blur(h, 0.04 / px)                 # keep what is under ~8 cm
    lo, hi = np.percentile(hp, [0.5, 99.5])
    hn = np.clip((hp - lo) / (hi - lo), 0, 1)      # 0..1 over 5 mm
    Image.fromarray((hn * 65535 + 0.5).astype(np.uint16)).save(os.path.join(out, 'height.png'))
    del h, hp, hn
    d = np.asarray(Image.open(os.path.join(SRC, 'cliff_side_diff_16k.jpg')).convert('L').reduce(2), np.float32) / 255
    L = np.log(np.where(d <= 0.04045, d / 12.92, ((d + 0.055) / 1.055) ** 2.4) + 1e-3)
    del d
    r = np.exp(0.7 * (L - wrap_blur(L, 0.02 / px)))  # fine brightness, under ~4 cm, at 70%
    r = np.clip(r, 0.5, 1.5)
    Image.fromarray(((r - 0.5) * 255 + 0.5).astype(np.uint8)).save(os.path.join(out, 'ratio.png'))
    info = dict(source='https://polyhaven.com/a/cliff_side', licence='CC0 1.0', author='Poly Haven (see scans/cliff_side/credit.json)',
                tileM=TILE_M, px=S, texelMm=round(px * 1000, 3),
                height=dict(file='height.png', encoding='16-bit, 0..1 is -2.5..+2.5 mm about the mean', ampM=AMP_M, highpassM=0.08),
                ratio=dict(file='ratio.png', encoding='8-bit, value + 0.5 multiplies the albedo', highpassM=0.04, strength=0.7),
                ratioSpread=float(r[::8, ::8].std()))
    json.dump(info, open(os.path.join(out, 'detail.json'), 'w'), indent=1)
    print(json.dumps(info))


if __name__ == '__main__':
    main()
