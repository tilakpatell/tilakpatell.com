# The second Death Star's geometry, from its shape (shape.py), in plain numpy:
# build.py turns what this writes into Blender meshes. glTF's frame, R = 10.
#
#   python geometry.py <out.npz> <level: hq | std | lo>
#
# Four parts, one material each (one draw each in the galaxy):
#   hull   the finished plating (smooth, equirect UVs), the dish: its bowl, lip,
#          ribs, conduits, lenses and focusing spire (flat, the rim-plane
#          projection's UVs, so maps.py paints them in place)
#   frame  everything structural in the tiled gunmetal: the skin's broken edge
#          (SKIN thick) and underside, the sub-skin terrace, the girder lattice,
#          the main frames, the deck slabs and bulkheads, the basin's rim wall,
#          the trench's floor, the shaft's rings, the reactor's cage
#   lit    the tiled facades of tiny lit windows: every storey between decks,
#          the inner wall that closes the decks, the trench's walls, the shaft
#   core   the reactor, glowing at the bottom of its shaft
# Faces are wound outward (each quad is turned to the normal it is given), UVs
# are glTF's (v down).
import math, os, sys
import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import shape  # noqa: E402

R = shape.R
LEVELS = {
    # cell factor, girder spacing (cells), deck step mult, deck segment (deg), dish (theta, s), extras
    'hq': dict(k=1, girder=3, deck=1, seg=1.5, dish=(96, 22), minor=True, inner=2, margin=5, shaft=24),
    'std': dict(k=2, girder=3, deck=1, seg=3.0, dish=(64, 14), minor=True, inner=2, margin=3, shaft=16),
    'lo': dict(k=4, girder=2, deck=2, seg=6.0, dish=(40, 8), minor=False, inner=1, margin=2, shaft=12),
}


class Part:
    def __init__(self, name):
        self.name = name
        self.v = []
        self.f = []
        self.uv = []
        self.smooth = []

    def poly(self, pts, uvs, normal=None, smooth=False):
        """A face of new vertices, turned so it faces `normal` (if given)."""
        pts = [np.asarray(p, float) for p in pts]
        uvs = list(uvs)
        if normal is not None:
            n = np.cross(pts[1] - pts[0], pts[2] - pts[0])
            if len(pts) == 4:
                n = n + np.cross(pts[2] - pts[0], pts[3] - pts[0])
            if np.dot(n, normal) < 0:
                pts = pts[::-1]
                uvs = uvs[::-1]
        base = len(self.v)
        self.v.extend(pts)
        self.f.append(tuple(range(base, base + len(pts))))
        self.uv.append(uvs)
        self.smooth.append(smooth)

    def box(self, corners, span=2.0, caps=True):
        """A box from its 8 corners (0-3 one end, 4-7 the other, same order), its
        four long faces and both ends; tiled UVs, `span` units a tile."""
        c = [np.asarray(p, float) for p in corners]
        mid = sum(c) / 8
        length = np.linalg.norm((c[4] + c[5] + c[6] + c[7]) / 4 - (c[0] + c[1] + c[2] + c[3]) / 4)
        for a, b in ((0, 1), (1, 2), (2, 3), (3, 0)):
            q = [c[a], c[b], c[b + 4], c[a + 4]]
            w = np.linalg.norm(c[b] - c[a])
            fm = sum(q) / 4
            self.poly(q, [(0, 0), (w / span, 0), (w / span, length / span), (0, length / span)], normal=fm - mid)
        for e in (((0, 1, 2, 3), (4, 5, 6, 7)) if caps else ()):
            q = [c[i] for i in e]
            fm = sum(q) / 4
            w = np.linalg.norm(c[e[1]] - c[e[0]])
            h = np.linalg.norm(c[e[3]] - c[e[0]])
            self.poly(q, [(0, 0), (w / span, 0), (w / span, h / span), (0, h / span)], normal=fm - mid)

    def arrays(self):
        V = np.array(self.v, np.float32) if self.v else np.zeros((0, 3), np.float32)
        counts = np.array([len(f) for f in self.f], np.int32)
        idx = np.concatenate([np.array(f, np.int32) for f in self.f]) if self.f else np.zeros(0, np.int32)
        uv = np.array([u for us in self.uv for u in us], np.float32) if self.uv else np.zeros((0, 2), np.float32)
        return dict(v=V, counts=counts, idx=idx, uv=uv, smooth=np.array(self.smooth, bool))


