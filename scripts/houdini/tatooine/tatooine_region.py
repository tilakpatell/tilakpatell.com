"""Tatooine's landing region, 24 576 m square, baked in Houdini.

    hython tatooine_region.py --n 4097 --out DIR [--iters 40]

The region is the land lane's field (src/tatooine/land/ground.js: REGION
24576 m, centred on the origin, corner-aligned samples), x east and z north.
Its provinces, the way the Jundland Wastes meet the Dune Sea:

  * the Jundland Wastes (north-east): a sandstone plateau in hard and soft
    beds, its escarpment broken into mesas and buttes, cut by a dendritic
    canyon system whose canyons step down ledge by ledge;
  * the reg (the middle): a gravel bajada falling south-west to the pan,
    with dry washes and alluvial fans at the canyon mouths;
  * the chott (south-east): a salt pan, flat to centimetres, with a damp
    margin; the homestead's pit on its northern shore;
  * mudstone badlands (north-west);
  * the dune sea's floor (west and south-west), the surface the land lane's
    own dune solver builds its dunes on;
  * Mos Eisley's pad, flattened, below the escarpment's western end.

Numpy lays out the structure (provinces, strata, the canyon network);
Houdini's Heightfield Erode does the hydraulic and thermal erosion, with
each cell's erodability set by the bed it sits in, so hard beds stand as
cliffs and ledges over soft slopes and talus.
"""
import argparse
import json
import math
import os
import sys
import time

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from terrain_lib import (blur, d8_area, dilate_cone, fbm, fill_pits, hillshade, resize, slope_deg,
                         smoothstep, to8, write_exr, write_png)

SIZE = 24576.0
SEED = 1977
WORK = 1025          # the grid the drainage network and canyons are laid out on (24 m)
WIND_TO = 20.0       # the prevailing wind blows toward this bearing from east, degrees (WSW wind, to ENE)

CHOTT = dict(cx=5200.0, cz=-6400.0, rx=4300.0, rz=2600.0, rot=25.0)
PAD = dict(cx=-1600.0, cz=2600.0, r=650.0, blend=350.0)        # Mos Eisley
PIT = dict(cx=3000.0, cz=-3600.0, r=14.0, depth=7.5)            # the homestead


def grid(n):
    cell = SIZE / (n - 1)
    ax = (np.arange(n) * cell - SIZE / 2).astype(np.float32)
    X, Z = np.meshgrid(ax, ax)          # X[j, i] = ax[i] (east), Z[j, i] = ax[j] (north); row 0 south
    return X, Z, cell


def log(*a):
    print(f"[{time.strftime('%H:%M:%S')}]", *a, flush=True)


# ------------------------------------------------------------- the strata
CAPS = ((230.0, 26.0), (340.0, 24.0))     # the two cap rocks: bottom, thickness (bed frame, metres)


def make_beds(seed, top=520.0):
    """Sandstone beds from the floor up: (bottom, top, hardness). Hard beds
    (cliff formers) alternate with soft ones; two thick cap rocks hold up
    the plateau's two tiers."""
    rng = np.random.default_rng(seed)
    beds, z, hard = [], -60.0, False
    for c0, ct in CAPS + ((top, 0.0),):
        while z < c0 - 4:
            t = min(float(rng.uniform(5, 14) if hard else rng.uniform(10, 30)), c0 - z)
            beds.append((z, z + t, float(rng.uniform(0.72, 0.95) if hard else rng.uniform(0.08, 0.3))))
            z += t
            hard = not hard
        if z < c0:
            beds.append((z, c0, float(rng.uniform(0.08, 0.3))))
            z = c0
        if ct:
            beds.append((c0, c0 + ct, float(rng.uniform(0.9, 0.97))))
            z, hard = c0 + ct, False
    return beds


def strata_curve(beds, de=0.25):
    """S(e): maps a smooth surface's elevation to a stepped one. A hard bed
    is a cliff (S climbs fast through it) with a bench on top of it (S is
    nearly flat just above it); a soft bed is a steady slope. Returns
    (e table, S table, hardness table)."""
    lo, hi = beds[0][0], beds[-1][1]
    e = np.arange(lo, hi + de, de, dtype=np.float64)
    g = np.ones_like(e)
    hard = np.zeros_like(e)
    for b0, b1, k in beds:
        inside = (e >= b0) & (e < b1)
        hard[inside] = k
        if k > 0.5:
            g[inside] = 3.2
            bench = (e >= b1) & (e < b1 + min(12.0, 0.6 * (b1 - b0)))
            g[bench] = 0.1
    S = np.cumsum(g) * de
    S = lo + (S - S[0]) * ((hi - lo) / (S[-1] - S[0]))
    return e, S, hard


