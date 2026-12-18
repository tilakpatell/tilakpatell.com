"""The map of Mos Eisley: streets, houses, docking bays, places and cameras.

    python plan.py [--out C:/Users/tilak/tatooine-master/town]

Writes plan.json (and people.json, things.json beside it, from people.py and
things.py). Metres, x east and z north, from the middle of the first district.
The first district (250 x 200 m round the cantina) is drawn by hand: its
streets, the cantina, Docking Bay 94, the inn, the market, the checkpoint. Its
houses, and the whole rest of the town, are laid along the streets by one
rule: a row of houses on each side, fronts on the street, side walls shared,
each house drawn from a seed and its own place (never from a row number), so
the same street always gets the same houses.

Sizes and their sources:
- the town about 1.2 km across with 24 docking bays: the film as seen (the
  overlook shot of A New Hope, 1977), not the 362 bays of the old maps (Legends).
- one storey 3.0 to 3.4 m, a parapet 0.3 to 1.0 m above it: the film as seen in
  Ajim (the checkpoint street: walls about twice a 1.83 m stormtrooper), ours
  for the exact draw.
- streets 5 to 12 m: the film as seen (the checkpoint street 6 m, the
  cantina's square wider), ours for the rest.
- Docking Bay 94 50 m across and 6 m deep, so a ship 34.75 m long fits
  (the Millennium Falcon's length, Databank): ours from the film's set.
- everything else marked ours.
"""
import argparse
import json
import math
import os
import random

SEED = 1977
FIRST = (-125.0, -100.0, 125.0, 100.0)            # the first district, x0 z0 x1 z1
WRECK = (-230.0, 260.0)                           # the great wreck, the middle of the town
TOWN_R = 600.0                                    # about 1.2 km across (film as seen)
REGION = (-1600.0, 2600.0)                        # the wreck in the region's frame (east, north)
STOREY = 3.2


# ---------------------------------------------------------------- geometry
def area(p):
    return 0.5 * sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p)))


def ccw(p):
    return p if area(p) > 0 else p[::-1]


def centroid(p):
    a = area(p)
    cx = cz = 0.0
    for i in range(len(p)):
        x0, z0 = p[i]
        x1, z1 = p[(i + 1) % len(p)]
        c = x0 * z1 - x1 * z0
        cx += (x0 + x1) * c
        cz += (z0 + z1) * c
    return (cx / (6 * a), cz / (6 * a))


def convex(p):
    s = 0
    for i in range(len(p)):
        a, b, c = p[i], p[(i + 1) % len(p)], p[(i + 2) % len(p)]
        cr = (b[0] - a[0]) * (c[1] - b[1]) - (b[1] - a[1]) * (c[0] - b[0])
        if abs(cr) < 1e-9:
            continue
        if s == 0:
            s = 1 if cr > 0 else -1
        elif (cr > 0) != (s > 0):
            return False
    return True


def sat_overlap(a, b, tol=0.06):
    """Two convex polygons overlap by more than tol (touching walls are allowed)."""
    for poly in (a, b):
        for i in range(len(poly)):
            x0, z0 = poly[i]
            x1, z1 = poly[(i + 1) % len(poly)]
            nx, nz = z1 - z0, x0 - x1
            ln = math.hypot(nx, nz) or 1
            nx, nz = nx / ln, nz / ln
            pa = [x * nx + z * nz for x, z in a]
            pb = [x * nx + z * nz for x, z in b]
            if min(max(pa), max(pb)) - max(min(pa), min(pb)) <= tol:
                return False
    return True


def seg_dist(px, pz, ax, az, bx, bz):
    dx, dz = bx - ax, bz - az
    L = dx * dx + dz * dz
    t = 0.0 if L == 0 else max(0.0, min(1.0, ((px - ax) * dx + (pz - az) * dz) / L))
    return math.hypot(px - ax - t * dx, pz - az - t * dz)


def inside(p, poly):
    x, z = p
    c = False
    for i in range(len(poly)):
        x0, z0 = poly[i]
        x1, z1 = poly[i - 1]
        if (z0 > z) != (z1 > z) and x < (x1 - x0) * (z - z0) / (z1 - z0) + x0:
            c = not c
    return c


def circle(c, r, n=16, phase=0.0):
    return [(c[0] + r * math.cos(phase + 2 * math.pi * i / n), c[1] + r * math.sin(phase + 2 * math.pi * i / n)) for i in range(n)]


def rect(c, w, d, ang_deg=0.0):
    """A rectangle w (along x before turning) by d, turned ang degrees anticlockwise."""
    a = math.radians(ang_deg)
    ca, sa = math.cos(a), math.sin(a)
    pts = [(-w / 2, -d / 2), (w / 2, -d / 2), (w / 2, d / 2), (-w / 2, d / 2)]
    return [(c[0] + x * ca - z * sa, c[1] + x * sa + z * ca) for x, z in pts]


def r2(p):
    return [[round(x, 2), round(z, 2)] for x, z in p]


# ---------------------------------------------------------------- polyline
class Line:
    def __init__(self, pts, step=0.5):
        self.pts = [tuple(map(float, p)) for p in pts]
        s = [0.0]
        for a, b in zip(self.pts, self.pts[1:]):
            s.append(s[-1] + math.hypot(b[0] - a[0], b[1] - a[1]))
        self.s = s
        self.length = s[-1]

    def at(self, t):
        t = max(0.0, min(self.length, t))
        for i in range(len(self.s) - 1):
            if t <= self.s[i + 1] or i == len(self.s) - 2:
                a, b = self.pts[i], self.pts[i + 1]
                seg = self.s[i + 1] - self.s[i] or 1
                u = (t - self.s[i]) / seg
                return (a[0] + u * (b[0] - a[0]), a[1] + u * (b[1] - a[1]))

    def tangent(self, t, h=3.0):
        a = self.at(t - h)
        b = self.at(t + h)
        dx, dz = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(dx, dz) or 1
        return dx / ln, dz / ln


