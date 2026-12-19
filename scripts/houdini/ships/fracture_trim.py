"""The torn-hull trim sheet every ship's broken pieces share, made in Blender.

    blender -b --factory-startup -t 4 --python scripts/houdini/ships/fracture_trim.py -- [size]

Writes scripts/houdini/ships/.work/trim/trim_{color,normal,orm}.png (size, 2048
by default: a strip's 0.6 m tile at 3,400 pixels a metre): base colour (sRGB), a tangent-space normal map (glTF's +Y up) and
occlusion, roughness and metalness in R, G and B. Each strip is drawn as a
height field with its own paint, wear and grime, the normal and occlusion
taken from the height, so the sheet is what a high-poly strip baked onto a
plane would give. The layout is fracture_core.py's TRIM, v down from the top:

    torn      0      .0625   a torn plate's edge: paint, primer, the bare metal's tear striations
    flange    .0625  .125    a frame's flange: primed steel, two rows of rivets, chipped
    web       .125   .1875   a girder's web: stamped ribs and flanged lightening holes
    duct      .1875  .25     a corrugated duct, clamped
    cable     .25    .3125   a cable's sheath, ribbed, a tracer stripe, ties
    burnt     .3125  .375    a torn edge burnt through: soot and heat tint
    quilt     .375   .5      a strip of quilted insulation
    plating   (0, .5)â€“(.5, 1)   inner plating: panels, grooves, bolts, grime
    insulation (.5, .5)â€“(1, 1)  quilted blanket of crinkled foil

Every strip tiles along u (its features are whole numbers to the width, its
noise periodic); the squares need not. Seeded: the same sheet every run.
"""

import math
import os
import sys

import numpy as np

SEED = 1138


def periodic_noise(rng, h, w, lo, hi):
    """Band-limited noise, periodic both ways: wavelengths between lo and hi pixels. Zero mean, unit spread."""
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    f = np.sqrt(fx * fx + fy * fy)
    band = ((f >= 1.0 / hi) & (f <= 1.0 / lo)).astype(np.float32)
    band = band / np.maximum(f, 1e-6) ** 0.5
    spec = (rng.normal(size=band.shape) + 1j * rng.normal(size=band.shape)) * band
    n = np.fft.irfft2(spec, s=(h, w)).astype(np.float32)
    return (n - n.mean()) / (n.std() + 1e-9)


def aniso_noise(rng, h, w, lx, ly):
    """Noise stretched: wavelength about lx across x, ly across y (periodic)."""
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    f = np.sqrt((fx * lx) ** 2 + (fy * ly) ** 2)
    band = np.exp(-((f - 1.0) ** 2) / 0.3)
    spec = (rng.normal(size=band.shape) + 1j * rng.normal(size=band.shape)) * band
    n = np.fft.irfft2(spec, s=(h, w)).astype(np.float32)
    return (n - n.mean()) / (n.std() + 1e-9)


def blur(a, r):
    """A periodic Gaussian blur of radius r pixels (FFT)."""
    h, w = a.shape
    fy = np.fft.fftfreq(h)[:, None]
    fx = np.fft.rfftfreq(w)[None, :]
    g = np.exp(-2 * (math.pi ** 2) * (r ** 2) * (fx * fx + fy * fy))
    return np.fft.irfft2(np.fft.rfft2(a) * g, s=(h, w)).astype(np.float32)


def smooth(e0, e1, x):
    t = np.clip((x - e0) / (e1 - e0), 0.0, 1.0)
    return t * t * (3 - 2 * t)


def mix(a, b, t):
    t = np.asarray(t, dtype=np.float32)
    if np.ndim(a) and np.asarray(a).shape[-1:] == (3,) and t.ndim == 2:
        t = t[..., None]
    return a + (b - a) * t


