"""Move the published town from one version of land/region to another without building it again.

    python reland.py --from v001 [--to v002] [--dry]

Needs pxr and numpy only (hython, or any python with usd-core), so it runs without a Houdini licence.

Everything in the town is in the plan frame: y is metres above the land at the plan origin (the datum,
ground.py). When tat-land publishes a new land/region, the ground under each piece moves by
G_to - G_from, where G = land - land at the origin. Each piece moves with it:

- a piece that stands on a footprint (a house, a landmark, a hero model in a house's place) keeps its
  footing under the lowest ground of its footprint: dy = min(G_to) - min(G_from) over the footprint;
- a bay keeps its pit floor under the ground at its centre;
- a prop, a fitting, a camera or a scale figure moves with the ground at its own point;
- a mesh in the plan frame (the street ground, the fittings' pipes) moves point by point.

What it writes:
- town/town.usd, town/hero.usda, town/street.usda in place (copies of the old ones in
  town/work/reland-<from>/ first), town.usd's customData naming the new land;
- town/fittings and town/ground/street as new versions (pointer and current.json moved).
"""
import argparse
import datetime
import json
import os
import shutil
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import ground  # noqa: E402

M = os.path.join(ground.MASTER, 'town')
POINT_PIECE = 0.5          # a prop or fitting: the ground at its point
NORMALS_FROM = 0.01        # a mesh that moved less than this keeps its own normals


def inside(px, pz, poly):
    """Even-odd test of points against a polygon [[x, z], ...]."""
    poly = np.asarray(poly, dtype=np.float64)
    res = np.zeros(px.shape, dtype=bool)
    j = len(poly) - 1
    for i in range(len(poly)):
        xi, zi = poly[i]
        xj, zj = poly[j]
        cross = ((zi > pz) != (zj > pz)) & (px < (xj - xi) * (pz - zi) / (zj - zi + 1e-12) + xi)
        res ^= cross
        j = i
    return res


def footprint_samples(poly, step=1.0):
    poly = np.asarray(poly, dtype=np.float64)
    lo, hi = poly.min(0), poly.max(0)
    xs = np.arange(lo[0], hi[0] + step * 0.5, step)
    zs = np.arange(lo[1], hi[1] + step * 0.5, step)
    X, Z = np.meshgrid(xs, zs)
    X, Z = X.ravel(), Z.ravel()
    m = inside(X, Z, poly)
    return np.concatenate([X[m], poly[:, 0]]), np.concatenate([Z[m], poly[:, 1]])


class Change:
    def __init__(self, plan, v_from, v_to):
        self.org = plan['origin']['region']
        self.a = ground.RegionLand(version=v_from)
        self.b = ground.RegionLand(version=v_to)
        o = (np.array([self.org[0]]), np.array([self.org[1]]))
        self.da = float(self.a.height(*o)[0])
        self.db = float(self.b.height(*o)[0])

    def g(self, land, datum, x, z):
        return land.height(np.asarray(x) + self.org[0], np.asarray(z) + self.org[1]) - datum

    def at(self, x, z):
        """The change of the ground at points (plan x, z north)."""
        return self.g(self.b, self.db, x, z) - self.g(self.a, self.da, x, z)

    def footprint(self, poly):
        x, z = footprint_samples(poly)
        return float(self.g(self.b, self.db, x, z).min() - self.g(self.a, self.da, x, z).min())

    def disc(self, cx, cz, r):
        t = np.linspace(0, 2 * np.pi, 13)[:-1]
        poly = np.stack([cx + r * np.cos(t), cz + r * np.sin(t)], 1)
        return self.footprint(poly)


def move_translates(layer, scope, dy_of, log):
    """Add dy to the translate of each child of scope (an Sdf layer path)."""
    from pxr import Gf, Sdf
    sp = layer.GetPrimAtPath(scope)
    if not sp:
        return []
    out = []
    with Sdf.ChangeBlock():
        for k in sp.nameChildren:
            at = k.attributes.get('xformOp:translate')
            if at is not None and at.default is not None:
                t = at.default
                dy = dy_of(k, t[0], -t[2])
                at.default = Gf.Vec3d(t[0], t[1] + dy, t[2])
                out.append(dy)
                continue
            at = k.attributes.get('xformOp:transform')
            if at is not None and at.default is not None:
                m = Gf.Matrix4d(at.default)
                t = m.ExtractTranslation()
                dy = dy_of(k, t[0], -t[2])
                m.SetTranslateOnly(Gf.Vec3d(t[0], t[1] + dy, t[2]))
                at.default = m
                out.append(dy)
                continue
            pts = k.attributes.get('points')
            if pts is not None and pts.default is not None:
                out.append(move_points(pts, Gf.Vec3d(0, 0, 0), change_at=dy_of.change.at))
    log.append(f'{scope}: {len(out)} moved' + (f', dy {min(out):+.3f} to {max(out):+.3f} m' if out else ''))
    return out