# ---------------------------------------------------------------- the world being drawn
class Town:
    def __init__(self):
        self.streets = []        # dicts
        self.segs = {}           # grid cell -> [(ax, az, bx, bz, hw)]
        self.houses = []
        self.hgrid = {}
        self.keep_polys = []     # convex polygons nothing is built on (squares, the wreck)
        self.keep_circles = []   # (x, z, r): docking bays with their walls
        self.bays = []
        self.places = []
        self.cell = 16.0

    def cells(self, x0, z0, x1, z1):
        c = self.cell
        for i in range(int(math.floor(x0 / c)), int(math.floor(x1 / c)) + 1):
            for j in range(int(math.floor(z0 / c)), int(math.floor(z1 / c)) + 1):
                yield (i, j)

    def add_street(self, sid, line, width, district):
        line = [(round(x, 2), round(z, 2)) for x, z in line]
        self.streets.append(dict(id=sid, line=[list(p) for p in line], width=width, district=district))
        hw = width / 2
        for a, b in zip(line, line[1:]):
            for c in self.cells(min(a[0], b[0]) - hw, min(a[1], b[1]) - hw, max(a[0], b[0]) + hw, max(a[1], b[1]) + hw):
                self.segs.setdefault(c, []).append((a[0], a[1], b[0], b[1], hw))

    def street_clear(self, poly):
        pts = []
        for i in range(len(poly)):
            a, b = poly[i], poly[(i + 1) % len(poly)]
            n = max(1, int(math.hypot(b[0] - a[0], b[1] - a[1]) / 0.8))
            pts += [(a[0] + (b[0] - a[0]) * k / n, a[1] + (b[1] - a[1]) * k / n) for k in range(n)]
        pts.append(centroid(poly))
        xs = [p[0] for p in poly]
        zs = [p[1] for p in poly]
        seen = set()
        for c in self.cells(min(xs), min(zs), max(xs), max(zs)):
            for sg in self.segs.get(c, ()):
                if sg in seen:
                    continue
                seen.add(sg)
                ax, az, bx, bz, hw = sg
                for px, pz in pts:
                    if seg_dist(px, pz, ax, az, bx, bz) < hw - 0.05:
                        return False
                if inside((ax, az), poly) or inside((bx, bz), poly):
                    return False
        return True

    def fits(self, poly, first_only=None):
        if not convex(poly) or abs(area(poly)) < 9:
            return False
        xs = [p[0] for p in poly]
        zs = [p[1] for p in poly]
        if first_only is False and sat_overlap(poly, rect_poly(FIRST), 0.0):
            return False
        if math.hypot(centroid(poly)[0] - WRECK[0], centroid(poly)[1] - WRECK[1]) > edge_radius(*centroid(poly)):
            return False
        for kp in self.keep_polys:
            if sat_overlap(poly, kp):
                return False
        for x, z, r in self.keep_circles:
            if min(seg_dist(x, z, *poly[i], *poly[(i + 1) % len(poly)]) for i in range(len(poly))) < r or inside((x, z), poly):
                return False
        seen = set()
        for c in self.cells(min(xs), min(zs), max(xs), max(zs)):
            for k in self.hgrid.get(c, ()):
                if k in seen:
                    continue
                seen.add(k)
                if sat_overlap(poly, self.houses[k]['footprint']):
                    return False
        return self.street_clear(poly)

    def add_house(self, h):
        h['footprint'] = ccw(h['footprint'])
        k = len(self.houses)
        self.houses.append(h)
        xs = [p[0] for p in h['footprint']]
        zs = [p[1] for p in h['footprint']]
        for c in self.cells(min(xs), min(zs), max(xs), max(zs)):
            self.hgrid.setdefault(c, []).append(k)
        return h


def rect_poly(r):
    x0, z0, x1, z1 = r
    return [(x0, z0), (x1, z0), (x1, z1), (x0, z1)]


def in_first(p, pad=0.0):
    return FIRST[0] - pad <= p[0] <= FIRST[2] + pad and FIRST[1] - pad <= p[1] <= FIRST[3] + pad


def _vn(x, z, cell, seed):
    gx, gz = x / cell, z / cell
    ix, iz = math.floor(gx), math.floor(gz)
    fx, fz = gx - ix, gz - iz
    sx, sz = fx * fx * (3 - 2 * fx), fz * fz * (3 - 2 * fz)
    h = lambda i, j: random.Random(f'{SEED}:{seed}:{i}:{j}').random()
    return (h(ix, iz) * (1 - sx) + h(ix + 1, iz) * sx) * (1 - sz) + (h(ix, iz + 1) * (1 - sx) + h(ix + 1, iz + 1) * sx) * sz


def open_sand(x, z):
    """How likely a lot in the rest of the town is left as open sand (film, the overlook: clusters of
    houses with sand between, thinning to the edge): 0 in the old quarter's heart, up to 0.85 at the edge."""
    r = math.hypot(x - WRECK[0], z - WRECK[1]) / max(edge_radius(x, z), 1)
    n = _vn(x, z, 110.0, 'sand') * 0.65 + _vn(x, z, 45.0, 'sand2') * 0.35
    base = max(0.0, (r - 0.25) / 0.75)
    return max(0.0, min(0.9, base * 0.75 + (n - 0.45) * 1.3 * (0.4 + base)))


def edge_radius(x, z):
    """The town's ragged edge, by direction from the wreck: 470 to 640 m (ours)."""
    t = math.atan2(z - WRECK[1], x - WRECK[0])
    return 560 + 55 * math.sin(2 * t + 1.0) + 35 * math.sin(5 * t + 0.4) + 15 * math.sin(9 * t + 2.0)


# ---------------------------------------------------------------- one house
KINDS_DOOR = ('arch', 'square', 'blast', 'shutter')