def rank01(a):
    """Each value's rank in a, 0..1: thresholds by area share, not by value."""
    flat = a.ravel()
    r = np.empty(flat.size, np.float32)
    r[np.argsort(flat, kind='stable')] = np.linspace(0, 1, flat.size, dtype=np.float32)
    return r.reshape(a.shape)


def outliers(sw, blobs, near, far, dens_near, dens_far):
    """Mesas and buttes left in front of an escarpment: more and bigger
    near it, fewer and smaller far out."""
    f = dens_far + (dens_near - dens_far) * smoothstep(far, near, sw)
    u = rank01(blobs)
    return smoothstep(1 - f - 0.006, 1 - f + 0.006, u) * smoothstep(far - 700, far + 600, sw)


# ------------------------------------------------------------ composition
def compose(n, seed):
    X, Z, cell = grid(n)
    t0 = time.time()
    beds = make_beds(seed)
    cap1 = CAPS[0][0] + CAPS[0][1]
    cap2 = CAPS[1][0] + CAPS[1][1]

    # the reg: a bajada falling south-west toward the pan and the sand sea
    B = 60 + 0.0035 * (X + Z) + 12 * fbm(X, Z, 3500, 4, seed + 1) + 4 * fbm(X, Z, 900, 3, seed + 2)

    # the chott's basin
    c, s = math.cos(math.radians(CHOTT['rot'])), math.sin(math.radians(CHOTT['rot']))
    dx, dz = X - CHOTT['cx'], Z - CHOTT['cz']
    q = np.hypot((dx * c + dz * s) / CHOTT['rx'], (-dx * s + dz * c) / CHOTT['rz']) + 0.12 * fbm(X, Z, 2500, 4, seed + 3)
    basin = 1 - smoothstep(1.2, 2.6, q)
    B = B * (1 - basin) + (18 * smoothstep(0.95, 2.0, q) + 1.5 * fbm(X, Z, 700, 3, seed + 4) * smoothstep(1.0, 1.3, q)) * basin

    # the dune sea's floor, west and south-west
    d = (-X * 0.85 - Z * 0.5) - 3500 + 1500 * fbm(X, Z, 6000, 3, seed + 5)
    erg = smoothstep(0, 3000, d)
    B = B * (1 - erg) + (30 + 10 * fbm(X, Z, 5000, 3, seed + 6)) * erg

    # mudstone badlands, north-west: an irregular patch of sharp, close hills
    bq = np.hypot(X + 5200, Z - 6400) / 3800 + 0.45 * fbm(X, Z, 1800, 3, seed + 7) + 0.15 * fbm(X, Z, 600, 3, seed + 20)
    bad = (1 - smoothstep(0.6, 0.95, bq)) * (1 - erg)
    hills = 0.45 * fbm(X, Z, 520, 4, seed + 8, kind="ridged") + 0.35 * fbm(X, Z, 170, 4, seed + 9, kind="ridged") + 0.2 * fbm(X, Z, 60, 3, seed + 26, kind="ridged")
    B = B + bad * (20 + 95 * hills)

    # the Jundland plateau in two tiers, each with its outliers. The beds dip
    # gently south-west, so the plateau drains to its escarpment.
    sraw = X * 0.72 + Z * 0.69 - 4600
    tilt = -0.0012 * sraw + 5 * fbm(X, Z, 9000, 2, seed + 17)
    keep = (1 - erg) * smoothstep(1.15, 1.6, q) * (1 - bad)
    sw = sraw + 1900 * fbm(X, Z, 5200, 3, seed + 10) + 700 * fbm(X, Z, 1600, 3, seed + 11) + 220 * fbm(X, Z, 500, 3, seed + 12)
    blobs = fbm(X, Z, 1100, 3, seed + 13) + 0.25 * fbm(X, Z, 350, 3, seed + 14)
    J = smoothstep(-150, 250, sw)
    R = np.maximum(J, outliers(sw, blobs, -200, -4200, 0.32, 0.02) * keep)
    s2 = sraw - 8200 + 1400 * fbm(X, Z, 4200, 3, seed + 21) + 500 * fbm(X, Z, 1300, 3, seed + 22) + 150 * fbm(X, Z, 400, 3, seed + 23)
    blobs2 = fbm(X, Z, 700, 3, seed + 24) + 0.25 * fbm(X, Z, 230, 3, seed + 25)
    R2 = np.maximum(smoothstep(-120, 200, s2), outliers(s2, blobs2, -150, -2600, 0.28, 0.02)) * smoothstep(0.6, 0.9, R)
    T = cap1 + 4 - tilt + 1.5 * fbm(X, Z, 2000, 3, seed + 15) + (cap2 - cap1) * R2
    e = B + (T - B) * R
    log(f"provinces at {n}² in {time.time() - t0:.1f}s")

    # the canyon network, laid out on the 24 m grid
    t0 = time.time()
    W = min(n, WORK)
    Xw, Zw, cw = grid(W)
    eW, RW, BW = resize(e, W), resize(R, W), resize(B, W)
    route = fill_pits(eW + 3 * fbm(Xw, Zw, 800, 3, seed + 16) + (1 - RW) * (5 * fbm(Xw, Zw, 1500, 3, seed + 27) + 1.5 * fbm(Xw, Zw, 300, 3, seed + 28)))
    area, _ = d8_area(route)
    cstr = np.clip(np.log(np.maximum(area, 1) / 1500) / math.log(80000 / 1500), 0, 1) * (RW > 0.5)
    relief = np.maximum(eW - (BW + 3), 0)
    depth = relief * cstr ** 0.45
    floor = depth.copy()
    for k, thr_c in ((4, 0.6), (2, 0.3)):
        m = np.where(cstr > thr_c, depth, 0)
        for _ in range(k):
            m = np.maximum.reduce([m, np.roll(m, 1, 0), np.roll(m, -1, 0), np.roll(m, 1, 1), np.roll(m, -1, 1)])
        floor = np.maximum(floor, m * 0.97)
    D = np.minimum(dilate_cone(floor, math.tan(math.radians(42)) * cw), relief) * (RW > 0.05)
    eW = eW - D
    # the washes across the reg: shallow, braided, from the canyon mouths to the pan
    wc = np.clip(np.log(np.maximum(area, 1) / 600) / math.log(300000 / 600), 0, 1) * (RW < 0.2)
    wash = blur(wc * (1.2 + 3.5 * wc), 1.3) * (1 - smoothstep(0.1, 0.5, resize(erg, W)))
    # the fans: gentle cones built where the canyons leave the rock
    F = 513
    allc = np.clip(np.log(np.maximum(area, 1) / 1500) / math.log(80000 / 1500), 0, 1)
    eF, cF, RF = resize(eW, F), resize(allc, F), resize(RW, F)
    mouth = (cF > 0.15) & (RF > 0.04) & (RF < 0.45)
    src = np.where(mouth, resize(BW, F) + 2 + 8 * cF, -1e9).astype(np.float32)   # the fan heads sit just above the plain
    fan = dilate_cone(src, math.tan(math.radians(2.8)) * SIZE / (F - 1))
    fanD = np.maximum(fan - eF, 0) * (RF < 0.3)
    log(f"canyons, washes and fans at {W}² in {time.time() - t0:.1f}s; {int(mouth.sum())} canyon mouths")

    e = e - resize(D, n) - resize(wash, n)
    fan_n = resize(fanD, n) * smoothstep(1.0, 1.2, q) * (1 - erg)
    e = e + fan_n
    chan = resize(cstr, n)

    # the strata: hard and soft beds through all the rock; the walls wander first
    wall = smoothstep(6, 30, e - B) * smoothstep(6, 24, T - e)          # canyon and escarpment walls, not the caps
    e = e + wall * (22 * fbm(X, Z, 320, 4, seed + 29) + 8 * fbm(X, Z, 90, 3, seed + 30))
    te, tS, th = strata_curve(beds)
    rock = smoothstep(6, 30, e - B - fan_n) * (1 - bad)
    stepped = np.interp(e + tilt, te, tS).astype(np.float32) - tilt
    e = e + (stepped - e) * rock
    hardness = np.maximum.reduce([np.interp(e + tilt - k, te, th) for k in (0, 2, 4, 6)]).astype(np.float32)   # the bed the surface stands on

    # fine relief before erosion: rough rock, near-flat gravel
    e = e + rock * 2.0 * fbm(X, Z, 140, 4, seed + 18) + (1 - rock) * 0.6 * fbm(X, Z, 90, 3, seed + 19)

    joint = np.clip(0.8 + 0.4 * fbm(X, Z, 160, 3, seed + 31), 0.5, 1.2)       # hardness varies along a bed: joints, cemented patches
    erod = 0.25 * (1 - rock) + rock * (0.012 + 0.6 * (1 - np.clip(hardness * joint, 0, 1)) ** 2)
    erod = erod * (1 - 0.8 * erg) * (1 - 0.95 * (1 - smoothstep(0.9, 1.05, q)))
    erod = erod * (1 - bad) + 0.9 * bad
    return dict(X=X, Z=Z, cell=cell, e=e.astype(np.float32), B=B, R=R, rock=rock, hard=hardness, erod=erod.astype(np.float32),
                q=q, erg=erg, bad=bad, chan=chan, beds=beds, tilt=tilt, sraw=sraw, fan=fan_n)


