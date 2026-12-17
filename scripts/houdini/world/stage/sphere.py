"""The land bent onto the planet, for every shot wider than 2 km (FINISH.md, 'The sphere').

    hython sphere.py STAGE.usda OUT.usdc

The stage's frame is the chart: azimuthal equidistant about the anchor (lat 33.6, lon 8.0), x east and
-z north in metres of arc, y the radial height above the 5,232.5 km datum. Bent, a point at arc distance
d and height y lies at (R + y) sin(d/R) out along its bearing and (R + y) cos(d/R) - R up, in the frame
of the plane that touches the sphere at the anchor. OUT is an over layer, above the stage:
  - a large mesh (over 50 m across: the land, the region, the close patches, the wall meshes) gets every
    point bent;
  - a point instancer gets its positions bent;
  - anything else that is placed (a house, a scanned cliff piece, a figure, a camera) moves with the
    point under its origin, and a camera also turns with the ground.
Near shots stay flat: the drop is 0.4 m at 2 km.
"""
import json
import math
import os
import sys

import numpy as np

R = 5232500.0
ANCHOR = (33.6, 8.0)
BIG_M = 50.0


def bend(p, radius=R):
    """Points (n, 3) in the chart's frame (x east, y up, z = -north) onto the sphere, in the anchor's tangent frame."""
    p = np.asarray(p, np.float64)
    x, y, z = p[:, 0], p[:, 1], p[:, 2]
    d = np.hypot(x, z)
    th = d / radius
    s = np.where(d > 0, (radius + y) * np.sin(th) / np.maximum(d, 1e-12), 1.0)
    return np.stack([x * s, (radius + y) * np.cos(th) - radius, z * s], 1)


def tilt(x, z, radius=R):
    """The rotation (3 x 3, row vectors as USD) that turns the anchor's up into the up at chart (x, z)."""
    d = math.hypot(x, z)
    if d == 0:
        return np.eye(3)
    th = d / radius
    hx, hz = x / d, z / d                         # the bearing, in the USD frame
    k = np.array([hz, 0.0, -hx])                 # up x bearing: a turn about it takes up toward the bearing
    K = np.array([[0, -k[2], k[1]], [k[2], 0, -k[0]], [-k[1], k[0], 0]])
    Rm = np.eye(3) + math.sin(th) * K + (1 - math.cos(th)) * K @ K      # column-vector rotation
    return Rm.T                                                          # as row vectors


def horizon_m(height, radius=R):
    """How far the horizon lies from an eye `height` metres over the datum: sqrt(2Rh), and the exact arc."""
    return math.sqrt(2 * radius * max(height, 0.0)), radius * math.acos(radius / (radius + max(height, 0.0)))