def move_points(attr, offset, change_at):
    from pxr import Vt
    p = np.array(attr.default, dtype=np.float64)
    x = p[:, 0] + offset[0]
    z = -(p[:, 2] + offset[2])
    d = change_at(x, z)
    p[:, 1] += d
    attr.default = Vt.Vec3fArray.FromNumpy(p.astype(np.float32))
    return float(np.max(np.abs(d))) if len(d) else 0.0


def recompute_normals(mesh_spec):
    """Vertex normals from the faces, where the mesh carries authored normals per point."""
    from pxr import Vt
    na = mesh_spec.attributes.get('normals')
    if na is None or na.default is None:
        return False
    pts = np.array(mesh_spec.attributes['points'].default, dtype=np.float64)
    counts = np.array(mesh_spec.attributes['faceVertexCounts'].default)
    idx = np.array(mesh_spec.attributes['faceVertexIndices'].default)
    if len(na.default) != len(pts):
        return False
    n = np.zeros_like(pts)
    start = 0
    for c in np.unique(counts):
        sel = np.where(counts == c)[0]
        starts = np.concatenate([[0], np.cumsum(counts)[:-1]])[sel]
        f = idx[starts[:, None] + np.arange(c)[None, :]]
        for k in range(1, c - 1):
            fn = np.cross(pts[f[:, k]] - pts[f[:, 0]], pts[f[:, k + 1]] - pts[f[:, 0]])
            for col in (0, k, k + 1):
                np.add.at(n, f[:, col], fn)
    del start
    n /= np.maximum(np.linalg.norm(n, axis=1, keepdims=True), 1e-12)
    old = np.array(na.default, dtype=np.float64)
    if np.mean(np.sum(old * n, 1)) < 0:      # keep the mesh's own winding
        n = -n
    na.default = Vt.Vec3fArray.FromNumpy(n.astype(np.float32))
    return True


def next_version(folder):
    cur = json.load(open(os.path.join(folder, 'current.json'), encoding='utf-8'))['version']
    return cur, f'v{int(cur[1:]) + 1:03d}'