# ---------------------------------------------------------------- Houdini
def houdini_erode(h, layers, cell, iters, parms):
    """Heightfield Erode on h. layers: name -> array, added as mask layers
    (erosion's controls read them through their mask modes). Returns every
    output layer, rows south first."""
    import hou
    n = h.shape[0]
    geo = hou.node('/obj').createNode('geo')
    hf = geo.createNode('heightfield')
    hf.parm('sizex').set(n * cell)
    hf.parm('sizey').set(n * cell)
    hf.parm('gridspacing').set(cell)
    # Houdini's voxel (i, j) is (z, x): i runs north, j east; the buffer has i fastest
    data = {'height': h}
    data.update(layers)
    hou.session.tatooine = {k: np.ascontiguousarray(v.T, np.float32).tobytes() for k, v in data.items()}
    py = geo.createNode('python')
    py.setInput(0, hf)
    py.parm('python').set(
        "import hou\n"
        "g = hou.pwd().geometry()\n"
        "src = [p for p in g.prims() if p.attribValue('name') == 'mask'][0]\n"
        "for name, buf in hou.session.tatooine.items():\n"
        "    have = [p for p in g.prims() if p.attribValue('name') == name]\n"
        "    if have:\n"
        "        have[0].setAllVoxelsFromString(buf)\n"
        "        continue\n"
        "    v = g.createVolume(*src.resolution(), bounding_box=src.boundingBox())\n"
        "    m = hou.Matrix4(src.transform())\n"
        "    pos = src.vertex(0).point().position()\n"
        "    for k in range(3):\n"
        "        m.setAt(3, k, pos[k])\n"
        "    v.setTransform(m)\n"
        "    v.setAttribValue('name', name)\n"
        "    v.setAllVoxelsFromString(buf)\n")
    er = geo.createNode('heightfield_erode::3.0')
    er.setInput(0, py)
    er.parm('iterations').set(iters)
    er.parm('seed').set(SEED)
    for k, v in parms.items():
        er.parm(k).set(v)
    t0 = time.time()
    g = er.geometry()
    log(f"Houdini erode: {iters} iterations at {n}² in {time.time() - t0:.1f}s")
    out = {}
    for p in g.prims():
        out[p.attribValue('name')] = np.frombuffer(p.allVoxelsAsString(), np.float32).reshape(n, n).T.copy()
    return out, hou.applicationVersionString()


