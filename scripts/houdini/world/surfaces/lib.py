"""Shared tools for the surface generators: tileable fields, scans read at a
true size, and the maps written in the library's formats.

Every map a generator writes is a periodic square: the right edge meets the
left and the top meets the bottom, so the material can tile it (hexagonally,
with rotation) with no seam. Heights are metres in float32 until they are
written; a surface's `surface.json` says the range a 16-bit height holds.

Runs in the terrain venv (numpy, scipy, PIL, numba), not in hython.
"""
import json
import math
import os
import time

import numpy as np
from PIL import Image

Image.MAX_IMAGE_PIXELS = None



def _be_gentle():
    """The desktop is shared (QUEUE.md in the houdini-space folder): every
    generator runs below normal priority. Its thread limits (4 for numpy and
    numba) must be set before Python starts; tat-surfaces' commands do."""
    if os.name == 'nt':
        try:
            import ctypes
            k = ctypes.windll.kernel32
            k.SetPriorityClass(k.GetCurrentProcess(), 0x4000)    # BELOW_NORMAL_PRIORITY_CLASS
        except Exception:
            pass


_be_gentle()
SCANS = os.environ.get('TAT_SCANS', os.path.expanduser('~/houdini-terrain/scans'))
SHARED = os.environ.get('TAT_SHARED', os.path.expanduser('~/tatooine-master'))
HERE = os.path.dirname(os.path.abspath(__file__))
RECIPES = os.path.join(HERE, '..', 'recipes')


def recipe(planet='tatooine'):
    with open(os.path.join(RECIPES, planet, 'surfaces.json'), encoding='utf-8') as f:
        return json.load(f)


# ------------------------------------------------------------------ fields
def freq(n, size):
    """Wavenumbers (cycles a metre) of an n x n periodic grid size metres wide."""
    k = np.fft.fftfreq(n, d=size / n).astype(np.float32)
    return k[None, :], k[:, None]


def spectral(n, size, lo, hi, slope, seed, aniso=None):
    """Periodic noise with a power-law spectrum between wavelengths lo and hi
    metres (amplitude ~ k^-slope), unit standard deviation. aniso=(angle, ratio)
    stretches it along an angle (radians from +x)."""
    rng = np.random.default_rng(seed)
    kx, ky = freq(n, size)
    if aniso:
        a, r = aniso
        c, s = math.cos(a), math.sin(a)
        kx, ky = c * kx + s * ky, (-s * kx + c * ky) * r
    k = np.sqrt(kx * kx + ky * ky)
    k[0, 0] = 1.0
    band = np.clip((k - 1 / hi) * hi * 4, 0, 1) * np.clip((1 / lo - k) * lo * 4, 0, 1)
    amp = band * k ** (-slope)
    amp[0, 0] = 0
    ph = rng.standard_normal((n, n)).astype(np.float32) + 1j * rng.standard_normal((n, n)).astype(np.float32)
    f = np.fft.ifft2(amp * ph).real.astype(np.float32)
    return f / (f.std() + 1e-12)


def blur(a, sigma_px):
    """Gaussian blur on a periodic grid, by FFT."""
    if sigma_px <= 0:
        return a
    n0, n1 = a.shape
    kx = np.fft.fftfreq(n1)[None, :]
    ky = np.fft.fftfreq(n0)[:, None]
    g = np.exp(-2 * (math.pi * sigma_px) ** 2 * (kx * kx + ky * ky)).astype(np.float32)
    return np.fft.ifft2(np.fft.fft2(a) * g).real.astype(np.float32)