def house_from(fp, front_edge, rng, district, use=None, sid=''):
    """Storeys, roof, doors and windows for a footprint whose street side is front_edge."""
    fp = [tuple(p) for p in fp]
    n = len(fp)
    L = [math.hypot(fp[(i + 1) % n][0] - fp[i][0], fp[(i + 1) % n][1] - fp[i][1]) for i in range(n)]
    w = L[front_edge]
    d = max(L) if n != 4 else L[(front_edge + 1) % 4]
    short, long_ = min(w, d), max(w, d)
    first = district == 'first'
    if use is None:
        r = rng.random()
        use = 'shop' if r < (0.30 if first else 0.12) else ('store' if r < (0.40 if first else 0.22) else 'home')
    storeys = 1
    if long_ > 8 and rng.random() < (0.28 if first else 0.18):
        storeys = 2
    if storeys == 2 and long_ > 12 and rng.random() < 0.1:
        storeys = 3
    parapet = rng.uniform(0.3, 1.0)
    eaves = storeys * rng.uniform(3.0, 3.4) + parapet
    aspect = long_ / max(short, 0.1)
    r = rng.random()
    if short <= 10 and aspect < 1.45 and r < 0.45:
        roof = 'dome'
        rise = min(0.42 * short, 5.0)
        eaves -= parapet * 0.5
    elif aspect >= 1.5 and short <= 9 and r < 0.6:
        roof = 'vault'
        rise = 0.45 * short / 2
        eaves -= parapet * 0.6
    elif storeys >= 2 and r < 0.75:
        roof = 'terrace'
        rise = rng.uniform(2.6, 3.0)
    else:
        roof = 'flat'
        rise = 0.0
    doors = []
    if use != 'wall':
        dw = rng.uniform(1.8, 2.8) if use in ('shop', 'store') else rng.uniform(0.95, 1.35)
        dh = rng.uniform(2.3, 2.9) if use in ('shop', 'store') else rng.uniform(1.95, 2.35)
        kind = rng.choice(('shutter', 'blast', 'arch')) if use in ('shop', 'store') else rng.choice(('arch', 'arch', 'square', 'blast'))
        dw = min(dw, w - 1.2)
        if dw > 0.8:
            at = w / 2 + rng.uniform(-0.25, 0.25) * (w - dw - 1.0)
            doors.append(dict(edge=front_edge, at=round(at, 2), width=round(dw, 2), height=round(min(dh, eaves - 0.5), 2), kind=kind))
    windows = []
    if use != 'wall' and (first or rng.random() < 0.5):
        for e in range(n):
            if L[e] < 3.0:
                continue
            if e != front_edge and rng.random() < (0.5 if first else 0.75):
                continue
            k = rng.randint(0, 2 if L[e] > 7 else 1)
            for j in range(k):
                ww = rng.uniform(0.45, 0.9)
                at = (j + 1) * L[e] / (k + 1) + rng.uniform(-0.6, 0.6)
                if e == front_edge and doors and abs(at - doors[0]['at']) < doors[0]['width'] / 2 + ww / 2 + 0.6:
                    continue
                if at - ww / 2 < 0.5 or at + ww / 2 > L[e] - 0.5:
                    continue
                for s in range(storeys):
                    sill = s * STOREY + rng.uniform(1.25, 1.6)
                    wh = rng.uniform(0.4, 0.85)
                    if sill + wh < eaves - 0.35:
                        windows.append(dict(edge=e, at=round(at, 2), sill=round(sill, 2), width=round(ww, 2), height=round(wh, 2)))
    wear = rng.uniform(0.35, 0.85) if first else rng.uniform(0.3, 0.95)
    return dict(footprint=fp, storeys=storeys, height=round(eaves + rise, 2), eaves=round(eaves, 2), roof=roof,
                doors=doors, windows=windows, wear=round(wear, 2), use=use, district=district, street=sid)


# ---------------------------------------------------------------- rows of houses along a street
def frontage(town, st, side, rng_key, district, dense=1.0, back=0.4, walls=0.0, t0=0.0, t1=None):
    line = Line(st['line'])
    hw = st['width'] / 2
    t = t0 + 1.0
    end = (t1 if t1 is not None else line.length) - 1.0
    placed = 0
    first_only = True if district == 'first' else False
    while t < end - 3:
        rng = random.Random(f'{SEED}:{rng_key}:{side}:{t:.1f}')
        if rng.random() > dense or (district == 'rest' and rng.random() < open_sand(*line.at(t))):
            t += rng.uniform(4, 10)
            continue
        if rng.random() < 0.12:                     # an alley between houses
            t += rng.uniform(1.8, 3.5)
        w = rng.uniform(5.5, 13.0) if district == 'first' else rng.uniform(6.0, 15.0)
        if rng.random() < 0.15:
            w *= 1.4
        done = False
        for shrink in (1.0, 0.75, 0.55):
            ww = w * shrink
            ta, tb = t, min(t + ww, end)
            if tb - ta < 4.0:
                break
            pa, pb = line.at(ta), line.at(tb)
            na, nb = line.tangent(ta), line.tangent(tb)
            na = (-na[1] * side, na[0] * side)
            nb = (-nb[1] * side, nb[0] * side)
            sb = hw + rng.uniform(0.0, 0.6)
            d0 = rng.uniform(6.0, 13.0) if district == 'first' else rng.uniform(6.5, 15.0)
            for dk in (1.0, 0.75, 0.55, 0.4):
                d = d0 * dk
                if d < 3.5:
                    continue
                A = (pa[0] + na[0] * sb, pa[1] + na[1] * sb)
                B = (pb[0] + nb[0] * sb, pb[1] + nb[1] * sb)
                B2 = (B[0] + nb[0] * d, B[1] + nb[1] * d)
                A2 = (A[0] + na[0] * d, A[1] + na[1] * d)
                fp = [A, B, B2, A2]
                if math.hypot(B[0] - A[0], B[1] - A[1]) < 3.5:
                    continue
                if town.fits(fp, first_only):
                    rev = area(fp) < 0
                    fp = ccw(fp)
                    front = 2 if rev else 0       # reversed, [A2, B2, B, A]: the street side is edge 2 (B to A)
                    dist = 'first' if in_first(centroid(fp)) else 'rest'
                    h = town.add_house(house_from(fp, front, rng, dist, sid=st['id']))
                    h['_back'] = (fp, front, d)
                    placed += 1
                    # a house or a yard behind
                    if rng.random() < back:
                        behind(town, A2, B2, na, nb, rng, dist, st['id'])
                    elif rng.random() < walls:
                        yard(town, A2, B2, na, nb, rng, dist, st['id'])
                    t = tb
                    done = True
                    break
            if done:
                break
        if not done:
            t += 2.0
    return placed


def behind(town, A2, B2, na, nb, rng, dist, sid):
    d = rng.uniform(4.5, 10.0)
    f = rng.uniform(0.55, 1.0)
    Bm = (A2[0] + (B2[0] - A2[0]) * f, A2[1] + (B2[1] - A2[1]) * f)
    fp = [A2, Bm, (Bm[0] + nb[0] * d, Bm[1] + nb[1] * d), (A2[0] + na[0] * d, A2[1] + na[1] * d)]
    if math.hypot(Bm[0] - A2[0], Bm[1] - A2[1]) > 3.5 and town.fits(fp, dist == 'first'):
        fp = ccw(fp)
        # the door of a back house opens on its side (edge 1 either way round), into the yard or alley
        town.add_house(house_from(fp, 1, rng, dist, sid=sid))