# Erosion. Heightfield Erode 3.0 in Houdini 22 ignores its mask layers here
# (a mask of 0 and of 1 give the same result), so each province gets its
# own pass with global settings, and the passes are blended:
#   rock and reg: little carried away, so caps and mesas stand, talus at their feet;
#   badlands: strong removal and little deposition, for knife ridges and V gullies.
# On rock, lowering is scaled by the bed's erodability (hard caps barely
# lower, soft beds gully); what erosion adds (talus, fans) is kept whole.
SHARED = dict(cutangle=65, reposeangle=34, bankangle=70, weathering=0.05)
PASSES = {'rock': dict(SHARED, removal=0.05, deposition=0.5),
          'badlands': dict(SHARED, removal=0.3, deposition=0.05)}


def erode_all(e, bad, rock, erod, cell, iters):
    blank = {'mask': np.ones_like(e)}
    Lr, version = houdini_erode(e, blank, cell, iters, PASSES['rock'])
    if (bad > 0.01).any():
        Lb, _ = houdini_erode(e, blank, cell, iters, PASSES['badlands'])
    else:
        Lb = Lr
    w = bad.astype(np.float32)
    L = {k: Lr[k] * (1 - w) + Lb[k] * w for k in Lr if k in Lb}
    d = L['height'] - e
    keep = np.where(rock > 0.3, np.clip(erod / 0.5, 0.02, 1.0), 1.0).astype(np.float32)
    L['height'] = e + np.maximum(d, 0) + np.minimum(d, 0) * keep
    return L, version