def sph(r, lat, lon):
    return r * shape.dir_of(lat, lon)


def patch_uv(q, r, span=2.0):
    """Metric UVs (east, north) on a sphere patch, its longitudes unwrapped
    from its first corner, so no face straddles the seam."""
    lat, lon = shape.latlon(np.array(q))
    lon = lon[0] + np.mod(lon - lon[0] + math.pi, 2 * math.pi) - math.pi
    cl = math.cos(float(np.mean(lat)))
    return [(float(r * cl * lo / span), float(-r * la / span)) for la, lo in zip(lat, lon)]


def equirect(p):
    lat, lon = shape.latlon(p)
    return (0.5 + lon / (2 * math.pi), 0.5 - lat / math.pi)


def build(level='hq', seed=1983):
    L = LEVELS[level]
    k = L['k']
    m = shape.masks(seed)
    rng = np.random.default_rng(seed + 7)
    c = math.radians(shape.CELL * k)
    nlat, nlon = shape.NLAT // k, shape.NLON // k
    hull_m = shape.coarsen(m['hull'] | m['dish'], k)
    sub_m = shape.coarsen(m['sub'], k) & ~hull_m
    gap_m = ~hull_m
    region = shape._dilate(gap_m, L['margin'])  # the basin: the open and a margin under the finished edge
    hull, frame, lit, core = Part('hull'), Part('frame'), Part('lit'), Part('core')
    th, td, skin = shape.TRENCH_HALF, shape.TRENCH_DEPTH, shape.SKIN
    d = shape.DISH_DIR
    rho_o = shape.DISH_RHO + shape.DISH_LIP

    # ── the finished plating: a grid of cells, its vertices snapped round the dish ──
    lines = [-math.pi / 2 + i * c for i in range(nlat + 1)]
    e = nlat // 2
    VL = lines[:e] + [-th, th] + lines[e + 1:]
    row_v = lambda i: (i, i + 1) if i < e else (i + 1, i + 2)
    lons = -math.pi + np.arange(nlon + 1) * c
    grid = np.zeros((len(VL), nlon + 1, 3))
    inside = np.zeros((len(VL), nlon + 1), bool)
    for a, lat in enumerate(VL):
        P = shape.dir_of(np.full(nlon + 1, lat), lons)
        cosang = P @ d
        ang = np.arccos(np.clip(cosang, -1, 1))
        t = P - cosang[:, None] * d
        tn = np.linalg.norm(t, axis=1, keepdims=True)
        snapped = np.cos(rho_o) * d + np.sin(rho_o) * t / np.maximum(tn, 1e-9)
        ins = ang < rho_o
        P = np.where(ins[:, None], snapped, P)
        grid[a] = P
        inside[a] = ins
    gU = np.zeros((len(VL), nlon + 1))
    gV = np.zeros((len(VL), nlon + 1))
    for a in range(len(VL)):
        lat_, lon_ = shape.latlon(grid[a])
        gU[a] = np.where(inside[a], 0.5 + lon_ / (2 * math.pi), np.arange(nlon + 1) / nlon)
        gV[a] = 0.5 - lat_ / math.pi
    hv = {}

    def hvert(a, j):
        key = (a, j % nlon) if not inside[a, j] else (a, j)
        if a in (0, len(VL) - 1):
            key = (a, 0)
        if key not in hv:
            hv[key] = len(hull.v)
            hull.v.append(grid[a, j] * R)
        return hv[key]

    present = np.zeros((nlat, nlon), bool)
    for i in range(nlat):
        a, b = row_v(i)
        for j in range(nlon):
            if not hull_m[i, j] or (inside[a, j] and inside[a, j + 1] and inside[b, j] and inside[b, j + 1]):
                continue
            present[i, j] = True
            if i == 0:
                hull.f.append((hvert(a, 0), hvert(b, j + 1), hvert(b, j)))
                hull.uv.append([((j + 0.5) / nlon, 1.0), (gU[b, j + 1], gV[b, j + 1]), (gU[b, j], gV[b, j])])
            elif i == nlat - 1:
                hull.f.append((hvert(a, j), hvert(a, j + 1), hvert(b, 0)))
                hull.uv.append([(gU[a, j], gV[a, j]), (gU[a, j + 1], gV[a, j + 1]), ((j + 0.5) / nlon, 0.0)])
            else:
                hull.f.append((hvert(a, j), hvert(a, j + 1), hvert(b, j + 1), hvert(b, j)))
                hull.uv.append([(gU[a, j], gV[a, j]), (gU[a, j + 1], gV[a, j + 1]), (gU[b, j + 1], gV[b, j + 1]), (gU[b, j], gV[b, j])])
            hull.smooth.append(True)
    near_dish = np.zeros((nlat, nlon), bool)
    for i in range(nlat):
        a, b = row_v(i)
        near_dish[i] = inside[a, :-1] | inside[a, 1:] | inside[b, :-1] | inside[b, 1:]

    def corner(i, j, top):
        a, b = row_v(i)
        return grid[b if top else a, j % (nlon + 1)]

    # the skin's broken edge, SKIN thick; its underside over the basin
    def edge_walls(mask, other, r_top, r_bot):
        for i in range(nlat):
            for j in range(nlon):
                if not mask[i, j]:
                    continue
                sides = []
                if i > 0 and i != e and not (mask[i - 1, j] or other[i - 1, j]):
                    sides.append((corner(i, j, False), corner(i, j + 1, False), -1))
                if i < nlat - 1 and i != e - 1 and not (mask[i + 1, j] or other[i + 1, j]):
                    sides.append((corner(i, j, True), corner(i, j + 1, True), 1))
                jl, jr = (j - 1) % nlon, (j + 1) % nlon
                if not (mask[i, jl] or other[i, jl]) and not near_dish[i, jl]:
                    sides.append((corner(i, j, False), corner(i, j, True), -2))
                if not (mask[i, jr] or other[i, jr]) and not near_dish[i, jr]:
                    sides.append((corner(i, j + 1, False), corner(i, j + 1, True), 2))
                cen = (corner(i, j, False) + corner(i, j + 1, True)) / 2
                for p0, p1, _ in sides:
                    q = [p0 * r_top, p1 * r_top, p1 * r_bot, p0 * r_bot]
                    w = np.linalg.norm(p1 - p0) * r_top
                    out_n = (p0 + p1) / 2 - cen
                    frame.poly(q, [(0, 0), (w / 2, 0), (w / 2, (r_top - r_bot) / 2), (0, (r_top - r_bot) / 2)], normal=out_n)

    none = np.zeros_like(present)
    edge_walls(present, none | near_dish, R, R - skin)
    for i in range(nlat):
        for j in range(nlon):
            if present[i, j] and region[i, j]:
                q = [corner(i, j, False), corner(i, j + 1, False), corner(i, j + 1, True), corner(i, j, True)]
                frame.poly([p * (R - skin) for p in q], patch_uv(q, R - skin), normal=-sum(q))
    # the sub-skin terrace: its top, underside and edges
    r0, r1 = R - shape.SUB[0], R - shape.SUB[1]
    for i in range(nlat):
        for j in range(nlon):
            if sub_m[i, j]:
                q = [corner(i, j, False), corner(i, j + 1, False), corner(i, j + 1, True), corner(i, j, True)]
                frame.poly([p * r0 for p in q], patch_uv(q, r0), normal=sum(q))
                frame.poly([p * r1 for p in q], patch_uv(q, r1), normal=-sum(q))
    edge_walls(sub_m, present | near_dish, r0, r1)
    # the basin's rim wall: closes the open under the finished plating
    for i in range(nlat):
        for j in range(nlon):
            if not region[i, j]:
                continue
            for di, dj, top, jj in ((-1, 0, False, None), (1, 0, True, None), (0, -1, None, j), (0, 1, None, j + 1)):
                ii = i + di
                if ii < 0 or ii >= nlat or region[ii, (j + dj) % nlon]:
                    continue
                if top is None:
                    p0, p1 = corner(i, jj, False), corner(i, jj, True)
                else:
                    p0, p1 = corner(i, j, top), corner(i, j + 1, top)
                cen = (corner(i, j, False) + corner(i, j + 1, True)) / 2
                q = [p0 * (R - skin), p1 * (R - skin), p1 * shape.CORE_WALL, p0 * shape.CORE_WALL]
                frame.poly(q, [(0, 0), (1, 0), (1, 1.4), (0, 1.4)], normal=cen - (p0 + p1) / 2)

    # ── the girder lattice and the main frames, out in the open ──
    gs = L['girder']
    g_top, g_bot = R - shape.GIRDER[0], R - shape.GIRDER[1]
    gw = 0.035 if level != 'lo' else 0.05
    lat_c = -math.pi / 2 + (np.arange(nlat) + 0.5) * c
    lon_c = -math.pi + (np.arange(nlon) + 0.5) * c

    def beam(p0, p1, r_top, r_bot, width):
        """A beam from direction p0 to direction p1, r_top..r_bot deep, width wide
        (none across the reactor shaft's mouth)."""
        mid = (p0 + p1) / 2
        pm = mid / np.linalg.norm(mid) * r_top
        if pm @ shape.SHAFT_DIR > 0 and np.linalg.norm(pm - (pm @ shape.SHAFT_DIR) * shape.SHAFT_DIR) < shape.SHAFT_R + 0.3:
            return
        along = p1 - p0
        side = np.cross(mid, along)
        side /= np.linalg.norm(side)
        hw = width / 2
        ends = []
        for p in (p0, p1):
            ends += [p * r_top - side * hw, p * r_top + side * hw, p * r_bot + side * hw, p * r_bot - side * hw]
        frame.box(ends, caps=False)

    open_ = gap_m & ~sub_m
    for i in range(nlat):
        for j in range(nlon):
            if not open_[i, j]:
                continue
            if (j % gs == 0) and rng.random() < 0.86:
                beam(corner(i, j, False), corner(i, j, True), g_top, g_bot, gw)
            if (i % gs == 0) and rng.random() < 0.86:
                beam(corner(i, j, False), corner(i, j + 1, False), g_top, g_bot, gw)
            if level == 'hq' and (i % gs == 1) and (j % gs == 1) and rng.random() < 0.12:
                beam(corner(i, j, False), corner(i, j + 2, True), g_top + 0.01, g_bot + 0.03, gw * 0.7)
    f_top, f_bot = R - shape.FRAME[0], R - shape.FRAME[1]
    mer = [math.radians(15 * n + rng.uniform(-2.5, 2.5)) for n in range(24)]
    par = [math.radians(15 * n + rng.uniform(-2.0, 2.0)) for n in range(-5, 6) if n != 0]
    fw = 0.09 if level != 'lo' else 0.12
    for lam in mer:
        j = int((lam + math.pi) / c) % nlon
        for i in range(nlat):
            if gap_m[i, j]:
                beam(sph(1, lat_c[i] - c / 2, lam), sph(1, lat_c[i] + c / 2, lam), f_top, f_bot, fw)
    for phi in par:
        i = int((phi + math.pi / 2) / c)
        for j in range(nlon):
            if 0 <= i < nlat and gap_m[i, j]:
                beam(sph(1, phi, lon_c[j] - c / 2), sph(1, phi, lon_c[j] + c / 2), f_top + 0.05, f_bot + 0.2, fw)

    # ── the decks: storeys of slabs, lit facades between them, bulkheads ──
    sd = shape.SHAFT_DIR

    def shaft_hit(p, pad=0.08):
        t = p @ sd
        return t > 1.0 and np.linalg.norm(p - t * sd) < shape.SHAFT_R + pad

    step = shape.DECK_STEP * L['deck']
    thick = 0.035 if level != 'lo' else 0.05
    seg = math.radians(L['seg'])
    nseg = int(round(2 * math.pi / seg))
    ys = np.arange(-R + 0.4, R - 0.4, step) + step / 2
    rcw = shape.CORE_WALL
    lit_off = rng.uniform(0, 10, len(ys))
    for kd, y in enumerate(ys):
        # each run of segments its own outer edge and setback
        r_out_seg = np.full(nseg, np.nan)
        setback = np.zeros(nseg)
        s = 0
        while s < nseg:
            run = int(rng.integers(2, 7))
            ro = R - 0.32 - rng.choice([0, 0, 0, 0.1, 0.22, 0.4, 0.7])
            sb = rng.choice([0.05, 0.07, 0.1, 0.14])
            r_out_seg[s:s + run] = ro
            setback[s:s + run] = sb
            s += run
        on = np.zeros(nseg, bool)
        for s in range(nseg):
            lam = -math.pi + (s + 0.5) * seg
            ro = r_out_seg[s]
            if abs(y) >= ro:
                continue
            phi = math.asin(y / ro)
            i = int((phi + math.pi / 2) / c)
            j = int((lam + math.pi) / c) % nlon
            on[s] = 0 <= i < nlat and region[i, j] and rng.random() < 0.96
        for s in range(nseg):
            if not on[s]:
                continue
            lam0 = -math.pi + s * seg
            lam1 = lam0 + seg
            ro = r_out_seg[s]
            ho = math.sqrt(max(ro * ro - y * y, 0))
            hi_ = math.sqrt(max(rcw * rcw - y * y, 0)) if abs(y) < rcw - 0.05 else 0.35 * ho
            pieces = 4 if abs(math.degrees(lam0) - 96) < 10 and level != 'lo' else 1
            u0, u1 = math.sin(lam0), math.sin(lam1)
            w0, w1 = math.cos(lam0), math.cos(lam1)
            for pc in range(pieces):
                ra = hi_ + (ho - hi_) * pc / pieces
                rb = hi_ + (ho - hi_) * (pc + 1) / pieces
                mid = np.array([(ra + rb) / 2 * math.sin((lam0 + lam1) / 2), y, (ra + rb) / 2 * math.cos((lam0 + lam1) / 2)])
                if shaft_hit(mid / np.linalg.norm(mid) * np.linalg.norm(mid)):
                    continue
                for yy, nrm in ((y + thick / 2, 1), (y - thick / 2, -1)):
                    q = [(ra * u0, yy, ra * w0), (ra * u1, yy, ra * w1), (rb * u1, yy, rb * w1), (rb * u0, yy, rb * w0)]
                    frame.poly(q, [(p[0] / 2, p[2] / 2) for p in q], normal=(0, nrm, 0))
            # the slab's outer edge
            q = [(ho * u0, y - thick / 2, ho * w0), (ho * u1, y - thick / 2, ho * w1), (ho * u1, y + thick / 2, ho * w1), (ho * u0, y + thick / 2, ho * w0)]
            arc = ho * seg
            frame.poly(q, [(0, 0), (arc / 2, 0), (arc / 2, thick / 2), (0, thick / 2)], normal=(math.sin((lam0 + lam1) / 2), 0, math.cos((lam0 + lam1) / 2)))
            # the storey above it: its lit facade, set back
            if kd + 1 < len(ys):
                yb, yt = y + thick / 2, ys[kd + 1] - thick / 2
                hf = ho - setback[s]
                pf = np.array([hf * math.sin((lam0 + lam1) / 2), (yb + yt) / 2, hf * math.cos((lam0 + lam1) / 2)])
                if not shaft_hit(pf):
                    q = [(hf * u0, yb, hf * w0), (hf * u1, yb, hf * w1), (hf * u1, yt, hf * w1), (hf * u0, yt, hf * w0)]
                    ua = hf * lam0 + lit_off[kd]
                    lit.poly(q, [(ua, -yb), (ua + hf * seg, -yb), (ua + hf * seg, -yt), (ua, -yt)], normal=(pf[0], 0, pf[2]))
                # bulkheads where a run starts or ends, and every few segments
                for edge_lam, nb in ((lam0, s - 1), (lam1, s + 1)):
                    nb %= nseg
                    if on[nb] and r_out_seg[nb] == ro and (s % 4 != 0 or edge_lam == lam1):
                        continue
                    sn, cs = math.sin(edge_lam), math.cos(edge_lam)
                    q = [(hi_ * sn, yb, hi_ * cs), (hf * sn, yb, hf * cs), (hf * sn, yt, hf * cs), (hi_ * sn, yt, hi_ * cs)]
                    pm = np.array([(hi_ + hf) / 2 * sn, (yb + yt) / 2, (hi_ + hf) / 2 * cs])
                    if shaft_hit(pm):
                        continue
                    side = 1 if edge_lam == lam0 else -1
                    tang = np.array([cs, 0, -sn]) * side
                    frame.poly(q, [(hi_ / 2, yb / 2), (hf / 2, yb / 2), (hf / 2, yt / 2), (hi_ / 2, yt / 2)], normal=tang)
                # an inner facade where there is no inner wall behind (the high decks)
                if abs(y) >= rcw - 0.05:
                    q = [(hi_ * u0, yb, hi_ * w0), (hi_ * u1, yb, hi_ * w1), (hi_ * u1, yt, hi_ * w1), (hi_ * u0, yt, hi_ * w0)]
                    lit.poly(q, [(hi_ * lam0, -yb), (hi_ * lam1, -yb), (hi_ * lam1, -yt), (hi_ * lam0, -yt)], normal=(math.sin(lam0 + seg / 2), 0, math.cos(lam0 + seg / 2)))

    # ── the inner wall, lit, that closes the decks ──
    ki = L['inner']
    for i in range(0, nlat, ki):
        for j in range(0, nlon, ki):
            if not region[i:i + ki, j:j + ki].any():
                continue
            la0, la1 = lat_c[i] - c / 2, lat_c[min(i + ki - 1, nlat - 1)] + c / 2
            lo0, lo1 = lon_c[j] - c / 2, lon_c[min(j + ki - 1, nlon - 1)] + c / 2
            pm = sph(rcw, (la0 + la1) / 2, (lo0 + lo1) / 2)
            if np.arccos(np.clip(pm @ sd / rcw, -1, 1)) < math.asin((shape.SHAFT_R + 0.1) / rcw):
                continue
            q = [sph(rcw, la0, lo0), sph(rcw, la0, lo1), sph(rcw, la1, lo1), sph(rcw, la1, lo0)]
            cl = math.cos((la0 + la1) / 2)
            lit.poly(q, [(rcw * cl * lo0, -q[0][1]), (rcw * cl * lo1, -q[1][1]), (rcw * cl * lo1, -q[2][1]), (rcw * cl * lo0, -q[3][1])], normal=pm)

    # ── the trench: lit walls, a dark floor ──
    for j in range(nlon):
        lo0, lo1 = lons[j], lons[j + 1]
        arc = R * math.cos(th) * c
        for side in (-1, 1):
            p0, p1 = sph(1, side * th, lo0), sph(1, side * th, lo1)
            q = [p0 * R, p1 * R, p1 * (R - td), p0 * (R - td)]
            ua = R * math.cos(th) * lo0
            lit.poly(q, [(ua, 0.31), (ua + arc, 0.31), (ua + arc, 0.31 + td), (ua, 0.31 + td)], normal=np.array([0, -side, 0]))
        q = [sph(R - td, -th, lo0), sph(R - td, -th, lo1), sph(R - td, th, lo1), sph(R - td, th, lo0)]
        frame.poly(q, [(R * lo0 / 2, 0), (R * lo1 / 2, 0), (R * lo1 / 2, 0.08), (R * lo0 / 2, 0.08)], normal=sum(q))
        frame.poly([p * (R - td - 0.03) / (R - td) for p in q], [(0, 0), (1, 0), (1, 0.1), (0, 0.1)], normal=-sum(q))

    dish(hull, L)
    reactor(frame, lit, core, L)
    return {p.name: p.arrays() for p in (hull, frame, lit, core)}