class Sheet:
    def __init__(self, size):
        self.S = size
        self.h = np.zeros((size, size), np.float32)  # height, in pixels of the sheet
        self.col = np.zeros((size, size, 3), np.float32)
        self.rough = np.zeros((size, size), np.float32)
        self.metal = np.zeros((size, size), np.float32)
        self.rng = np.random.default_rng(SEED)
        k = size / 4096.0
        self.k = k
        # noise fields over the whole sheet, periodic, so every strip tiles along u;
        # kept above sub-Nyquist pixel jitter so mipmaps do not sparkle and VP8L stays compact
        self.n_fine = periodic_noise(self.rng, size, size, 10 * k, 24 * k)
        self.n_mid = periodic_noise(self.rng, size, size, 24 * k, 120 * k)
        self.n_big = periodic_noise(self.rng, size, size, 200 * k, 900 * k)
        self.n_fibre = aniso_noise(self.rng, size, size, 10 * k, 160 * k)

    def rows(self, v0, v1):
        return slice(int(round(v0 * self.S)), int(round(v1 * self.S)))

    def region(self, u0, v0, u1, v1):
        return self.rows(v0, v1), slice(int(round(u0 * self.S)), int(round(u1 * self.S)))

    def grid(self, sl):
        ry, rx = sl
        y = np.arange(ry.start, ry.stop, dtype=np.float32)[:, None] - ry.start
        x = np.arange(rx.start, rx.stop, dtype=np.float32)[None, :] - rx.start
        return x, y, ry.stop - ry.start, rx.stop - rx.start

    def paint(self, sl, h, col, rough, metal):
        self.h[sl] = h
        self.col[sl] = col
        self.rough[sl] = rough
        self.metal[sl] = metal

    # -- the strips
    def torn(self, v0, v1, burnt=False):
        sl = (self.rows(v0, v1), slice(0, self.S))
        x, y, H, W = self.grid(sl)
        t = y / H  # 0 the paint side, 1 the inside
        fib = self.n_fibre[sl]
        fine = self.n_fine[sl]
        mid = self.n_mid[sl]
        big = self.n_big[sl]
        # the layers: paint, primer, the metal torn through, the inside's primer
        paint = t < 0.14 + 0.03 * mid
        primer = (~paint) & (t < 0.19 + 0.02 * mid)
        inner = t > 0.86 + 0.03 * mid
        core = ~(paint | primer | inner)
        # the tear: fibres along the pull, ductile cups, the edge pinched thin
        h = 6 * fib + 0.4 * fine + 10 * smooth(0.2, 0.0, np.abs(t - 0.5) - 0.32) + 4 * mid
        h = np.where(paint, 9 + 1.5 * fine, h)
        h = np.where(inner, 7 + fine, h)
        steel = np.array([0.56, 0.57, 0.585], np.float32)
        col = np.broadcast_to(steel, (H, W, 3)).copy()
        col *= (0.85 + 0.12 * fib)[..., None]
        # heat tint where the metal tore hot: straw to blue
        heat = smooth(0.4, 1.6, big + 0.6 * mid)
        tint = mix(np.array([0.62, 0.48, 0.28], np.float32), np.array([0.25, 0.30, 0.48], np.float32), smooth(0.0, 1.0, mid * 0.5 + 0.5))
        col = mix(col, tint, heat * 0.55)
        col = np.where(paint[..., None], np.array([0.33, 0.345, 0.36], np.float32) * (0.9 + 0.08 * fine[..., None]), col)
        col = np.where(primer[..., None], np.array([0.30, 0.14, 0.07], np.float32), col)
        col = np.where(inner[..., None], np.array([0.16, 0.16, 0.15], np.float32), col)
        soot = smooth(0.2, 1.4, big + 0.5 * fine) * (1.0 if burnt else 0.45)
        col = col * (1 - 0.85 * soot[..., None])
        rough = np.where(core, 0.32 + 0.18 * np.abs(fib) + 0.4 * soot, 0.62 + 0.1 * fine)
        metal = np.where(core, 1.0 - 0.7 * soot, 0.0)
        if burnt:
            col = col * 0.55
        self.paint(sl, h, col, np.clip(rough, 0.05, 1), np.clip(metal, 0, 1))

    def flange(self, v0, v1):
        sl = (self.rows(v0, v1), slice(0, self.S))
        x, y, H, W = self.grid(sl)
        fine, mid, big = self.n_fine[sl], self.n_mid[sl], self.n_big[sl]
        # the flange bent up at both edges, two rows of domed rivets
        h = 14 * smooth(0.0, 0.08, y / H) * smooth(1.0, 0.92, y / H) + 0.25 * fine + 0.8 * mid
        pitch = W / 12.0
        r = 20 * self.k
        for row in (0.3, 0.7):
            cx = (np.floor(x / pitch) + 0.5) * pitch
            d = np.sqrt((x - cx) ** 2 + (y - row * H) ** 2)
            dome = np.clip(1 - (d / r) ** 2, 0, None) ** 0.5
            h = h + 9 * dome + 2 * smooth(r * 1.5, r * 1.1, d) * (d > r)
        edge = smooth(10, 16, h)
        wear = smooth(1.5, 1.9, big * 0.5 + mid * 0.4 + 1.5 * edge) * smooth(-0.4, 0.4, fine * 0.3 + mid)
        primer = np.array([0.40, 0.41, 0.41], np.float32)
        col = primer * (0.88 + 0.1 * big[..., None] + 0.05 * fine[..., None])
        col = mix(col, np.array([0.58, 0.58, 0.59], np.float32), wear)
        grime = smooth(-0.2, 1.3, big) * 0.35
        col = col * (1 - grime[..., None])
        self.paint(sl, h, col, 0.6 - 0.25 * wear + 0.15 * grime, wear)

    def web(self, v0, v1):
        sl = (self.rows(v0, v1), slice(0, self.S))
        x, y, H, W = self.grid(sl)
        fine, mid, big = self.n_fine[sl], self.n_mid[sl], self.n_big[sl]
        h = 0.25 * fine + 0.8 * mid
        # stamped ribs along its length
        for row in (0.12, 0.88):
            h = h + 5 * np.exp(-((y - row * H) / (6 * self.k)) ** 2)
        # flanged lightening holes, four to the tile
        pitch = W / 4.0
        cx = (np.floor(x / pitch) + 0.5) * pitch
        d = np.sqrt((x - cx) ** 2 + (y - 0.5 * H) ** 2)
        R = 0.3 * H
        hole = d < R
        lip = np.exp(-((d - R) / (7 * self.k)) ** 2)
        h = h + 7 * lip - 40 * hole
        col = np.array([0.34, 0.35, 0.35], np.float32) * (0.9 + 0.08 * big[..., None] + 0.04 * fine[..., None])
        col = np.where(hole[..., None], np.array([0.03, 0.03, 0.03], np.float32), col)
        wear = smooth(1.2, 1.7, big * 0.5 + mid * 0.4 + 1.6 * lip)
        col = mix(col, np.array([0.55, 0.55, 0.56], np.float32), wear)
        self.paint(sl, h, col, np.where(hole, 0.9, 0.58 - 0.2 * wear), wear * (~hole))

    def duct(self, v0, v1):
        sl = (self.rows(v0, v1), slice(0, self.S))
        x, y, H, W = self.grid(sl)
        fine, mid, big = self.n_fine[sl], self.n_mid[sl], self.n_big[sl]
        ribs = 32.0
        h = 7 * (0.5 + 0.5 * np.cos(2 * math.pi * x * ribs / W)) + 0.2 * fine + 0.5 * mid
        # a clamp band every quarter tile
        cx = (np.floor(x / (W / 4.0)) + 0.5) * (W / 4.0)
        band = np.abs(x - cx) < 26 * self.k
        h = np.where(band, 13 + 0.5 * fine, h)
        alu = np.array([0.56, 0.57, 0.58], np.float32)
        col = alu * (0.8 + 0.04 * mid[..., None] + 0.02 * fine[..., None] + 0.12 * np.cos(2 * math.pi * x * ribs / W)[..., None])
        col = np.where(band[..., None], np.array([0.25, 0.25, 0.26], np.float32), col)
        dirt = smooth(0.3, 1.5, big) * 0.4
        col = col * (1 - dirt[..., None])
        self.paint(sl, h, col, np.where(band, 0.5, 0.42 + 0.15 * np.abs(mid)) + 0.2 * dirt, np.where(band, 0.6, 1.0))

    def cable(self, v0, v1):
        sl = (self.rows(v0, v1), slice(0, self.S))
        x, y, H, W = self.grid(sl)
        fine, mid = self.n_fine[sl], self.n_mid[sl]
        # a fine braid under the sheath, raised ties every eighth of the tile
        h = 1.5 * np.sin(2 * math.pi * (x / (8 * self.k) + y / (8 * self.k))) * 0.5 + 0.15 * fine
        cx = (np.floor(x / (W / 8.0)) + 0.5) * (W / 8.0)
        tie = np.abs(x - cx) < 9 * self.k
        h = np.where(tie, 6 + 0.3 * fine, h)
        col = np.broadcast_to(np.array([0.045, 0.045, 0.05], np.float32), (H, W, 3)).copy()
        stripe = np.abs(y / H - 0.25) < 0.06
        col = np.where(stripe[..., None], np.array([0.55, 0.42, 0.06], np.float32), col)
        col = np.where(tie[..., None], np.array([0.12, 0.12, 0.12], np.float32), col)
        col = col * (0.9 + 0.1 * mid[..., None])
        self.paint(sl, h, col, np.where(tie, 0.55, 0.72), 0.0)

    def quilt(self, sl, cell):
        x, y, H, W = self.grid(sl)
        fine, mid, big = self.n_fine[sl], self.n_mid[sl], self.n_big[sl]
        fx = (x % cell) / cell - 0.5
        fy = (y % cell) / cell - 0.5
        pillow = np.clip(1 - (np.maximum(np.abs(fx), np.abs(fy)) * 2) ** 4, 0, 1)
        stitch = np.exp(-((np.minimum(np.abs(np.abs(fx) - 0.5), np.abs(np.abs(fy) - 0.5)) * cell) / (3 * self.k)) ** 2)
        crinkle = periodic_noise(self.rng, H, W, 10 * self.k, 32 * self.k)
        h = 40 * pillow - 10 * stitch + 3.0 * crinkle + 2 * mid
        # the blanket's outer cloth, not foil: a dull grey-tan glass-fibre weave, greyer where it has aged
        cloth = np.array([0.42, 0.40, 0.36], np.float32)
        grey = np.array([0.33, 0.335, 0.34], np.float32)
        col = mix(cloth, grey, smooth(0.8, 1.9, big)[..., None]) * (0.70 + 0.2 * pillow[..., None] + 0.06 * crinkle[..., None] + 0.05 * mid[..., None])
        col = col * (1 - 0.55 * stitch[..., None])
        scorch = smooth(1.5, 2.3, big + 0.4 * mid) * 0.75
        col = col * (1 - scorch[..., None])
        soot = smooth(0.6, 1.8, big + 0.6 * mid) * 0.35
        col = col * (1 - soot[..., None])
        self.paint(sl, h, col, np.clip(0.72 + 0.12 * np.abs(crinkle) + 0.2 * scorch, 0.05, 1), 0.02 * np.ones_like(scorch))

    def plating(self, sl):
        x, y, H, W = self.grid(sl)
        fine, mid, big = self.n_fine[sl], self.n_mid[sl], self.n_big[sl]
        panel = 512 * self.k
        gx = np.minimum(x % panel, panel - x % panel)
        gy = np.minimum(y % (panel * 0.75), panel * 0.75 - y % (panel * 0.75))
        groove = np.exp(-(np.minimum(gx, gy) / (4 * self.k)) ** 2)
        bolts = np.zeros_like(groove)
        for bx in (28, panel - 28):
            for by in (28, panel * 0.75 - 28):
                d = np.sqrt((x % panel - bx * self.k / self.k) ** 2 + (y % (panel * 0.75) - by) ** 2)
                bolts = np.maximum(bolts, np.clip(1 - (d / (12 * self.k)) ** 2, 0, None) ** 0.5)
        h = -9 * groove + 6 * bolts + 0.25 * fine + 3 * mid
        col = np.array([0.22, 0.225, 0.23], np.float32) * (0.85 + 0.12 * big[..., None] + 0.04 * fine[..., None])
        streak = aniso_noise(self.rng, sl[0].stop - sl[0].start, sl[1].stop - sl[1].start, 200 * self.k, 6 * self.k)
        grime = smooth(0.0, 1.5, big + 0.5 * streak) * 0.45 + 0.4 * groove
        col = col * (1 - grime[..., None] * 0.7)
        wear = smooth(1.2, 1.7, big * 0.5 + mid * 0.4 + 1.6 * bolts + 1.0 * groove)
        col = mix(col, np.array([0.5, 0.5, 0.51], np.float32), wear)
        self.paint(sl, h, col, 0.55 + 0.2 * grime - 0.2 * wear, wear)

    # -- the maps
    def normal(self, strength=1.0):
        h = blur(self.h, 2.5 * self.k)
        dx = (np.roll(h, -1, axis=1) - np.roll(h, 1, axis=1)) * 0.5
        dy = (np.roll(h, -1, axis=0) - np.roll(h, 1, axis=0)) * 0.5
        s = strength / self.k
        n = np.stack([-dx * s * 0.45, dy * s * 0.45, np.ones_like(h)], axis=-1)
        n /= np.linalg.norm(n, axis=-1, keepdims=True)
        return n * 0.5 + 0.5

    def occlusion(self):
        h = self.h
        ao = np.ones_like(h)
        for r, w in ((4, 0.035), (12, 0.02), (40, 0.012)):
            ao -= w * np.clip(blur(h, r * self.k) - h, 0, None)
        return np.clip(ao, 0.15, 1.0)