def yard(town, A2, B2, na, nb, rng, dist, sid):
    """A yard behind the house, walled on three sides by 0.5 m walls 2.2 to 3 m high."""
    d = rng.uniform(4.0, 8.0)
    th = 0.5
    hgt = rng.uniform(2.2, 3.0)
    C = (B2[0] + nb[0] * d, B2[1] + nb[1] * d)
    D = (A2[0] + na[0] * d, A2[1] + na[1] * d)
    ux, uz = B2[0] - A2[0], B2[1] - A2[1]
    ln = math.hypot(ux, uz) or 1
    ux, uz = ux / ln * th, uz / ln * th
    pieces = [
        [D, C, (C[0] - na[0] * th, C[1] - na[1] * th), (D[0] - na[0] * th, D[1] - na[1] * th)],
        [A2, (A2[0] + ux, A2[1] + uz), (D[0] + ux, D[1] + uz), D],
        [(B2[0] - ux, B2[1] - uz), B2, C, (C[0] - ux, C[1] - uz)],
    ]
    for fp in pieces:
        if area(fp) == 0:
            continue
        if town.fits(fp, dist == 'first'):
            fp = ccw(fp)
            town.add_house(dict(footprint=fp, storeys=1, height=round(hgt, 2), eaves=round(hgt, 2), roof='flat', doors=[], windows=[],
                                wear=round(rng.uniform(0.4, 0.9), 2), use='wall', district=dist, street=sid))


# ---------------------------------------------------------------- the first district, by hand
def first_district(town):
    S = town.add_street
    S('desert-road', [(15, -150), (12, -122), (9, -100)], 12, 'rest')
    S('south-road', [(9, -100), (7, -84), (4, -66)], 10, 'first')
    S('checkpoint', [(4, -66), (0.5, -53), (-1, -40), (1, -28)], 6, 'first')
    S('main', [(1, -28), (4, -12), (7, 4), (8, 18), (6, 28)], 9, 'first')
    S('bay-lane', [(-16, 40), (-26, 43), (-36, 46)], 6, 'first')
    S('north-west', [(-17, 34), (-24, 58), (-22, 80), (-26, 100), (-31, 128)], 7, 'first')
    S('inn-street', [(22, 42), (36, 52), (52, 58), (75, 62), (100, 70), (132, 73)], 8, 'first')
    S('north-east', [(38, 53), (37, 76), (42, 100), (45, 130)], 6, 'first')
    S('market-row', [(9, 3), (60, 4), (82, 7), (104, 3), (132, 6)], 7, 'first')
    S('back-lane', [(60, 4), (66, -20), (64, -50), (70, -75), (74, -104)], 6, 'first')
    S('west-alley', [(-1, -40), (-20, -38), (-45, -30), (-70, -31), (-100, -25), (-132, -27)], 5, 'first')
    S('south-lane', [(6, -73), (32, -75), (66, -63)], 5, 'first')
    S('bay-west', [(-45, -30), (-50, -6), (-62, 13), (-95, 13), (-132, 18)], 6, 'first')
    S('east-edge', [(104, 3), (108, 38), (100, 70)], 6, 'first')
    S('south-west', [(-20, -38), (-28, -62), (-40, -84), (-46, -104)], 5, 'first')
    S('cantina-side', [(-12, 50), (-14, 70), (-23, 76)], 4.5, 'first')

    # squares nothing is built on
    plaza = [(-15, 26), (24, 24), (29, 38), (22, 48.5), (-12, 49.5), (-19, 37)]
    # the market: a strip of stalls 15 m deep along the main street's east side (film, Special
    # Edition: stalls and awnings line the street), its shops behind; not an open square
    market = [(11.5, -18), (28.5, -19), (29.5, 0.5), (14.5, 0.5), (11.8, -6)]
    market_n = [(13.5, 7.5), (29.5, 7.5), (29.5, 21), (16, 22.5)]
    town.keep_polys += [plaza, market, market_n]
    town.squares = [dict(name='cantina square', outline=r2(plaza)), dict(name='market', outline=r2(market)), dict(name='market north', outline=r2(market_n))]

    first = lambda fp, **k: town.add_house(dict(footprint=ccw(fp), district='first', **k))
    # Chalmun's cantina (film as seen: a big low dome behind a flat-topped front wall with
    # rounded shoulders, a deep round arch right of the middle, a lower left wing with its own door)
    first([(-8, 50), (16, 50), (16, 55.6), (-8, 55.6)], id='cantina-front', storeys=1, height=5.4, eaves=5.4, roof='flat',
          doors=[dict(edge=0, at=14.5, width=2.6, height=3.4, kind='arch')],
          windows=[dict(edge=0, at=4.0, sill=2.6, width=0.6, height=0.6)], wear=0.55, use='cantina')
    first(circle((4.5, 63.5), 8.6, 20), id='cantina-dome', storeys=1, height=9.8, eaves=4.2, roof='dome', doors=[], windows=[], wear=0.5, use='cantina')
    first([(-17, 49.2), (-8, 49.2), (-8, 61), (-17, 61)], id='cantina-wing', storeys=1, height=4.6, eaves=3.6, roof='vault',
          doors=[dict(edge=0, at=4.0, width=1.5, height=2.4, kind='arch')], windows=[], wear=0.6, use='cantina')
    first([(13, 56), (22, 56), (21, 69), (12.6, 68)], id='cantina-back', storeys=1, height=4.2, eaves=4.2, roof='flat',
          doors=[dict(edge=1, at=6.0, width=1.2, height=2.1, kind='blast')], windows=[], wear=0.7, use='cantina')
    # the inn (ours: two storeys over the inn street)
    first([(54, 64), (72, 66.6), (71, 80), (55, 79)], id='inn', storeys=2, height=9.6, eaves=7.0, roof='terrace',
          doors=[dict(edge=0, at=9.0, width=2.2, height=2.7, kind='arch')],
          windows=[dict(edge=0, at=a, sill=s, width=0.8, height=0.7) for a in (3.5, 14.5) for s in (1.4, 4.6)], wear=0.5, use='home')
    # a round tower with two caps by the market (film, Special Edition: the buttressed spires)
    first(circle((66, 21), 3.4, 16), id='market-spire', storeys=4, height=16.5, eaves=13.0, roof='dome',
          doors=[dict(edge=12, at=1.0, width=1.1, height=2.2, kind='blast')], windows=[], wear=0.6, use='store')
    # the checkpoint's own walls: a low wall and a guard hut at the narrow
    first([(-6.2, -49), (-3.6, -49), (-3.6, -45), (-6.2, -45)], id='checkpoint-hut', storeys=1, height=3.4, eaves=3.0, roof='dome',
          doors=[dict(edge=1, at=2.0, width=0.9, height=2.0, kind='square')], windows=[], wear=0.7, use='wall')

    # Docking Bay 94: 50 m across, 6 m deep (ours from the film's set; the Falcon, 34.75 m, Databank, fits)
    town.bays.append(dict(id='bay-94', centre=[-62.0, 46.0], radius=25.0, depth=6.0, wall=1.6, rim=3.0,
                          gate=dict(facing=90.0, width=5.0), stairs=[dict(facing=95.0, width=3.0)], district='first',
                          source='film as seen; radius ours'))
    town.keep_circles.append((-62.0, 46.0, 27.0))
    town.places += [
        dict(name='cantina door', at=[10.5, 49.6], facing=180.0),
        dict(name='cantina wing door', at=[-13.0, 48.9], facing=180.0),
        dict(name='checkpoint', at=[-0.5, -47.0], facing=200.0),
        dict(name='market', at=[21.0, -8.0], facing=270.0),
        dict(name='market north', at=[22.0, 14.0], facing=270.0),
        dict(name='cantina square', at=[5.0, 37.0], facing=0.0),
        dict(name='bay 94 gate', at=[-36.0, 46.0], facing=90.0),
        dict(name='inn door', at=[63.0, 64.6], facing=180.0),
        dict(name='town gate', at=[9.5, -100.0], facing=180.0),
    ]