def dish(hull, L):
    """The superlaser's bowl, lip, ribs, conduits, lenses and spire, on the hull's maps."""
    e1, e2, d = shape.dish_frame()
    rho, lip = shape.DISH_RHO, shape.DISH_LIP
    a = R * math.sin(rho)
    zr = R * math.cos(rho)
    depth = 0.62
    NT, NS = L['dish']

    def bowl(s, t, up=0.0):
        z = zr - depth * (1 - s * s) + up
        return e1 * (a * s * math.cos(t)) + e2 * (a * s * math.sin(t)) + d * z

    def uvp(s, t):
        q = e1 * (a * s * math.cos(t)) + e2 * (a * s * math.sin(t)) + d * zr
        return equirect(q)

    ts = [2 * math.pi * i / NT for i in range(NT + 1)]
    ss = [(i / NS) ** 0.85 for i in range(NS + 1)]
    for i in range(NS):
        for j in range(NT):
            s0, s1, t0, t1 = ss[i], ss[i + 1], ts[j], ts[j + 1]
            pts = [bowl(s0, t0), bowl(s0, t1), bowl(s1, t1), bowl(s1, t0)]
            uvs = [uvp(s0, t0), uvp(s0, t1), uvp(s1, t1), uvp(s1, t0)]
            if i == 0:
                pts, uvs = pts[1:], uvs[1:]
            hull.poly(pts, uvs, normal=d)
    # the lip: up from the bowl's rim, over a crest, down to the plating
    prof = [(rho, 0.0), (rho + 0.12 * lip, 0.055), (rho + 0.62 * lip, 0.055), (rho + lip, 0.0)]
    for j in range(NT):
        t0, t1 = ts[j], ts[j + 1]
        for (g0, h0), (g1, h1) in zip(prof[:-1], prof[1:]):
            def at(g, h, t):
                v = math.cos(g) * d + math.sin(g) * (math.cos(t) * e1 + math.sin(t) * e2)
                return v * (R + h), equirect(v)
            p00, u00 = at(g0, h0, t0)
            p01, u01 = at(g0, h0, t1)
            p11, u11 = at(g1, h1, t1)
            p10, u10 = at(g1, h1, t0)
            hull.poly([p00, p01, p11, p10], [u00, u01, u11, u10], normal=p00 + p11)
    # the ribs: eight major, sixteen minor, standing on the bowl
    def rib(t, s_from, s_to, width, height, n):
        for i in range(n):
            sa = s_from + (s_to - s_from) * i / n
            sb = s_from + (s_to - s_from) * (i + 1) / n
            dt_a = width / 2 / (a * sa)
            dt_b = width / 2 / (a * sb)
            ends = []
            for s_, dt in ((sa, dt_a), (sb, dt_b)):
                ends += [bowl(s_, t - dt, height), bowl(s_, t + dt, height), bowl(s_, t + dt, 0), bowl(s_, t - dt, 0)]
            box_on_bowl(hull, ends, uvp(sa, t), uvp(sb, t))

    for kk in range(8):
        rib(kk * math.pi / 4 - math.pi, 0.17, 0.975, 0.075, 0.075, 10 if NT > 40 else 5)
    if L['minor']:
        for kk in range(16):
            rib((kk + 0.5) * math.pi / 8 - math.pi, 0.3, 0.97, 0.03, 0.03, 6)
    # the conduits: rings standing on the bowl
    for sc in (0.33, 0.52, 0.74, 0.93):
        dw = 0.02 / a
        for j in range(NT):
            t0, t1 = ts[j], ts[j + 1]
            ends = [bowl(sc - dw, t0, 0.035), bowl(sc + dw, t0, 0.035), bowl(sc + dw, t0), bowl(sc - dw, t0),
                    bowl(sc - dw, t1, 0.035), bowl(sc + dw, t1, 0.035), bowl(sc + dw, t1), bowl(sc - dw, t1)]
            box_on_bowl(hull, ends, uvp(sc, t0), uvp(sc, t1), caps=False)
    # the eight tributary lenses, between the ribs
    for kk in range(8):
        t = (kk + 0.5) * 2 * math.pi / 8 - math.pi
        cyl_on_bowl(hull, bowl, uvp, a, 0.62, t, 0.10, 0.12, 12)
        cyl_on_bowl(hull, bowl, uvp, a, 0.62, t, 0.135, 0.05, 12)
    # the focusing spire at the middle, on its ring
    cyl_on_bowl(hull, bowl, uvp, a, 0.0, 0.0, 0.16, 0.26, 16, tip=0.44)
    for j in range(NT):
        t0, t1 = ts[j], ts[j + 1]
        dw = 0.025 / a
        ends = [bowl(0.115 - dw, t0, 0.06), bowl(0.115 + dw, t0, 0.06), bowl(0.115 + dw, t0), bowl(0.115 - dw, t0),
                bowl(0.115 - dw, t1, 0.06), bowl(0.115 + dw, t1, 0.06), bowl(0.115 + dw, t1), bowl(0.115 - dw, t1)]
        box_on_bowl(hull, ends, uvp(0.115, t0), uvp(0.115, t1), caps=False)