def main(argv=None):
    from pxr import Gf, Sdf, Usd, UsdGeom, Vt
    argv = argv or sys.argv[1:]
    stage_path, out = argv[0], argv[1]
    st = Usd.Stage.Open(stage_path)
    lay = Sdf.Layer.CreateAnonymous('sphere.usdc')
    bc = UsdGeom.BBoxCache(0, ['default', 'render', 'proxy'])
    xc = UsdGeom.XformCache(0)
    counts = dict(meshes=0, points=0, instancers=0, placed=0, cameras=0)

    def over(path):
        for anc in path.GetPrefixes():
            if not lay.GetPrimAtPath(anc):
                Sdf.CreatePrimInLayer(lay, anc).specifier = Sdf.SpecifierOver
        return lay.GetPrimAtPath(path)

    def move(prim, world_origin, turn):
        """Prepend a translate (and a turn) to the prim's own ops so it rides the bent ground."""
        xf = UsdGeom.Xformable(prim)
        new = bend(world_origin[None])[0]
        parent = xc.GetParentToWorldTransform(prim)
        inv = parent.GetInverse()
        a = np.array(inv.Transform(Gf.Vec3d(*world_origin)))
        b = np.array(inv.Transform(Gf.Vec3d(*new)))
        spec = over(prim.GetPath())
        ops = [str(o.GetOpName()) for o in xf.GetOrderedXformOps()]
        names = ['xformOp:translate:sphere']
        Sdf.AttributeSpec(spec, 'xformOp:translate:sphere', Sdf.ValueTypeNames.Double3).default = Gf.Vec3d(*(b - a))
        if turn:
            # turn about the prim's own origin: translate there, turn, translate back
            m = tilt(world_origin[0], world_origin[2])
            q = Gf.Matrix3d(*m.flatten().tolist()).ExtractRotation().GetQuat()
            Sdf.AttributeSpec(spec, 'xformOp:translate:spherePivot', Sdf.ValueTypeNames.Double3).default = Gf.Vec3d(*a)
            Sdf.AttributeSpec(spec, 'xformOp:orient:sphere', Sdf.ValueTypeNames.Quatd).default = q
            names += ['xformOp:translate:spherePivot', 'xformOp:orient:sphere', '!invert!xformOp:translate:spherePivot']
        Sdf.AttributeSpec(spec, 'xformOpOrder', Sdf.ValueTypeNames.TokenArray, variability=Sdf.VariabilityUniform).default = Vt.TokenArray(names + ops)

    it = iter(Usd.PrimRange(st.GetPseudoRoot()))
    for prim in it:
        if prim.IsPseudoRoot() or prim.GetPath() == Sdf.Path('/World'):
            continue
        t = prim.GetTypeName()
        if t in ('DomeLight', 'DistantLight', 'Material', 'Shader', 'Scope', 'RenderSettings', 'RenderProduct', 'RenderVar') or prim.GetPath().HasPrefix('/World/Looks') or prim.GetPath().HasPrefix('/Render'):
            if t not in ('Scope',):
                it.PruneChildren()
            continue
        if prim.IsA(UsdGeom.Camera):
            m = xc.GetLocalToWorldTransform(prim)
            move(prim, np.array(m.ExtractTranslation()), True)
            counts['cameras'] += 1
            continue
        if prim.IsA(UsdGeom.PointInstancer):
            pi = UsdGeom.PointInstancer(prim)
            pos = np.asarray(pi.GetPositionsAttr().Get(), np.float64)
            if pos.size:
                m = np.array(xc.GetLocalToWorldTransform(prim))
                w = pos @ m[:3, :3] + m[3, :3]
                nb = bend(w)
                loc = (nb - m[3, :3]) @ np.linalg.inv(m[:3, :3])
                Sdf.AttributeSpec(over(prim.GetPath()), 'positions', Sdf.ValueTypeNames.Point3fArray).default = Vt.Vec3fArray.FromNumpy(loc.astype(np.float32))
                counts['instancers'] += 1
            it.PruneChildren()
            continue
        if not prim.IsA(UsdGeom.Imageable):
            continue
        rng = bc.ComputeWorldBound(prim).ComputeAlignedRange()
        if rng.IsEmpty():
            it.PruneChildren()
            continue
        size = rng.GetSize()
        if max(size[0], size[2]) > BIG_M:
            if prim.IsA(UsdGeom.Mesh):
                mesh = UsdGeom.Mesh(prim)
                pts = np.asarray(mesh.GetPointsAttr().Get(), np.float64)
                m = np.array(xc.GetLocalToWorldTransform(prim))
                w = pts @ m[:3, :3] + m[3, :3]
                loc = (bend(w) - m[3, :3]) @ np.linalg.inv(m[:3, :3])
                Sdf.AttributeSpec(over(prim.GetPath()), 'points', Sdf.ValueTypeNames.Point3fArray).default = Vt.Vec3fArray.FromNumpy(loc.astype(np.float32))
                counts['meshes'] += 1
                counts['points'] += len(pts)
                it.PruneChildren()
            continue                                     # a big group: look inside it
        if UsdGeom.Xformable(prim).GetOrderedXformOps() or prim.IsA(UsdGeom.Gprim):
            if UsdGeom.Xformable(prim).GetOrderedXformOps():
                m = xc.GetLocalToWorldTransform(prim)
                move(prim, np.array(m.ExtractTranslation()), False)
            else:
                c = rng.GetMidpoint()
                move(prim, np.array([c[0], rng.GetMin()[1], c[2]]), False)
            counts['placed'] += 1
            it.PruneChildren()
    lay.customLayerData = {'tat': {'what': 'the stage bent onto the planet (sphere.py)', 'radiusM': R, 'anchorLatLon': json.dumps(ANCHOR),
                                   'chart': 'azimuthal equidistant, metres of arc, x east, z = -north, y radial height over the datum',
                                   'counts': json.dumps(counts)}}
    lay.Export(out + '.new.usdc')
    os.replace(out + '.new.usdc', out)
    print('sphere', out, counts)
    return counts


if __name__ == '__main__':
    main()