def set_pointer(folder, name, ver, doc, layer_file):
    with open(os.path.join(folder, name), 'w', newline='\n', encoding='utf-8') as f:
        f.write('#usda 1.0\n(\n    doc = "%s: points at %s"\n    metersPerUnit = 1\n    upAxis = "Y"\n'
                '    subLayers = [@./%s/%s@]\n)\n' % (doc, ver, ver, layer_file))
    with open(os.path.join(folder, 'current.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': ver}, f)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--from', dest='v_from', required=True, help='the land/region version the town stands on now')
    ap.add_argument('--to', dest='v_to', default=None, help='default: the pointer\'s version')
    ap.add_argument('--dry', action='store_true')
    a = ap.parse_args()
    from pxr import Gf, Sdf
    plan = json.load(open(os.path.join(M, 'plan.json'), encoding='utf-8'))
    v_to = a.v_to or json.load(open(os.path.join(ground.LAND, 'current.json'), encoding='utf-8'))['version']
    ch = Change(plan, a.v_from, v_to)
    fps = {h['id'].replace('-', '_'): h['footprint'] for h in plan['houses'] if 'footprint' in h}
    bays = {b['id'].replace('-', '_'): b for b in plan.get('bays', [])}
    log = [f'land/region {a.v_from} -> {v_to}; datum {ch.da:.3f} -> {ch.db:.3f} m']

    town_path = os.path.join(M, 'town.usd')
    town = Sdf.Layer.FindOrOpen(town_path)
    tat = dict(town.GetPrimAtPath('/World/Town').customData.get('tat', {}))
    if tat.get('ground') != f'land/region {a.v_from}':
        sys.exit(f"town.usd stands on {tat.get('ground')!r}, not land/region {a.v_from}")

    def piece(spec, x, z):
        nm = spec.name
        rep = spec.customData.get('tat', {}).get('replaces') if spec.customData else None
        if nm in fps:
            return ch.footprint(fps[nm])
        if rep and rep in fps:
            return ch.footprint(fps[rep])
        b = bays.get(nm) or bays.get(rep or '') or bays.get(nm.replace('bay_', 'bay-'))
        if b is not None or nm.startswith('bay_'):
            return float(ch.at(np.array([x]), np.array([z]))[0])
        return ch.disc(x, z, POINT_PIECE)
    piece.change = ch

    def point(spec, x, z):
        return float(ch.at(np.array([x]), np.array([z]))[0])
    point.change = ch

    # 1. the town, the hero models and the street's props, in place
    hero = Sdf.Layer.FindOrOpen(os.path.join(M, 'hero.usda'))
    street = Sdf.Layer.FindOrOpen(os.path.join(M, 'street.usda'))
    moved = {}
    for s in ('Houses', 'Landmarks', 'Bays'):
        moved[s] = move_translates(town, f'/World/Town/{s}', piece, log)
    moved['Hero'] = move_translates(hero, '/World/Town/Hero', piece, log)
    for s in ('/World/Town/Props', '/World/Scale', '/World/Cameras'):
        moved[s] = move_translates(street, s, point, log)

    # 2. the fittings, a new version
    fdir = os.path.join(M, 'fittings')
    fcur, fnew = next_version(fdir)
    fit = Sdf.Layer.FindOrOpen(os.path.join(fdir, fcur, 'fittings.usdc'))
    moved['Fittings'] = move_translates(fit, '/World/Town/Fittings', point, log)

    # 3. the street ground, a new version, point by point
    gdir = os.path.join(M, 'ground', 'street')
    gcur, gnew = next_version(gdir)
    gl = Sdf.Layer.FindOrOpen(os.path.join(gdir, gcur, 'ground.usdc'))
    gp = gl.GetPrimAtPath('/World/Ground')
    for k in gp.nameChildren:
        t = k.attributes.get('xformOp:translate')
        off = t.default if t is not None and t.default is not None else Gf.Vec3d(0, 0, 0)
        if k.attributes.get('points') is not None:
            mx = move_points(k.attributes['points'], off, ch.at)
            nrm = mx > NORMALS_FROM and recompute_normals(k)
            log.append(f'ground {k.name}: {len(k.attributes["points"].default)} points, |dy| up to {mx:.3f} m'
                       + (', normals again' if nrm else ''))

    print('\n'.join(log))
    if a.dry:
        print('dry: nothing written')
        return

    # write: copies first
    keep = os.path.join(M, 'work', f'reland-{a.v_from}')
    os.makedirs(keep, exist_ok=True)
    for nm in ('town.usd', 'hero.usda', 'street.usda'):
        if not os.path.exists(os.path.join(keep, nm)):
            shutil.copy2(os.path.join(M, nm), os.path.join(keep, nm))
    org = ch.org
    tp = town.GetPrimAtPath('/World/Town')
    tat.update(ground=f'land/region {v_to}', datumY=ch.db, regionTranslate=Gf.Vec3d(org[0], ch.db, -org[1]),
               relanded=f'{a.v_from} -> {v_to} by reland.py')
    tp.customData['tat'] = tat
    tp.documentation = ('Mos Eisley in the plan frame (x east, z north from the middle of the first district; USD z = -north; '
                        f'y metres above the land at the plan origin). The plan origin lies at region ({org[0]}, {org[1]}), where '
                        f'land/region {v_to} stands {ch.db:.3f} m above the datum sphere: put a translate of '
                        f'({org[0]}, {ch.db:.3f}, {-org[1]}) on /World/Town to set it in the region. Ground: ground.py on land/region.')
    town.Save()
    hero.Save()
    street.Save()

    now = datetime.datetime.now(datetime.timezone.utc).strftime('%Y-%m-%dT%H:%M:%SZ')
    os.makedirs(os.path.join(fdir, fnew), exist_ok=True)
    fit.Export(os.path.join(fdir, fnew, 'fittings.usdc'))
    fm = json.load(open(os.path.join(fdir, fcur, 'meta.json'), encoding='utf-8'))
    fm.update(version=fnew, made=now, relanded=f'{fcur} moved from land/region {a.v_from} to {v_to} by reland.py')
    json.dump(fm, open(os.path.join(fdir, fnew, 'meta.json'), 'w', encoding='utf-8'), indent=1)
    set_pointer(fdir, 'fittings.usd', fnew, 'Mos Eisley fittings', 'fittings.usdc')

    os.makedirs(os.path.join(gdir, gnew), exist_ok=True)
    gl.Export(os.path.join(gdir, gnew, 'ground.usdc'))
    for nm in os.listdir(os.path.join(gdir, gcur)):
        if nm not in ('ground.usdc', 'meta.json'):
            shutil.copy2(os.path.join(gdir, gcur, nm), os.path.join(gdir, gnew, nm))
    gm = json.load(open(os.path.join(gdir, gcur, 'meta.json'), encoding='utf-8'))
    gm.update(version=gnew, made=now, regionTranslate=[org[0], round(ch.db, 3), -org[1]],
              heights=f'ground.py: land/region {v_to} plus the sand relief, metres above the land at the plan origin '
                      f'({ch.db:.3f} m over the datum sphere)',
              relanded=f'{gcur} moved point by point from land/region {a.v_from} to {v_to} by reland.py')
    json.dump(gm, open(os.path.join(gdir, gnew, 'meta.json'), 'w', encoding='utf-8'), indent=1)
    with open(os.path.join(gdir, 'street_ground.usd'), encoding='utf-8') as f:
        ptr = f.read()
    with open(os.path.join(gdir, 'street_ground.usd'), 'w', newline='\n', encoding='utf-8') as f:
        f.write(ptr.replace(gcur, gnew))
    with open(os.path.join(gdir, 'current.json'), 'w', encoding='utf-8') as f:
        json.dump({'version': gnew}, f)
    with open(os.path.join(keep, 'reland.log'), 'w', encoding='utf-8') as f:
        f.write(now + '\n' + '\n'.join(log) + f'\nfittings {fcur} -> {fnew}, street ground {gcur} -> {gnew}\n')
    print(f'written: town.usd, hero.usda, street.usda; fittings {fnew}; street ground {gnew}; copies in {keep}')


if __name__ == '__main__':
    main()