def box_on_bowl(part, c, uv_a, uv_b, caps=True):
    c = [np.asarray(p, float) for p in c]
    mid = sum(c) / 8
    faces = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
    if caps:
        faces += [(0, 1, 2, 3), (4, 5, 6, 7)]
    for f in faces:
        q = [c[i] for i in f]
        uvs = [uv_a if i < 4 else uv_b for i in f]
        part.poly(q, uvs, normal=sum(q) / 4 - mid)


def cyl_on_bowl(part, bowl, uvp, a, s, t, radius, height, n, tip=None):
    """A short cylinder standing on the bowl at (s, t), along the dish's axis."""
    e1, e2, d = shape.dish_frame()
    base = bowl(s, t)
    ring = []
    for i in range(n + 1):
        w = 2 * math.pi * i / n
        off = e1 * (radius * math.cos(w)) + e2 * (radius * math.sin(w))
        ring.append(off)
    uv = uvp(s, t)
    for i in range(n):
        q = [base + ring[i] - d * 0.05, base + ring[i + 1] - d * 0.05, base + ring[i + 1] + d * height, base + ring[i] + d * height]
        part.poly(q, [uv] * 4, normal=ring[i] + ring[i + 1])
        top = base + d * (tip if tip else height)
        part.poly([base + ring[i] + d * height, base + ring[i + 1] + d * height, top], [uv] * 3, normal=d)