# ---------------------------------------------------------------- the rest of the town
def rest_of_town(town):
    rng = random.Random(f'{SEED}:rest')
    W = WRECK
    # the great wreck: an old hull half in the sand, 95 x 28 m (ours), the old quarter curls round it
    town.keep_polys.append(rect(W, 104, 36, 35))
    town.places.append(dict(name='wreck', at=list(W), facing=35.0))

    # 23 more docking bays (24 in all, film as seen), radii 16 to 30 m (ours)
    tries = 0
    k = 0
    while k < 23 and tries < 5000:
        tries += 1
        a = rng.uniform(0, 2 * math.pi)
        r = rng.uniform(150, 500)
        c = (W[0] + r * math.cos(a), W[1] + r * math.sin(a))
        R = rng.choice((16, 18, 20, 22, 24, 25, 26, 28, 30))
        if r + R + 25 > edge_radius(*c):
            continue
        if in_first(c, R + 15):
            continue
        if any(math.hypot(c[0] - b['centre'][0], c[1] - b['centre'][1]) < R + b['radius'] + 40 for b in town.bays):
            continue
        k += 1
        brng = random.Random(f'{SEED}:bay:{c[0]:.0f}:{c[1]:.0f}')
        gate = math.degrees(math.atan2(W[0] - c[0], W[1] - c[1])) % 360   # gates face the town's middle
        town.bays.append(dict(id=f'bay-{k:02d}', centre=[round(c[0], 1), round(c[1], 1)], radius=float(R),
                              depth=round(brng.uniform(5.0, 8.0), 1), wall=1.5, rim=round(brng.uniform(2.0, 3.5), 1),
                              gate=dict(facing=round(gate, 1), width=5.0), stairs=[dict(facing=round((gate + brng.uniform(-20, 20)) % 360, 1), width=3.0)],
                              district='rest', source='ours'))
        town.keep_circles.append((c[0], c[1], R + 2.0))

    def clipped(pts, sid, width, wobble=0.0, keep_first=False):
        """Cut a line where it enters the first district or a bay or the wreck; add the pieces."""
        out, cur = [], []
        for i, p in enumerate(pts):
            bad = (not keep_first and in_first(p, 2)) or any(math.hypot(p[0] - x, p[1] - z) < r + 1 for x, z, r in town.keep_circles) \
                or inside(p, town.keep_polys[-1]) or math.hypot(p[0] - W[0], p[1] - W[1]) > edge_radius(*p) + 20
            if bad:
                if len(cur) > 2:
                    out.append(cur)
                cur = []
            else:
                cur.append(p)
        if len(cur) > 2:
            out.append(cur)
        for j, c in enumerate(out):
            simp = c[::4] + ([c[-1]] if (len(c) - 1) % 4 else [])
            if len(simp) >= 2 and Line(simp).length > 15:
                town.add_street(f'{sid}' + (f'-{j}' if len(out) > 1 else ''), simp, width, 'rest')

    # four old roads out of the middle to the desert (ours), 10 to 12 m
    for i, a0 in enumerate((0.35, 1.9, 3.3, 4.6)):
        pts = []
        for s in range(0, 700, 5):
            a = a0 + 0.12 * math.sin(s / 140 + i)
            pts.append((W[0] + (58 + s) * math.cos(a), W[1] + (58 + s) * math.sin(a)))
        clipped(pts, f'road-{i}', rng.choice((10, 11, 12)))
    # the old quarter: rings that curl round the wreck, not quite closed, never quite round
    for i, R in enumerate((72, 122, 176, 232, 290)):
        a0 = rng.uniform(0, 2 * math.pi)
        span = rng.uniform(1.25, 1.75) * math.pi
        ph = rng.uniform(0, 6)
        pts = []
        n = int(span * R / 5)
        for s in range(n + 1):
            a = a0 + span * s / n
            rr = R * (1 + 0.07 * math.sin(3 * a + ph) + 0.03 * math.sin(7 * a + 2 * ph)) + 8 * (s / n)   # it curls outwards
            pts.append((W[0] + rr * math.cos(a), W[1] + rr * math.sin(a)))
        clipped(pts, f'ring-{i}', rng.choice((5, 6, 6, 7, 8)))
    # lanes from ring to ring
    for i in range(14):
        a = 2 * math.pi * i / 14 + rng.uniform(-0.12, 0.12)
        r0, r1 = rng.choice((62, 115)), rng.choice((240, 300, 320))
        pts = []
        for s in range(int(r0), int(r1), 5):
            aa = a + 0.08 * math.sin(s / 30 + i)
            pts.append((W[0] + s * math.cos(aa), W[1] + s * math.sin(aa)))
        clipped(pts, f'lane-{i}', rng.choice((4.5, 5, 6)))
    # the newer town: straight streets outside the old quarter, a grid turned 14 deg (ours)
    ang = math.radians(14)
    ca, sa = math.cos(ang), math.sin(ang)
    gi = 0
    for axis in (0, 1):
        step = 58 if axis == 0 else 72
        for k in range(-11, 12):
            off = k * step + rng.uniform(-6, 6)
            pts = []
            for s in range(-700, 701, 5):
                u, v = (off, s) if axis == 0 else (s, off)
                x, z = W[0] + u * ca - v * sa, W[1] + u * sa + v * ca
                if math.hypot(x - W[0], z - W[1]) < 305:
                    if len(pts) > 2:
                        clipped(pts, f'grid-{gi}', rng.choice((7, 8, 9, 10)))
                        gi += 1
                    pts = []
                    continue
                pts.append((x, z))
            if len(pts) > 2:
                clipped(pts, f'grid-{gi}', rng.choice((7, 8, 9, 10)))
                gi += 1
    # round towers in the old quarter (film, Special Edition)
    for i in range(7):
        for _ in range(200):
            a = rng.uniform(0, 2 * math.pi)
            r = rng.uniform(70, 300)
            c = (W[0] + r * math.cos(a), W[1] + r * math.sin(a))
            R = rng.uniform(2.6, 4.2)
            fp = circle(c, R, 16)
            if town.fits(fp, False):
                h = rng.uniform(11, 20)
                town.add_house(dict(footprint=ccw(fp), id=f'spire-{i}', storeys=int(h // 4), height=round(h, 1), eaves=round(h - 3.5, 1),
                                    roof='dome', doors=[dict(edge=rng.randint(0, 15), at=1.0, width=1.1, height=2.2, kind='blast')],
                                    windows=[], wear=round(rng.uniform(0.4, 0.9), 2), use='store', district='rest'))
                break


def street_dir(town, p, reach=40.0):
    best = None
    for c in town.cells(p[0] - reach, p[1] - reach, p[0] + reach, p[1] + reach):
        for ax, az, bx, bz, hw in town.segs.get(c, ()):
            d = seg_dist(p[0], p[1], ax, az, bx, bz) - hw
            if best is None or d < best[0]:
                best = (d, math.atan2(bz - az, bx - ax))
    return best


def occupied(town, p):
    for k in town.hgrid.get((int(math.floor(p[0] / town.cell)), int(math.floor(p[1] / town.cell))), ()):
        if inside(p, town.houses[k]['footprint']):
            return True
    return False


def infill(town, box, key, district, keep=0.6, step=4.0):
    """Houses inside the blocks, turned to the nearest street, with yards left between."""
    x0, z0, x1, z1 = box
    n = 0
    z = z0
    while z <= z1:
        x = x0
        while x <= x1:
            rng = random.Random(f'{SEED}:{key}:{x:.0f}:{z:.0f}')
            p = (x + rng.uniform(-1.5, 1.5), z + rng.uniform(-1.5, 1.5))
            x += step
            kp = keep
            if district == 'rest':      # thinner towards the edge: open sand between the outer houses (film, the overlook)
                kp *= 1 - open_sand(*p)
            if rng.random() > kp or occupied(town, p):
                continue
            if district == 'rest' and (in_first(p, 3) or math.hypot(p[0] - WRECK[0], p[1] - WRECK[1]) > edge_radius(*p) - 10):
                continue
            sd = street_dir(town, p)
            if sd is None or sd[0] < 3.0 or sd[0] > 38:
                continue
            ang = math.degrees(sd[1]) + rng.uniform(-5, 5)
            for k in range(3):
                w, d = rng.uniform(4.0, 7.0) * (1 - 0.2 * k), rng.uniform(4.0, 7.0) * (1 - 0.2 * k)
                fp = rect(p, w, d, ang)
                if town.fits(fp, district == 'first'):
                    # grow each side until it meets a neighbour, a street or its size, so walls join
                    ext = [w / 2, w / 2, d / 2, d / 2]           # -u, +u, -v, +v
                    top = [rng.uniform(6.0, 14.0) / 2] * 2 + [rng.uniform(5.0, 11.0) / 2] * 2
                    a_ = math.radians(ang)
                    cu, su = math.cos(a_), math.sin(a_)
                    box_ = lambda e: [(p[0] + x * cu - z * su, p[1] + x * su + z * cu) for x, z in
                                      ((-e[0], -e[2]), (e[1], -e[2]), (e[1], e[3]), (-e[0], e[3]))]
                    for stp in (0.6, 0.2, 0.07):
                        grow = [True] * 4
                        while any(grow):
                            for i in range(4):
                                if not grow[i]:
                                    continue
                                e2 = list(ext)
                                e2[i] += stp
                                if e2[i] > top[i] or not town.fits(box_(e2), district == 'first'):
                                    grow[i] = False
                                else:
                                    ext = e2
                    fp = box_(ext)
                    dist = 'first' if in_first(centroid(fp)) else 'rest'
                    # the door on the side that faces the street
                    c = centroid(fp)
                    fpc = ccw(fp)
                    best, be = -9, 0
                    for e in range(4):
                        a, b = fpc[e], fpc[(e + 1) % 4]
                        nx, nz = b[1] - a[1], -(b[0] - a[0])
                        m = ((a[0] + b[0]) / 2, (a[1] + b[1]) / 2)
                        sd2 = street_dir(town, (m[0] + nx * 0.3, m[1] + nz * 0.3))
                        score = -(sd2[0] if sd2 else 99)
                        if score > best:
                            best, be = score, e
                    town.add_house(house_from(fpc, be, rng, dist, sid='(block)'))
                    n += 1
                    break
        z += step
    return n


# Exterior XZ radius bounds measured from the hero/v003 and dress/v002 assets.
# The recipe's plan radius selects the game shell family; it is not its mesh radius.
def bay_wall_radius(bay):
    if bay['id'] == 'bay-94':
        return 29.50
    return 35.10 if bay['radius'] >= 24 else 17.60


def road_spans(line, width):
    """Convex pieces of a round-ended road, including the turns."""
    r = width / 2
    for a, b in zip(line, line[1:]):
        dx, dz = b[0] - a[0], b[1] - a[1]
        if dx or dz:
            yield rect(((a[0] + b[0]) / 2, (a[1] + b[1]) / 2),
                       math.hypot(dx, dz), width, math.degrees(math.atan2(dz, dx)))
    for p in line:
        yield circle(p, r)


def nearest_on_segment(p, a, b):
    dx, dz = b[0] - a[0], b[1] - a[1]
    length2 = dx * dx + dz * dz
    if not length2:
        return a
    t = max(0.0, min(1.0, ((p[0] - a[0]) * dx + (p[1] - a[1]) * dz) / length2))
    return a[0] + t * dx, a[1] + t * dz


def finish_grid_edges(town, removed, approaches):
    """Stop peripheral streets past their last frontage, yard or forecourt."""
    protected = [a['join'] for a in approaches]
    protected.extend(p for st in town.streets if not st['id'].startswith('grid-') for p in st['line'])
    protected.extend(p for sq in town.squares for p in sq['outline'])
    for st in town.streets:
        if not st['id'].startswith('grid-'):
            continue
        line = st['line']
        for reverse in (False, True):
            pts = line[::-1] if reverse else line
            if math.dist(pts[0], WRECK) < 420:
                continue
            path = Line(pts)
            tail = min(93.0, path.length - 24.0)
            clearance = st['width'] / 2 + 11.0
            available = 0.0
            for d in range(0, max(0, math.floor(tail)), 2):
                x, z = path.at(d)
                if any(math.dist((x, z), p) < 10.0 for p in protected):
                    break
                local = {i for cell in town.cells(x - clearance, z - clearance, x + clearance, z + clearance)
                         for i in town.hgrid.get(cell, ()) if i not in removed}
                if any(math.dist((x, z), town.houses[i]['at']) < clearance for i in local):
                    break
                available = d
            if available >= 12.0:
                trimmed = [r2([path.at(available)])[0]]
                trimmed.extend(p for t, p in zip(path.s, pts) if t > available)
                line = trimmed[::-1] if reverse else trimmed
        st['line'] = line


def shape_layout(town):
    """Join the existing quarters, reserve working yards and clear bay approaches."""
    # The arch beside the western junction and the east salvage court's corner house
    # have individual hero replacements in the town's staged assets.
    hero_lots = {'house-w211n019', 'house-e245n311'}
    fixed = {i for i, h in enumerate(town.houses)
             if h['district'] == 'first' or h['id'] in hero_lots or not h['id'].startswith(('house-', 'wall-'))}
    removed = set()
    wreck = town.keep_polys[-1]

    def house_hits(polys):
        hits = set()
        for poly in polys:
            xs, zs = zip(*poly)
            nearby = {i for cell in town.cells(min(xs), min(zs), max(xs), max(zs))
                      for i in town.hgrid.get(cell, ())}
            hits.update(i for i in nearby if sat_overlap(poly, town.houses[i]['footprint'], 0.0))
        return hits

    def clear_route(line, width):
        for a, b in zip(line, line[1:]):
            if any(seg_dist(*bay['centre'], *a, *b) < bay_wall_radius(bay) + width / 2 + 0.05 for bay in town.bays):
                return None
        spans = list(road_spans(line, width + 0.08))
        if any(sat_overlap(poly, wreck, 0.0) for poly in spans):
            return None
        hits = house_hits(spans)
        return None if hits & fixed else hits

    def add_route(name, line, width, *, district='rest'):
        line = r2(line)
        hits = clear_route(line, width)
        if hits is None:
            return False
        town.add_street(name, line, width, district)
        removed.update(hits)
        return True

    routes = [
        ('north-market-passage', [(7.72, 14), (18, 14)], 4.5, 'first'),
        ('south-arrival', [(15, -150), (20, -185), (21, -225), (30, -260), (47, -287)], 10, 'rest'),
        ('harbor-road', [(15, -150), (-29, -143), (-82, -138), (-129, -130), (-177, -115),
                         (-209, -94), (-220, -47), (-214, -15), (-225, 8), (-197, 7),
                         (-175, 25), (-153, 23), (-132, 18)], 10, 'rest'),
        ('freight-bay-link', [(-214, -15), (-197, -27), (-179, -40), (-171.15, -50.0)], 7, 'rest'),
        ('western-bay-road', [(-225, 8), (-242, 17), (-250, 46), (-252, 77),
                              (-246, 107), (-225, 123), (-203.4, 117.9)], 8, 'rest'),
        ('east-market-road', [(132, 6), (149, 9), (171, 19), (193, 44), (210, 76), (221, 111)], 8, 'rest'),
    ]
    for name, line, width, district in routes:
        if not add_route(name, line, width, district=district):
            raise ValueError(f'Cannot reserve {name} without hitting a protected landmark')

    yards = [
        ('south caravan court', rect((-10, -153), 40, 24, 7)),
        ('north relay court', rect((-268, 650), 48, 29, 16)),
        ('west freight court', rect((-672, 193), 53, 26, 14)),
        ('east salvage court', rect((228, 287), 66, 24, 14)),
        ('harbor freight yard', rect((-205, -19), 28, 24, 73)),
        ('east market loading court', rect((180, 22), 26, 18, 45)),
    ]
    for name, poly in yards:
        hits = house_hits([poly])
        if hits & fixed or sat_overlap(poly, wreck, 0.0):
            raise ValueError(f'Cannot reserve {name} without hitting a protected landmark')
        removed.update(hits)
        town.squares.append(dict(name=name, outline=r2(poly)))

    # The short clipped stubs at these bays run into the walls or end in a yard.
    # Use a street with a continuation into the town instead.
    through_roads = {
        'bay-94': ('bay-lane', 'north-west'),
        'bay-02': ('freight-bay-link', 'harbor-road'),
        'bay-04': ('lane-2', 'road-0-0'),
        'bay-05': ('ring-4', 'grid-11', 'grid-13'),
        'bay-17': ('western-bay-road',),
        'bay-21': ('ring-3-2', 'ring-3-1', 'ring-4'),
    }
    approaches = []
    roads = [(st['id'], a, b) for st in town.streets for a, b in zip(st['line'], st['line'][1:])]
    for bay in town.bays:
        cx, cz = bay['centre']
        width = 4.5 if bay['id'] == 'bay-94' else 6.0
        radius = bay_wall_radius(bay) + width / 2 + 0.5
        options = []
        if bay['id'] == 'bay-94':
            # As built: the low opening is at 0.05° north of east, per the hero mesh section.
            # The forecourt can reach its flank without claiming clearance into the pit.
            gate = 89.95
            offsets = (0, 2, 4, 6, -2, -4, -6)
        else:
            gate = bay['gate']['facing']
            offsets = (0, -12, 12, -24, 24, -36, 36, -54, 54, -75, 75, -105, 105, 180)
        for offset in offsets:
            bearing = gate + offset
            angle = math.radians(bearing)
            at = r2([(cx + math.sin(angle) * radius, cz + math.cos(angle) * radius)])[0]
            for name, a, b in roads:
                if bay['id'] in through_roads and name not in through_roads[bay['id']]:
                    continue
                end = nearest_on_segment(at, a, b)
                dist = math.dist(at, end)
                if dist <= 72:
                    options.append((dist + abs(offset) * 0.55, abs(offset), name, end, at, bearing % 360))
        for _, _, name, end, at, bearing in sorted(options):
            # The proof target remains on the outside of the conservative bay wall.
            line = [at, end]
            if math.dist(at, end) < 0.5:
                continue
            if add_route(f'{bay["id"]}-forecourt', line, width, district=bay['district']):
                approaches.append(dict(bay=bay['id'], at=at, bearing=round(bearing, 1), connects=name, join=r2([end])[0]))
                break

    finish_grid_edges(town, removed, approaches)
    missing = {bay['id'] for bay in town.bays} - {a['bay'] for a in approaches}
    if missing:
        raise ValueError(f'Cannot reserve exterior approaches for {", ".join(sorted(missing))}')
    town.houses = [h for i, h in enumerate(town.houses) if i not in removed]
    return approaches


def main(argv=None):
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', default=r'C:\Users\tilak\tatooine-master\town')
    ap.add_argument('--first-only', action='store_true')
    a = ap.parse_args(argv)
    town = Town()
    first_district(town)
    # the first district's rows: the narrow streets densest, with yards and walls
    order = ['checkpoint', 'main', 'south-road', 'bay-lane', 'cantina-side', 'north-west', 'inn-street', 'market-row', 'north-east',
             'back-lane', 'west-alley', 'south-lane', 'bay-west', 'east-edge', 'south-west']
    for sid in order:
        st = next(s for s in town.streets if s['id'] == sid)
        for side in (1, -1):
            frontage(town, st, side, sid, 'first', dense=1.0, back=0.45, walls=0.6)
    infill(town, (FIRST[0] - 10, FIRST[1] - 10, FIRST[2] + 10, FIRST[3] + 30), 'first-infill', 'first', keep=0.55)
    if not a.first_only:
        rest_of_town(town)
        old = [s for s in town.streets if s['district'] == 'rest']
        old.sort(key=lambda s: (0 if s['id'].startswith('road') else 1 if s['id'].startswith('ring') else 2 if s['id'].startswith('lane') else 3, s['id']))
        for st in old:
            mid = Line(st['line']).at(Line(st['line']).length / 2)
            rr = math.hypot(mid[0] - WRECK[0], mid[1] - WRECK[1])
            dense = 1.0 if rr < 320 else max(0.3, 1.0 - (rr - 320) / 380)   # thinner towards the edge
            for side in (1, -1):
                frontage(town, st, side, st['id'], 'rest', dense=dense, back=0.35 if rr < 320 else 0.2, walls=0.15)
        R = TOWN_R + 60
        infill(town, (WRECK[0] - R, WRECK[1] - R, WRECK[0] + R, WRECK[1] + R), 'rest-infill', 'rest', keep=0.45, step=6.0)

    # ids: by district and place, so they do not change when a row is added elsewhere
    seen = set()
    for h in town.houses:
        h.pop('_back', None)
        if 'id' not in h:
            c = centroid(h['footprint'])
            sgn = lambda v: ('e' if v >= 0 else 'w') + f'{abs(v):03.0f}'
            sgz = lambda v: ('n' if v >= 0 else 's') + f'{abs(v):03.0f}'
            base = f"{'wall' if h['use'] == 'wall' else 'house'}-{sgn(c[0])}{sgz(c[1])}"
            hid, n = base, 1
            while hid in seen:
                n += 1
                hid = f'{base}-{n}'
            h['id'] = hid
        seen.add(h['id'])
        h['footprint'] = r2(h['footprint'])
        h['at'] = [round(v, 2) for v in centroid(h['footprint'])]

    if not a.first_only:
        approaches = shape_layout(town)

    # cameras (heights are above the ground under the eye and the target; grey.py and the
    # renders put them on the ground)
    cams = [
        dict(name='street', eye=[3.2, 1.7, -8.0], look=[8.0, 3.2, 50.0], mm=28, above_ground=True,
             note='1.7 m over the main street by the market, down the street to the cantina 58 m away; the market on the right'),
        dict(name='town', eye=[WRECK[0] + 900 * math.sin(math.radians(152)), 120.0, WRECK[1] + 900 * math.cos(math.radians(152))],
             look=[WRECK[0] + 40, 0.0, WRECK[1] - 60], mm=35, above_ground=True,
             note='from a rise 120 m up, 900 m south-south-east of the wreck, the first district in front'),
    ]
    for c in cams:
        c['eye'] = [round(v, 2) for v in c['eye']]
        c['look'] = [round(v, 2) for v in c['look']]

    plan = dict(
        about='Mos Eisley, Tatooine: the map. Metres, x east, z north, from the middle of the first district. '
              'In USD and Houdini (x, y, z) = (east, up, -north). Footprints counter-clockwise seen from above (x east, z north). '
              'A door or window edge i runs from footprint[i] to footprint[i+1]; at is metres from footprint[i]. '
              'height: ground to the highest point; eaves: ground to the wall top (parapet included).',
        origin=dict(region=[REGION[0] + (0 - WRECK[0]), REGION[1] + (0 - WRECK[1])],
                    note='the wreck, the middle of the town, is 1,600 m west and 2,600 m north of the region centre (manager); this is where (0, 0) lies in the region'),
        ground=dict(stand_in='a plane that falls 1 in 200 towards the north-west, with sand relief, until tat-land makes the valley',
                    fall=[-0.005 * 0.7071, -0.005 * 0.7071]),
        first_district=dict(box=list(FIRST)),
        wreck=dict(centre=list(WRECK), size=[95.0, 28.0, 24.0], facing=35.0, source='ours'),
        sources={
            'town across': '1.2 km, film as seen (A New Hope 1977, the overlook)',
            'bays': '24, film as seen; not the 362 of the old maps (Legends)',
            'storey': '3.0 to 3.4 m, film as seen in Ajim beside a 1.83 m stormtrooper; ours',
            'streets': '5 to 12 m, film as seen (the checkpoint street about 6 m); ours',
            'bay 94': '50 m across, 6 m deep: ours from the film set; fits the Millennium Falcon, 34.75 m (Databank)',
            'cantina': 'about 33 x 22 m with the dome 17 m across and 9.8 m high: film as seen (front, dome, wing), ours for numbers',
            'inn, houses, walls, towers': 'ours, after Ajim and the Special Edition',
        },
        streets=town.streets, squares=town.squares, houses=town.houses, bays=town.bays, places=town.places, cameras=cams,
    )
    if not a.first_only:
        plan['approaches'] = approaches
    os.makedirs(a.out, exist_ok=True)
    tmp = os.path.join(a.out, 'plan.json.new')
    with open(tmp, 'w') as f:
        json.dump(plan, f, separators=(',', ':'))
    os.replace(tmp, os.path.join(a.out, 'plan.json'))
    nf = sum(1 for h in town.houses if h['district'] == 'first')
    print(f"plan.json: {len(town.streets)} streets, {len(town.houses)} houses ({nf} in the first district, "
          f"{sum(1 for h in town.houses if h['use'] == 'wall')} walls), {len(town.bays)} bays, {len(town.places)} places")


if __name__ == '__main__':
    main()