# ------------------------------------------------------------ finishing
def finish(c, L):
    X, Z, cell = c['X'], c['Z'], c['cell']
    e = L['height']
    seed = SEED
    # the slot canyons: narrow notches along the plateau's small channels, in hard rock
    slot = smoothstep(0.08, 0.2, c['chan']) * (1 - smoothstep(0.45, 0.6, c['chan'])) * smoothstep(0.5, 0.8, c['rock']) * smoothstep(0.5, 0.7, c['hard'])
    e = e - 18 * slot * (0.6 + 0.4 * fbm(X, Z, 300, 2, seed + 30))

    # the chott: flat to centimetres, the crust a hair above the damp margin
    q = c['q']
    pan = 1 - smoothstep(0.96, 1.02, q)
    lowest = float(np.percentile(e[q < 0.9], 2)) if (q < 0.9).any() else float(e.min())
    e = e * (1 - pan) + (lowest + 0.05 * fbm(X, Z, 40, 2, seed + 31)) * pan

    # Mos Eisley's pad: flattened to the ground's median there
    r = np.hypot(X - PAD['cx'], Z - PAD['cz'])
    inside = r < PAD['r']
    level = float(np.median(e[inside]))
    w = 1 - smoothstep(PAD['r'], PAD['r'] + PAD['blend'], r)
    e = e * (1 - w) + (level + 0.15 * fbm(X, Z, 60, 2, seed + 32)) * w

    # the homestead's pit: a flat-floored crater with a low spoil rim
    r = np.hypot(X - PIT['cx'], Z - PIT['cz'])
    ground = float(np.median(e[r < PIT['r'] * 3]))
    rim = 0.8 * np.exp(-((r - PIT['r'] * 1.5) / (PIT['r'] * 0.5)) ** 2)
    pit = PIT['depth'] * (1 - smoothstep(PIT['r'] * 0.75, PIT['r'] * 1.05, r))
    near = 1 - smoothstep(PIT['r'] * 2.5, PIT['r'] * 4, r)
    e = e * (1 - near) + (ground + rim - pit) * near
    return e.astype(np.float32), dict(pan=pan, level=level, ground=ground)