def reactor(frame, lit, core, L):
    """The shaft from the open down to the reactor, and the reactor in its chamber."""
    sd = shape.SHAFT_DIR
    side = np.cross(sd, [0, 1, 0])
    side /= np.linalg.norm(side)
    upv = np.cross(side, sd)
    n = L['shaft']
    rs = shape.SHAFT_R
    t0, t1 = 2.3, R - 0.25
    for i in range(n):
        w0, w1 = 2 * math.pi * i / n, 2 * math.pi * (i + 1) / n
        o0 = side * math.cos(w0) + upv * math.sin(w0)
        o1 = side * math.cos(w1) + upv * math.sin(w1)
        q = [sd * t0 + o0 * rs, sd * t0 + o1 * rs, sd * t1 + o1 * rs, sd * t1 + o0 * rs]
        lit.poly(q, [(rs * w0, t0), (rs * w1, t0), (rs * w1, t1), (rs * w0, t1)], normal=-(o0 + o1))
        for tr in np.arange(t0 + 0.4, t1, 0.6):
            for face_n in (1, -1):
                q = [sd * tr + o0 * rs, sd * tr + o1 * rs, sd * tr + o1 * (rs - 0.07), sd * tr + o0 * (rs - 0.07)]
                frame.poly(q, [(0, 0), (0.1, 0), (0.1, 0.03), (0, 0.03)], normal=sd * face_n)
    # the chamber round the reactor (lit, facing in), open where the shaft comes in
    rc = 2.4
    nl, nm = 10, 2 * n
    for i in range(nl):
        for j in range(nm):
            la0, la1 = -math.pi / 2 + math.pi * i / nl, -math.pi / 2 + math.pi * (i + 1) / nl
            lo0, lo1 = -math.pi + 2 * math.pi * j / nm, -math.pi + 2 * math.pi * (j + 1) / nm
            pm = sph(1, (la0 + la1) / 2, (lo0 + lo1) / 2)
            if pm @ sd > math.cos(math.asin(rs / rc) + 0.05):
                continue
            q = [sph(rc, la0, lo0), sph(rc, la0, lo1), sph(rc, la1, lo1), sph(rc, la1, lo0)]
            lit.poly(q, [(lo0 * rc, la0 * rc), (lo1 * rc, la0 * rc), (lo1 * rc, la1 * rc), (lo0 * rc, la1 * rc)], normal=-pm)
    # the reactor: a glowing ball in a cage of three rings
    rr = shape.REACTOR_R
    nl, nm = 12, 24
    for i in range(nl):
        for j in range(nm):
            la0, la1 = -math.pi / 2 + math.pi * i / nl, -math.pi / 2 + math.pi * (i + 1) / nl
            lo0, lo1 = -math.pi + 2 * math.pi * j / nm, -math.pi + 2 * math.pi * (j + 1) / nm
            q = [sph(rr, la0, lo0), sph(rr, la0, lo1), sph(rr, la1, lo1), sph(rr, la1, lo0)]
            uv = [(j / nm, i / nl), ((j + 1) / nm, i / nl), ((j + 1) / nm, (i + 1) / nl), (j / nm, (i + 1) / nl)]
            if i == 0:
                q, uv = q[1:], uv[1:]
            elif i == nl - 1:
                q, uv = q[:3], uv[:3]
            core.poly(q, uv, normal=sph(1, (la0 + la1) / 2, (lo0 + lo1) / 2), smooth=True)
    for axis in (np.array([1.0, 0, 0]), np.array([0, 1.0, 0]), np.array([0, 0, 1.0])):
        u = np.cross(axis, [0.3, 0.5, 0.8])
        u /= np.linalg.norm(u)
        v = np.cross(axis, u)
        for i in range(32):
            w0, w1 = 2 * math.pi * i / 32, 2 * math.pi * (i + 1) / 32
            ends = []
            for w in (w0, w1):
                o = u * math.cos(w) + v * math.sin(w)
                ends += [o * (rr + 0.25) + axis * 0.06, o * (rr + 0.25) - axis * 0.06, o * (rr + 0.15) - axis * 0.06, o * (rr + 0.15) + axis * 0.06]
            frame.box(ends)


if __name__ == '__main__':
    import time
    out, level = sys.argv[1], sys.argv[2]
    t = time.time()
    parts = build(level)
    flat = {}
    for name, p in parts.items():
        for key, val in p.items():
            flat[f'{name}__{key}'] = val
        print(name, 'faces', len(p['counts']), 'tris', int((p['counts'] - 2).sum()))
    np.savez_compressed(out, **flat)
    print(f'{level}: {time.time() - t:.1f}s')