def _write_png_stdlib(path, rgb):
    """Fallback 8-bit RGB PNG writer using stdlib zlib/struct when run outside Blender."""
    import struct
    import zlib

    h, w, _ = rgb.shape
    u8 = np.clip(rgb * 255.0 + 0.5, 0, 255).astype(np.uint8)
    raw = np.concatenate([np.zeros((h, 1), dtype=np.uint8), u8.reshape(h, w * 3)], axis=1).tobytes()

    def chunk(tag, data):
        return struct.pack('>I', len(data)) + tag + data + struct.pack('>I', zlib.crc32(tag + data) & 0xffffffff)

    ihdr = struct.pack('>IIBBBBB', w, h, 8, 2, 0, 0, 0)
    with open(path, 'wb') as f:
        f.write(b'\x89PNG\r\n\x1a\n' + chunk(b'IHDR', ihdr) + chunk(b'IDAT', zlib.compress(raw, 6)) + chunk(b'IEND', b''))


def save(path, rgb):
    """rgb: (S, S, 3) in 0..1, row 0 at the top. Saved as an 8-bit PNG through Blender's image (or stdlib outside Blender)."""
    try:
        import bpy
    except ImportError:
        _write_png_stdlib(path, rgb)
        return

    S = rgb.shape[0]
    img = bpy.data.images.new(os.path.basename(path), S, S, alpha=False, float_buffer=False)
    img.colorspace_settings.name = 'Non-Color'
    px = np.concatenate([np.clip(rgb, 0, 1)[::-1], np.ones((S, S, 1), np.float32)], axis=-1)
    img.pixels.foreach_set(px.astype(np.float32).ravel())
    img.filepath_raw = path
    img.file_format = 'PNG'
    img.save()
    bpy.data.images.remove(img)


