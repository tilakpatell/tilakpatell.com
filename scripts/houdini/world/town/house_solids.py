"""The solids a Mos Eisley house is made of, in plain Python (no Houdini).

A house is built in its own frame: the origin at its footprint's centre at
street level, Houdini's axes (x east, y up, z = -north). Everything here is a
closed mesh with faces wound right-handed (outward by the right-hand rule);
make_houses.py reverses them for Houdini, which winds the other way.

    adds:  solids that are joined (blocks, domes, vaults, buttresses, steps)
    cuts:  solids taken out of a block (the room, the roof well, doors, windows)

Numbers marked `ours` are this lane's choice; the rest come with the plan.
"""
import math
import random

STOREY = 3.2            # m; film as seen in Ajim beside a 1.83 m stormtrooper: 3.0 to 3.4 (plan.json sources)
FLOOR = 0.15            # m; a threshold over the street (ours)
SLAB = 0.32             # m; roof slab of palm beams, rubble and lime (ours, after Djerba's menzel)
BURY = 0.35             # m; the wall's foot goes this far under the sand (ours)


def rng_for(seed, key):
    """Every random choice comes from the recipe's seed and the thing's name."""
    h = 2166136261
    for ch in f'{seed}:{key}':
        h = ((h ^ ord(ch)) * 16777619) & 0xFFFFFFFF
    return random.Random(h)


# ------------------------------------------------------------------ 2D, in plan coordinates (x east, z north)
def area(fp):
    return 0.5 * sum(fp[i][0] * fp[(i + 1) % len(fp)][1] - fp[(i + 1) % len(fp)][0] * fp[i][1] for i in range(len(fp)))


def centroid(fp):
    a = area(fp)
    cx = cz = 0.0
    for i in range(len(fp)):
        x0, z0 = fp[i]
        x1, z1 = fp[(i + 1) % len(fp)]
        c = x0 * z1 - x1 * z0
        cx += (x0 + x1) * c
        cz += (z0 + z1) * c
    return (cx / (6 * a), cz / (6 * a))


def edge_frame(fp, e):
    """(start, unit along, outward normal, length) of footprint edge e."""
    p0, p1 = fp[e], fp[(e + 1) % len(fp)]
    dx, dz = p1[0] - p0[0], p1[1] - p0[1]
    L = math.hypot(dx, dz)
    u = (dx / L, dz / L)
    return p0, u, (u[1], -u[0]), L


def offset(fp, d):
    """The footprint moved outward by d (inward when d < 0), mitred."""
    n = len(fp)
    ns = [edge_frame(fp, i)[2] for i in range(n)]
    out = []
    for i in range(n):
        a, b = ns[i - 1], ns[i]
        s = 1 + a[0] * b[0] + a[1] * b[1]
        m = ((a[0] + b[0]) / s, (a[1] + b[1]) / s) if s > 0.2 else b
        out.append((fp[i][0] + d * m[0], fp[i][1] + d * m[1]))
    return out


def min_width(fp):
    """Smallest width across a convex footprint (rotating calipers, roughly)."""
    best = 1e9
    for e in range(len(fp)):
        p0, u, n, _ = edge_frame(fp, e)
        depth = max(-((q[0] - p0[0]) * n[0] + (q[1] - p0[1]) * n[1]) for q in fp)
        best = min(best, depth)
    return best


def clip_half(fp, p, n):
    """Keep the part of the polygon where (q - p) . n >= 0 (Sutherland-Hodgman)."""
    out = []
    for i in range(len(fp)):
        a, b = fp[i], fp[(i + 1) % len(fp)]
        da = (a[0] - p[0]) * n[0] + (a[1] - p[1]) * n[1]
        db = (b[0] - p[0]) * n[0] + (b[1] - p[1]) * n[1]
        if da >= 0:
            out.append(a)
        if (da >= 0) != (db >= 0):
            t = da / (da - db)
            out.append((a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1])))
    return out


# ------------------------------------------------------------------ 3D solids (Houdini frame, right-handed faces)
class Solid:
    def __init__(self, tag):
        self.tag = tag
        self.pts = []
        self.faces = []

    def add(self, p):
        self.pts.append(tuple(float(v) for v in p))
        return len(self.pts) - 1

    def volume(self):
        v = 0.0
        for f in self.faces:
            a = self.pts[f[0]]
            for i in range(1, len(f) - 1):
                b, c = self.pts[f[i]], self.pts[f[i + 1]]
                v += (a[0] * (b[1] * c[2] - b[2] * c[1]) - a[1] * (b[0] * c[2] - b[2] * c[0]) + a[2] * (b[0] * c[1] - b[1] * c[0])) / 6
        return v

    def orient(self):
        """Faces outward: flip all when the signed volume is negative."""
        if self.volume() < 0:
            self.faces = [tuple(reversed(f)) for f in self.faces]
        return self