def wind_field(e, cell, seed):
    """The prevailing wind steered by the land: it turns along the contours
    of the big forms and slows in their lee. (x east, z north, speed 0..1)."""
    n = e.shape[0]
    W = min(n, 513)
    big = blur(resize(e, W), 8)
    cw = SIZE / (W - 1)
    gz, gx = np.gradient(big, cw)
    a = math.radians(WIND_TO)
    wx, wz = math.cos(a), math.sin(a)
    g = np.hypot(gx, gz) + 1e-9
    nx, nz = gx / g, gz / g
    along = wx * nx + wz * nz
    steer = smoothstep(0.01, 0.12, g)
    vx, vz = wx - steer * along * nx, wz - steer * along * nz
    # shelter: how far the ground upwind stands above this cell
    shelter = np.zeros_like(big)
    for k in range(1, 25):
        dj, di = -int(round(k * wz)), -int(round(k * wx))
        up = np.roll(np.roll(big, dj, 0), di, 1)   # up[p] = big[p - k*wind]: the ground k cells upwind
        shelter = np.maximum(shelter, (up - big) / (k * cw))
    speed = (1 - 0.75 * smoothstep(0.02, 0.15, shelter)) * (0.85 + 0.15 * smoothstep(0, 400, big - big.mean()))
    m = np.hypot(vx, vz) + 1e-9
    return resize(vx / m, n), resize(vz / m, n), resize(np.clip(speed, 0, 1), n)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--n', type=int, default=4097)
    ap.add_argument('--out', required=True)
    ap.add_argument('--iters', type=int, default=40)
    ap.add_argument('--scale', type=float, default=10.0)
    a = ap.parse_args()
    os.makedirs(a.out, exist_ok=True)
    n = a.n
    c = compose(n, SEED)
    L, version = erode_all(c['e'], c['bad'], c['rock'], c['erod'], c['cell'], a.iters)
    e, info = finish(c, L)
    cell = c['cell']

    lo = float(e.min())
    H = e - lo                                              # metres above the region's lowest point
    sl = slope_deg(H, cell)

    # masks (rows south first here; flipped north-up on writing)
    fw = min(n, 2049)
    t0 = time.time()
    area, _ = d8_area(fill_pits(resize(H, fw), 1e-4))
    flow = resize(np.log(area).astype(np.float32), n) / math.log(fw * fw)      # log drained area, 0..1
    log(f"drainage at {fw}² in {time.time() - t0:.1f}s")
    debris = np.maximum(L.get('debris', np.zeros_like(H)), 0)
    sediment = np.maximum(L.get('sediment', np.zeros_like(H)), 0)
    talus = np.clip(debris / max(float(np.percentile(debris, 99.5)), 1e-6), 0, 1) * smoothstep(8, 22, sl) * (1 - smoothstep(40, 50, sl))
    talus = np.maximum(talus, smoothstep(0.02, 0.2, debris) * smoothstep(12, 34, sl) * (1 - smoothstep(38, 46, sl)) * c['rock'])
    bedrock = np.clip(smoothstep(26, 36, sl) + c['rock'] * smoothstep(0.55, 0.8, c['hard']) * (1 - smoothstep(0.05, 0.3, talus)), 0, 1)
    pan = info['pan']
    salt = pan * (0.75 + 0.25 * smoothstep(0, 0.8, 1 - c['q']))
    margin = np.exp(-((c['q'] - 1.04) / 0.06) ** 2)
    wet = np.clip(np.maximum(margin, 0.35 * smoothstep(0.35, 0.7, flow) * (1 - c['rock'])), 0, 1)
    X, Z = c['X'], c['Z']
    sand = (c['erg'] * (24 + 16 * fbm(X, Z, 2600, 3, SEED + 40))
            + (1 - c['erg']) * (1 - c['rock']) * np.clip(2.5 * fbm(X, Z, 900, 3, SEED + 41) + 0.6, 0, 4) * (1 - smoothstep(6, 14, sl)))
    sand = sand * (1 - pan) * (1 - bedrock)
    deposit = np.clip(sediment / max(float(np.percentile(sediment, 99.5)), 1e-6), 0, 1)
    vx, vz, speed = wind_field(H, cell, SEED)

    beds = c['beds']
    te, tS, th = strata_curve(beds)
    bed_ix = np.clip(np.searchsorted([b[1] for b in beds], H + lo + c['tilt']), 0, len(beds) - 1)
    strata = np.where(c['rock'] > 0.3, bed_ix + 1, 0).astype(np.uint8)

    # class map: 1 reg, 2 sand sea, 3 rock, 4 talus, 5 salt pan, 6 damp margin, 7 badlands, 8 wash and fan, 9 Mos Eisley, 10 the pit
    cls = np.ones(H.shape, np.uint8)
    cls[(deposit > 0.25) & (c['rock'] < 0.3)] = 8
    cls[c['erg'] > 0.5] = 2
    cls[c['bad'] > 0.5] = 7
    cls[bedrock > 0.5] = 3
    cls[talus > 0.4] = 4
    cls[wet > 0.6] = 6
    cls[pan > 0.5] = 5
    cls[np.hypot(X - PAD['cx'], Z - PAD['cz']) < PAD['r']] = 9
    cls[np.hypot(X - PIT['cx'], Z - PIT['cz']) < PIT['r'] * 1.1] = 10

    up = lambda a: np.ascontiguousarray(a[::-1])          # north-up: row 0 is the north edge
    out = a.out
    write_exr(os.path.join(out, 'height.exr'), up(H))
    write_png(os.path.join(out, 'flow.png'), up(to8(flow, 0, 1)))
    write_png(os.path.join(out, 'talus.png'), up(to8(talus, 0, 1)))
    write_png(os.path.join(out, 'bedrock.png'), up(to8(bedrock, 0, 1)))
    write_png(os.path.join(out, 'salt.png'), up(to8(salt, 0, 1)))
    write_png(os.path.join(out, 'wetness.png'), up(to8(wet, 0, 1)))
    write_png(os.path.join(out, 'deposit.png'), up(to8(deposit, 0, 1)))
    write_png(os.path.join(out, 'sand.png'), up(np.clip(sand / 0.25 + 0.5, 0, 255).astype(np.uint8)))
    write_png(os.path.join(out, 'strata.png'), up(strata))
    write_png(os.path.join(out, 'class.png'), up(cls))
    write_png(os.path.join(out, 'wind.png'), up(np.stack([to8(vx, -1, 1), to8(vz, -1, 1), to8(speed, 0, 1)], -1)))
    np.save(os.path.join(out, 'height_preview.npy'), H[::max(1, (n - 1) // 1024), ::max(1, (n - 1) // 1024)])

    meta = {
        'id': 'tatooine-region', 'kind': 'region', 'body': 'tatooine',
        'footprintKm': SIZE / 1000, 'samples': n, 'cornerAligned': True, 'metresPerPixel': cell,
        'origin': 'centre of the region is (0, 0); x east, z north, as src/tatooine/land/ground.js',
        'northUp': True, 'rows': 'row 0 is the north edge (z = +12288 m), column 0 the west edge (x = -12288 m)',
        'reliefM': float(H.max()), 'datumM': lo, 'heightUnit': 'metres above the region\'s lowest point (add datumM for the bake\'s own datum)',
        'seed': SEED, 'houdiniVersion': version, 'licence': 'Houdini Education, non-commercial',
        'script': 'scripts/houdini/tatooine/tatooine_region.py',
        'erosion': {'node': 'heightfield_erode::3.0', 'iterations': a.iters, 'passes': PASSES, 'blend': 'badlands pass in the badlands, rock pass elsewhere; on rock, lowering scaled by bed erodability'},
        'height': 'height.exr',
        'masks': {k: f'{k}.png' for k in ('flow', 'talus', 'bedrock', 'salt', 'wetness', 'deposit', 'sand', 'strata', 'class', 'wind')},
        'maskNotes': {
            'flow': 'flow.png: log drained area, 0..1',
            'talus': 'talus.png: scree and talus aprons, 0..1',
            'bedrock': 'bedrock.png: bare rock, 0..1',
            'salt': 'salt.png: salt crust, 0..1',
            'wetness': 'wetness.png: damp ground, 0..1',
            'deposit': 'deposit.png: fresh alluvium (fans, wash beds), 0..1',
            'sand': 'sand.png: sand depth, 0.25 m per step (0..63.75 m)',
            'strata': 'strata.png: bed index + 1 (0 = no rock); see beds',
            'class': 'class.png: 1 reg, 2 sand sea, 3 rock, 4 talus, 5 salt pan, 6 damp margin, 7 badlands, 8 wash and fan, 9 Mos Eisley pad, 10 homestead pit',
            'wind': 'wind.png: R, G = wind direction x (east), z (north) as (v + 1) / 2; B = speed 0..1',
        },
        'beds': [{'index': i + 1, 'bottomM': b0 - lo, 'topM': b1 - lo, 'hardness': round(k, 3), 'kind': 'hard' if k > 0.5 else 'soft'} for i, (b0, b1, k) in enumerate(beds)],
        'bedsNote': 'bed elevations are before the tilt: a bed at (x, z) sits tiltM lower; strata.png already includes it',
        'sites': {'mosEisleyPad': {'x': PAD['cx'], 'z': PAD['cz'], 'radiusM': PAD['r'], 'levelM': info['level'] - lo},
                  'homesteadPit': {'x': PIT['cx'], 'z': PIT['cz'], 'radiusM': PIT['r'], 'depthM': PIT['depth']},
                  'chott': CHOTT},
        'windToBearingDegFromEast': WIND_TO,
    }
    with open(os.path.join(out, 'meta.json'), 'w') as f:
        json.dump(meta, f, indent=1)
    log(f"done: relief {H.max():.0f} m, out {out}")


if __name__ == '__main__':
    main()