def main():
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else []
    size = int(argv[0]) if argv else 2048
    here = os.path.dirname(os.path.abspath(__file__))
    out = os.path.join(here, '.work', 'trim')
    os.makedirs(out, exist_ok=True)
    s = Sheet(size)
    s.torn(0.0, 0.0625)
    s.flange(0.0625, 0.125)
    s.web(0.125, 0.1875)
    s.duct(0.1875, 0.25)
    s.cable(0.25, 0.3125)
    s.torn(0.3125, 0.375, burnt=True)
    s.quilt((s.rows(0.375, 0.5), slice(0, size)), cell=size / 16.0)
    s.plating(s.region(0.0, 0.5, 0.5, 1.0))
    s.quilt(s.region(0.5, 0.5, 1.0, 1.0), cell=256 * s.k)
    ao = s.occlusion()
    # occlusion is in the colour a little as well: a texture with no lighting in it
    # still darkens its own deepest cracks, as a scanned albedo does
    col = np.clip(s.col * (0.75 + 0.25 * ao[..., None]), 0, 1)
    save(os.path.join(out, 'trim_color.png'), col)
    save(os.path.join(out, 'trim_normal.png'), s.normal())
    save(os.path.join(out, 'trim_orm.png'), np.stack([ao, np.clip(s.rough, 0.04, 1), np.clip(s.metal, 0, 1)], axis=-1))
    print('trim sheet', size, 'â†’', out)


if __name__ == '__main__':
    main()
