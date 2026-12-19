"""The rig's light, and its frames developed as one camera would take them.

    python develop.py FRAME.exr [FRAME.exr ...]     (the sun's height from the name, '-sun10-')

The camera is the one the sky lane uses for every frame (`sky/camera.py`, on
the weather branch until it lands): the Daylight white balance at 5,500 K, an
incident meter that puts a level 18 % card at 0.18, and a camera's tone that
keeps every value below 0.75 as it is and rolls the highlights to white about
3.5 stops over grey. So a low sun stays warm, as it does in a photograph, and
a colour chart lands on its published values. The curve is copied here, not
imported, because that branch is not on main yet; when it lands, this imports
it instead.

Pure numpy and Pillow, plus OpenImageIO to read an EXR (Houdini's Python has
it; the terrain venv does not, so run this with hython).
"""
import math
import os
import re
import sys

import numpy as np

LUMA = np.array([0.2126, 0.7152, 0.0722])
SKY_RGB = np.array((0.62, 0.78, 1.0))
WHITE_K = 5500


def light(sun_alt):
    """The rig's sun and sky: their colours (luminance 1), the sky's share, and
    what falls on a level card (luminance, the scale for the exposure)."""
    sun_rgb = np.array((1.0, 0.82, 0.64) if sun_alt < 20 else (1.0, 0.96, 0.91), np.float64)
    sun_rgb /= sun_rgb @ LUMA
    sky_rgb = SKY_RGB / (SKY_RGB @ LUMA)
    sky_ratio = 0.13 if sun_alt > 30 else 0.10      # horizontal sky irradiance over the sun's normal irradiance, clear desert air
    e = math.sin(math.radians(sun_alt)) * sun_rgb + sky_ratio * sky_rgb
    return sun_rgb, sky_rgb, sky_ratio, float(e @ LUMA)


# --- the camera, as sky/camera.py has it ---------------------------------

REC709_TO_XYZ = np.array([
    [0.4124564, 0.3575761, 0.1804375],
    [0.2126729, 0.7151522, 0.0721750],
    [0.0193339, 0.1191920, 0.9503041],
])
BRADFORD = np.array([
    [0.8951, 0.2664, -0.1614],
    [-0.7502, 1.7135, 0.0367],
    [0.0389, -0.0685, 1.0296],
])
D65_XY = (0.31271, 0.32902)
KNEE = 0.75


def daylight_xy(T):
    if T <= 7000:
        x = -4.6070e9 / T**3 + 2.9678e6 / T**2 + 0.09911e3 / T + 0.244063
    else:
        x = -2.0064e9 / T**3 + 1.9018e6 / T**2 + 0.24748e3 / T + 0.237040
    return x, -3.0 * x * x + 2.870 * x - 0.275


def _xyz(xy):
    x, y = xy
    return np.array([x / y, 1.0, (1 - x - y) / y])


def white_balance_matrix(T=WHITE_K):
    src = BRADFORD @ _xyz(daylight_xy(T))
    dst = BRADFORD @ _xyz(D65_XY)
    adapt = np.linalg.inv(BRADFORD) @ np.diag(dst / src) @ BRADFORD
    return np.linalg.inv(REC709_TO_XYZ) @ adapt @ REC709_TO_XYZ


def shoulder(x):
    over = np.maximum(x - KNEE, 0.0)
    return np.where(x <= KNEE, x, KNEE + (1 - KNEE) * (1 - np.exp(-over / (1 - KNEE))))


def photo_view(rgb):
    rgb = np.maximum(np.asarray(rgb, np.float64), 0.0)
    peak = rgb.max(-1, keepdims=True)
    toned = shoulder(peak)
    scaled = rgb * np.where(peak > 1e-9, toned / np.maximum(peak, 1e-9), 0.0)
    t = (np.clip((toned - KNEE) / (1 - KNEE), 0, 1) ** 2) * 0.6
    out = np.clip(scaled * (1 - t) + toned * t, 0, 1)
    return np.where(out <= 0.0031308, 12.92 * out, 1.055 * out ** (1 / 2.4) - 0.055)


VIEW = f'photographic (sky/camera.py), Daylight {WHITE_K} K, incident meter on a level 18 % card'


def develop(rgb, e_flat):
    """Linear Rec.709 from the render (lights in the rig's units) to sRGB 0..1."""
    wb = np.einsum('ij,hwj->hwi', white_balance_matrix(), rgb[..., :3].astype(np.float64))
    return photo_view(wb * (math.pi / e_flat))


def develop_exr(exr, jpg, e_flat):
    import OpenImageIO as oiio
    from PIL import Image
    px = oiio.ImageBuf(exr).get_pixels(oiio.FLOAT)[..., :3]
    out = develop(px, e_flat)
    Image.fromarray((out * 255 + 0.5).astype(np.uint8)).save(jpg, quality=95)
    return VIEW


def main():
    for exr in sys.argv[1:]:
        m = re.search(r'-sun(\d+)-', os.path.basename(exr))
        if not m:
            print('no sun height in the name:', exr)
            continue
        e = light(float(m.group(1)))[3]
        develop_exr(exr, exr[:-4] + '.jpg', e)
        print('developed', exr[:-4] + '.jpg')


if __name__ == '__main__':
    main()