def H(x, y, z_north):
    return (x, y, -z_north)


def loft(tag, rings):
    """A closed solid through horizontal rings [(poly in local plan coords, y)], bottom to top."""
    s = Solid(tag)
    ids = [[s.add(H(x, y, z)) for x, z in poly] for poly, y in rings]
    n = len(rings[0][0])
    for r in range(len(rings) - 1):
        a, b = ids[r], ids[r + 1]
        for i in range(n):
            j = (i + 1) % n
            s.faces.append((a[i], a[j], b[j], b[i]))
    s.faces.append(tuple(reversed(ids[0])))
    s.faces.append(tuple(ids[-1]))
    return s.orient()


def extrude(tag, outline, origin, U, V, W, w0, w1):
    """A 2D outline [(u, v)] in the plane (origin, U, V), pushed along W from w0 to w1. Vectors are 3D."""
    s = Solid(tag)

    def at(u, v, w):
        return tuple(origin[k] + u * U[k] + v * V[k] + w * W[k] for k in range(3))
    a = [s.add(at(u, v, w0)) for u, v in outline]
    b = [s.add(at(u, v, w1)) for u, v in outline]
    n = len(outline)
    for i in range(n):
        j = (i + 1) % n
        s.faces.append((a[i], a[j], b[j], b[i]))
    s.faces.append(tuple(reversed(a)))
    s.faces.append(tuple(b))
    return s.orient()


def cap_dome(tag, centre, radius_base, y_base, rise, rings=16, segs=48, sink=0.3):
    """A spherical cap: base circle radius_base at y_base, top at y_base + rise; closed by a disc
    `sink` below the base so it joins the roof."""
    a, h = radius_base, rise
    r = (a * a + h * h) / (2 * h)
    cy = y_base + h - r
    phi0 = math.asin(max(-1.0, min(1.0, (y_base - cy) / r)))
    s = Solid(tag)
    cx, cz = centre
    ids = []
    bottom = [s.add(H(cx + a * math.cos(2 * math.pi * k / segs), y_base - sink, cz + a * math.sin(2 * math.pi * k / segs))) for k in range(segs)]
    ids.append(bottom)
    for i in range(rings):
        phi = phi0 + (math.pi / 2 - phi0) * i / rings
        rr, yy = r * math.cos(phi), cy + r * math.sin(phi)
        ids.append([s.add(H(cx + rr * math.cos(2 * math.pi * k / segs), yy, cz + rr * math.sin(2 * math.pi * k / segs))) for k in range(segs)])
    top = s.add(H(cx, y_base + h, cz))
    for r_ in range(len(ids) - 1):
        A, B = ids[r_], ids[r_ + 1]
        for k in range(segs):
            j = (k + 1) % segs
            s.faces.append((A[k], A[j], B[j], B[k]))
    last = ids[-1]
    for k in range(segs):
        s.faces.append((last[k], last[(k + 1) % segs], top))
    s.faces.append(tuple(reversed(bottom)))
    return s.orient()