def upsample(a, factor):
    """Band-limited (FFT) upsampling of a periodic grid: smooth, no seams."""
    n0, n1 = a.shape
    m0, m1 = n0 * factor, n1 * factor
    F = np.fft.fftshift(np.fft.fft2(a))
    G = np.zeros((m0, m1), np.complex64)
    G[(m0 - n0) // 2:(m0 - n0) // 2 + n0, (m1 - n1) // 2:(m1 - n1) // 2 + n1] = F
    return (np.fft.ifft2(np.fft.ifftshift(G)).real * factor * factor).astype(np.float32)


def smoothstep(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0, 1)
    return t * t * (3 - 2 * t)


def slope_x(h, cell):
    return (np.roll(h, -1, 1) - np.roll(h, 1, 1)) / (2 * cell)


def slope_y(h, cell):
    return (np.roll(h, -1, 0) - np.roll(h, 1, 0)) / (2 * cell)


# ------------------------------------------------------------------- scans
def scan_size(asset):
    """A scan's width in metres, from the credit the fetcher wrote."""
    with open(os.path.join(SCANS, asset, 'credit.json'), encoding='utf-8') as f:
        return json.load(f)['widthM']


def read_scan(asset, kind, texels_per_m, out_px=None):
    """A scan's map at texels_per_m (Poly Haven scans tile), as an out_px
    square that is itself periodic: the scan is fitted a whole number of
    times across the tile, so its true size changes by a few per cent at
    most and no seam is left. kind: diff (linear albedo), disp (0..1), rough."""
    fn = {'diff': 'diff.jpg', 'disp': 'disp.png', 'rough': 'rough.jpg'}[kind]
    im = Image.open(os.path.join(SCANS, asset, fn))
    px = scan_size(asset) * texels_per_m
    if out_px:
        k = max(1, int(round(out_px / px)))
        px = out_px / k
    px = int(round(px))

    def load(size):
        if kind == 'disp' and im.mode in ('I;16', 'I;16B', 'I'):
            a = np.asarray(im, np.float32) / 65535.0
            return np.asarray(Image.fromarray(a, 'F').resize((size, size), Image.LANCZOS), np.float32)
        a = np.asarray(im.convert('RGB' if kind == 'diff' else 'L').resize((size, size), Image.LANCZOS), np.float32) / 255.0
        return srgb_to_linear(a) if kind == 'diff' else a

    a = load(px)
    if out_px:
        reps = int(math.ceil(out_px / px))
        a = np.tile(a, (reps, reps) + (1,) * (a.ndim - 2))
        if a.shape[0] != out_px:                        # out_px / k not whole: a stretch of under a pixel a copy
            if a.ndim == 2:
                a = np.asarray(Image.fromarray(a, 'F').resize((out_px, out_px), Image.BILINEAR), np.float32)
            else:
                a = np.stack([np.asarray(Image.fromarray(np.ascontiguousarray(a[..., c]), 'F').resize((out_px, out_px), Image.BILINEAR), np.float32) for c in range(a.shape[2])], -1)
    return a


def highpass(a, sigma_px):
    """What a scan holds at sizes under sigma: its texture without its shading."""
    if a.ndim == 3:
        return np.stack([a[..., c] - blur(a[..., c], sigma_px) for c in range(a.shape[2])], -1)
    return a - blur(a, sigma_px)


# ------------------------------------------------------------------ colour
def limit_slope(h, cell, max_deg, sweeps=3):
    """Cut back every face steeper than max_deg by lowering the higher side
    (a rim rounds back, a wall becomes a steep bank). Displacement along a
    normal cannot draw a wall near vertical: it smears it into streaks.
    h = min over q of (h_q + slope * distance): a chamfer transform, two
    raster sweeps each way, repeated so it carries across the wrap."""
    from numba import njit

    @njit(cache=True)
    def sweep(a, s, sd):
        n, m = a.shape
        for i in range(n):                          # forward: from above and the left
            for j in range(m):
                v = a[i, j]
                v = min(v, a[i - 1, j] + s, a[i, j - 1] + s, a[i - 1, j - 1] + sd, a[i - 1, (j + 1) % m] + sd)
                a[i, j] = v
        for i in range(n - 1, -1, -1):              # backward: from below and the right
            for j in range(m - 1, -1, -1):
                v = a[i, j]
                ii = (i + 1) % n
                jj = (j + 1) % m
                v = min(v, a[ii, j] + s, a[i, jj] + s, a[ii, jj] + sd, a[ii, j - 1] + sd)
                a[i, j] = v

    s = math.tan(math.radians(max_deg)) * cell
    a = np.ascontiguousarray(h, np.float32).copy()
    for _ in range(sweeps):
        sweep(a, np.float32(s), np.float32(s * math.sqrt(2)))
    return a


def srgb_to_linear(c):
    return np.where(c <= 0.04045, c / 12.92, ((c + 0.055) / 1.055) ** 2.4).astype(np.float32)


def linear_to_srgb(c):
    c = np.clip(c, 0, 1)
    return np.where(c <= 0.0031308, c * 12.92, 1.055 * np.power(c, 1 / 2.4) - 0.055).astype(np.float32)


def luminance(rgb):
    return rgb @ np.array([0.2126, 0.7152, 0.0722], np.float32)


# ------------------------------------------------------------------ output
def out_dir(name):
    d = os.path.join(SHARED, 'surfaces', name)
    os.makedirs(d, exist_ok=True)
    return d


_PENDING = []          # (new file, its published path): published together by write_meta


def publish(img, path):
    """Saves beside the published file (<name>.new<ext>); write_meta then
    publishes a tile's files together. Other lanes' renders hold texture
    files open, and Windows will not rename over an open file: published one
    by one, a tile could end half new, its height new and its colour old."""
    d, fn = os.path.split(path)
    base, ext = os.path.splitext(fn)
    tmp = os.path.join(d, base + '.new' + ext)
    img.save(tmp)
    _PENDING.append((tmp, path))


def _free(path):
    """No other program holds it open (Windows refuses the rename if one does)."""
    if not os.path.exists(path):
        return True
    probe = path + '.probe'
    try:
        os.replace(path, probe)
    except PermissionError:
        return False
    os.replace(probe, path)
    return True


def commit(keep=2, wait_min=None, log=print):
    """PLAN.md's rule for a whole set: once none of the published files is
    held open (waiting up to TAT_PUBLISH_WAIT_MIN minutes, 60 by default,
    inside this one program), the last `keep` sets go to old/ and every new
    file is renamed over its published one."""
    import shutil
    if not _PENDING:
        return
    wait_min = float(os.environ.get('TAT_PUBLISH_WAIT_MIN', 60)) if wait_min is None else wait_min
    t_end = time.time() + wait_min * 60
    said = False
    while not all(_free(p) for _, p in _PENDING):
        if time.time() > t_end:
            raise RuntimeError(f'still held open after {wait_min} minutes; the new files wait beside: {[t for t, _ in _PENDING]}')
        if not said:
            log(f'  waiting for {[os.path.basename(p) for _, p in _PENDING if not _free(p)]} to be let go by another program')
            said = True
        time.sleep(60)
    for tmp, path in _PENDING:
        d, fn = os.path.split(path)
        base, ext = os.path.splitext(fn)
        if os.path.exists(path):
            od = os.path.join(d, 'old')
            os.makedirs(od, exist_ok=True)
            for k in range(keep - 1, 0, -1):
                a = os.path.join(od, f'{base}.{k}{ext}')
                if os.path.exists(a):
                    os.replace(a, os.path.join(od, f'{base}.{k + 1}{ext}'))
            shutil.copy2(path, os.path.join(od, f'{base}.1{ext}'))
    for tmp, path in _PENDING:
        os.replace(tmp, path)
        rat = path + '.rat'                                     # Karma's cache of the old file: it would go on using it
        if os.path.exists(rat):
            try:
                os.replace(rat, os.path.join(os.path.dirname(path), 'old', os.path.basename(rat) + f'.{int(time.time())}'))
            except OSError:
                pass
    _PENDING.clear()


def write_height(d, h, note):
    """16-bit PNG over [min, max] of h (metres); returns the range in metres."""
    lo, hi = float(h.min()), float(h.max())
    q = np.round((h - lo) / max(hi - lo, 1e-9) * 65535).astype(np.uint16)
    publish(Image.fromarray(q), os.path.join(d, 'height.png'))
    return {'file': 'height.png', 'minM': lo, 'maxM': hi, 'note': note, **seam(h)}


def seam(h):
    """How periodic a tile is: the mean step across its wrapped edges beside
    the mean step between neighbours inside it, millimetres. Equal is seamless."""
    d = lambda a, b: float(np.abs(a - b).mean() * 1000)
    return {'edgeStepMm': round(max(d(h[0], h[-1]), d(h[:, 0], h[:, -1])), 3),
            'innerStepMm': round(max(d(h[0], h[1]), d(h[:, 0], h[:, 1])), 3)}


def write_albedo(d, rgb_linear):
    publish(Image.fromarray((linear_to_srgb(rgb_linear) * 255 + 0.5).astype(np.uint8)), os.path.join(d, 'albedo.png'))
    return {'file': 'albedo.png', 'colourspace': 'sRGB'}


def write_rough(d, r):
    publish(Image.fromarray((np.clip(r, 0, 1) * 255 + 0.5).astype(np.uint8)), os.path.join(d, 'rough.png'))
    return {'file': 'rough.png', 'colourspace': 'raw'}


def write_preview(d, rgb_linear, h, cell, sun_alt=10.0, sun_az=120.0, px=2048):
    """A quick look without a renderer: the albedo lit by a low sun with
    cast shadows over the height, so the depth can be judged at once."""
    step = max(1, h.shape[0] // px)
    hh = h[::step, ::step]
    c = rgb_linear[::step, ::step]
    cs = cell * step
    az = math.radians(sun_az)
    lx, ly, lz = math.cos(math.radians(sun_alt)) * math.sin(az), math.cos(math.radians(sun_alt)) * -math.cos(az), math.sin(math.radians(sun_alt))
    gx, gy = slope_x(hh, cs), slope_y(hh, cs)
    nz = 1 / np.sqrt(1 + gx * gx + gy * gy)
    ndl = np.clip((-gx * lx - gy * ly + lz) * nz, 0, 1)
    sh = horizon_shadow(hh, cs, lx, ly, lz)
    lit = c * (ndl * sh * 3.0 + 0.25)[..., None]
    Image.fromarray((linear_to_srgb(lit / (1 + lit)) * 255 + 0.5).astype(np.uint8)).save(os.path.join(d, 'preview.png'))


def horizon_shadow(h, cell, lx, ly, lz, steps=400):
    """1 where the sun is seen, 0 where the surface's own relief hides it."""
    lh = math.hypot(lx, ly)
    dx, dy = lx / lh, ly / lh
    tan_alt = lz / lh
    lit = np.ones_like(h)
    for s in range(1, steps):
        t = s * 1.5
        sx, sy = int(round(dx * t)), int(round(dy * t))
        rise = np.roll(np.roll(h, -sy, 0), -sx, 1) - h
        lit = np.minimum(lit, np.clip(1 - (rise - t * cell * tan_alt) / (cell * 2), 0, 1))
    return lit


def write_meta(d, meta):
    """surface.json, then the tile's files all published together (commit)."""
    tmp = os.path.join(d, 'surface.new.json')
    with open(tmp, 'w', encoding='utf-8') as f:
        json.dump(meta, f, indent=1)
    _PENDING.append((tmp, os.path.join(d, 'surface.json')))
    commit()