# ------------------------------------------------------------------ one house
def house_parts(h, seed=1977):
    """(adds, blocks, meta) for one plan house. blocks: [(block solid, [cuts])] -- each block has its own
    cuts taken out before everything is joined; adds are joined after. meta carries what the look needs:
    the openings, the tone, the parapet line, the frame. All in the house's local frame."""
    rng = rng_for(seed, h['id'])
    fp_w = [tuple(p) for p in h['footprint']]
    if area(fp_w) < 0:
        fp_w = fp_w[::-1]
    c = centroid(fp_w)
    fp = [(x - c[0], z - c[1]) for x, z in fp_w]
    n = len(fp)
    round_plan = n >= 12
    eaves = float(h.get('eaves', h['height']))
    top = float(h['height'])
    roof = h['roof']
    use = h.get('use', 'home')
    wear = float(h.get('wear', 0.5))
    lean = math.radians(rng.uniform(1.0, 3.0))           # 1 to 3 degrees inward (the brief, after Ajim)
    t = rng.uniform(0.5, 0.8)                            # wall 0.5 to 0.8 m (the brief)
    if use == 'wall':
        t = min(t, min_width(fp) / 2)
    tl = math.tan(lean)
    parapet = 0.0 if roof in ('vault',) or round_plan else rng.uniform(0.35, 0.8) if roof == 'flat' else rng.uniform(0.25, 0.45)
    roof_y = eaves - parapet                             # top of the roof slab
    blocks, adds = [], []
    mw = min_width(fp)

    def block(poly, y0, y1, tag, with_room=True, par=parapet):
        """A walled block from y0 to y1 with its lean, its room and its roof well."""
        bot = offset(poly, (BURY + max(0.0, -y0)) * tl)
        top_ = offset(poly, -(y1 - y0) * tl)
        solid = loft(tag, [(bot, y0 - BURY), (offset(poly, 0.0), y0), (top_, y1)])
        cuts = []
        inner_w = min_width(poly) - 2 * (t + y1 * tl)
        if with_room and inner_w > 1.2 and use != 'wall':
            room = offset(poly, -(t + 0.02 + y1 * tl * 0.5))
            room_top = (y1 - par) - SLAB
            if room_top > y0 + FLOOR + 1.9:
                cuts.append(loft('room', [(room, y0 + FLOOR), (room, room_top)]))
            if par > 0.05:
                well = offset(poly, -((y1 * tl) + rng.uniform(0.22, 0.32)))
                if min_width(well) > 0.6:
                    cuts.append(loft('well', [(well, y1 - par), (well, y1 + 2.0)]))
        return solid, cuts

    meta = dict(id=h['id'], centre=c, footprint=fp, eaves=eaves, height=top, roof=roof, parapet=parapet, lean_deg=math.degrees(lean),
                wall=t, wear=wear, use=use, openings=[], round=round_plan)

    if roof == 'terrace':
        lower = eaves
        b0, c0 = block(fp, 0.0, lower, 'block')
        # the upper room covers the back part (away from the street edge, the edge with the door)
        fe = h['doors'][0]['edge'] if h.get('doors') else 0
        p0, u, nn, L = edge_frame(fp, fe)
        depth = mw
        back = clip_half(fp, (p0[0] - nn[0] * depth * rng.uniform(0.4, 0.55), p0[1] - nn[1] * depth * rng.uniform(0.4, 0.55)), (-nn[0], -nn[1]))
        back = offset(back, -(lower * tl + 0.05))
        blocks.append((b0, c0))
        if len(back) >= 3 and min_width(back) > 2.0:
            b1, c1 = block(back, lower - parapet - 0.1, top, 'upper', par=rng.uniform(0.3, 0.6))
            blocks.append((b1, c1))
    else:
        blocks.append(block(fp, 0.0, eaves, 'block'))

    if roof == 'dome':
        rise = max(0.6, top - roof_y)
        if round_plan:
            rad = min_width(fp) / 2 - eaves * tl - 0.03
            adds.append(cap_dome('dome', (0.0, 0.0), rad, eaves, max(0.6, top - eaves), rings=24, segs=max(48, n * 4), sink=0.4))
        else:
            d = min(9.0, max(4.0, mw - 2 * (roof_y * tl + 0.35)))   # 4 to 9 m across (the brief)
            d = min(d, mw - 2 * (roof_y * tl + 0.15))
            drum = rng.uniform(0.15, 0.4)
            ring = [(d / 2 * 1.03 * math.cos(2 * math.pi * k / 40), d / 2 * 1.03 * math.sin(2 * math.pi * k / 40)) for k in range(40)]
            adds.append(loft('drum', [(ring, roof_y - 0.3), (ring, roof_y + drum)]))
            adds.append(cap_dome('dome', (0.0, 0.0), d / 2, roof_y + drum, max(0.6, top - roof_y - drum), sink=0.3))
            meta['dome'] = d
    elif roof == 'vault':
        # spans the short way, its axis along the longest edge
        e = max(range(n), key=lambda i: edge_frame(fp, i)[3])
        p0, u, nn, L = edge_frame(fp, e)
        span = mw - 2 * (eaves * tl + 0.1)
        rise = max(0.4, top - eaves + 0.15)
        a = span / 2
        R = (a * a + rise * rise) / (2 * rise)
        th = math.asin(min(1.0, a / R))
        prof = [(-a, -0.25), (a, -0.25)] + [(R * math.sin(th - 2 * th * k / 24), R * math.cos(th - 2 * th * k / 24) - (R - rise)) for k in range(25)]
        o = (p0[0] - nn[0] * (mw / 2), p0[1] - nn[1] * (mw / 2))
        # outline in (across, up), extruded along the edge, inset from the end walls
        U3 = H(nn[0], 0, nn[1])
        V3 = (0.0, 1.0, 0.0)
        W3 = H(u[0], 0, u[1])
        org = H(o[0], eaves - 0.15, o[1])
        pts = [(x, y) for x, y in prof]
        # drop the duplicate base-corner points at the arch springing
        clean = [pts[0], pts[1]] + [q for q in pts[2:] if abs(q[1] + 0.25) > 1e-3]
        adds.append(extrude('vault', clean, org, U3, V3, W3, eaves * tl + 0.08, L - eaves * tl - 0.08))
        meta['vault'] = dict(edge=e, span=span, rise=rise)

    # buttresses: on long side walls of worn houses (after Djerba's mosques and menzels)
    if use != 'wall' and not round_plan:
        door_edges = {d['edge'] for d in h.get('doors', [])}
        for e in range(n):
            p0, u, nn, L = edge_frame(fp, e)
            if L < 5.5 or rng.random() > 0.25 + 0.5 * wear:
                continue
            taken = [(o['at'] - o['width'] / 2 - 0.5, o['at'] + o['width'] / 2 + 0.5) for o in h.get('doors', []) + h.get('windows', []) if o['edge'] == e]
            for _ in range(4):
                bw = rng.uniform(0.55, 0.9)
                at = rng.choice([rng.uniform(0.2, 0.9), rng.uniform(L - 0.9 - bw, L - bw - 0.2)]) if e not in door_edges else rng.uniform(0.4, L - bw - 0.4)
                if all(at + bw < a0 or at > a1 for a0, a1 in taken):
                    hb = eaves * rng.uniform(0.45, 0.8)
                    dep = rng.uniform(0.45, 0.85)
                    prof = [(-0.4, -BURY), (dep, -BURY), (0.12 * dep, hb), (-0.4, hb + 0.15)]
                    org = H(p0[0] + u[0] * at, 0.0, p0[1] + u[1] * at)
                    adds.append(extrude('buttress', prof, org, H(nn[0], 0, nn[1]), (0.0, 1.0, 0.0), H(u[0], 0, u[1]), 0.0, bw))
                    break

    # openings: doors and windows cut through the walls, with steps before the doors
    for kind, items in (('door', h.get('doors', [])), ('window', h.get('windows', []))):
        for o in items:
            e = o['edge'] % n
            p0, u, nn, L = edge_frame(fp, e)
            w = float(o['width'])
            if kind == 'door':
                y0, y1 = FLOOR, FLOOR + float(o['height'])
                dk = o.get('kind', 'arch')
            else:
                y0, y1 = float(o['sill']), float(o['sill']) + float(o['height'])
                dk = 'window'
            if y1 > eaves - 0.25 and kind == 'window':
                continue
            hw = w / 2
            outline = [(-hw, y0), (hw, y0)]
            if dk in ('arch', 'blast'):
                r = hw if dk == 'arch' else min(0.45, hw * 0.6)
                ys = y1 - r
                if dk == 'arch':
                    outline += [(hw * math.cos(math.pi * k / 16), ys + r * math.sin(math.pi * k / 16)) for k in range(0, 17)]
                else:
                    outline += [(hw - r + r * math.cos(math.pi / 2 * k / 6), ys + r * math.sin(math.pi / 2 * k / 6)) for k in range(0, 7)]
                    outline += [(-hw + r - r * math.sin(math.pi / 2 * k / 6), ys + r * math.cos(math.pi / 2 * k / 6)) for k in range(0, 7)]
                outline = [outline[0], outline[1]] + [q for q in outline[2:] if q[1] > y0 + 1e-4]
                # a window splays nothing; the outline must close back at (-hw, y0)
            else:
                outline += [(hw, y1), (-hw, y1)]
            at = float(o['at'])
            org = H(p0[0] + u[0] * at, 0.0, p0[1] + u[1] * at)
            U3, V3, W3 = H(u[0], 0, u[1]), (0.0, 1.0, 0.0), H(nn[0], 0, nn[1])
            cut = extrude(kind, outline, org, U3, V3, W3, 0.6, -(t + y1 * tl + 0.6))
            for b, cuts in blocks:
                cuts.append(cut)
            meta['openings'].append(dict(kind=kind, door=dk, centre=org, along=U3, out=W3, width=w, y0=y0, y1=y1, edge=e, at=at))
            if kind == 'door':
                sw = w + rng.uniform(0.3, 0.7)
                sd = rng.uniform(0.35, 0.6)
                adds.append(extrude('step', [(-sw / 2, -BURY), (sw / 2, -BURY), (sw / 2, FLOOR), (-sw / 2, FLOOR)], org, U3, V3, W3, -0.2, sd))
    meta['blocks'] = [b.tag for b, _ in blocks]
    return adds, blocks, meta
