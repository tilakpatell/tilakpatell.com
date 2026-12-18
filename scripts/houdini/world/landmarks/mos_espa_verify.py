"""Read back the seat-free Espa stage and measure the actual door and route meshes."""
import argparse
import json
from pathlib import Path

import numpy as np
from pxr import Sdf, Usd, UsdGeom, UsdUtils

from mos_espa_home import ASSET
from mos_espa_layout import sha256

ROOT = "/EspaQuarters/AnakinHome"
MODULES = ["/EspaCity", "/EspaArena", "/EspaQuarters"]


def corners(prim, bbox):
    extent = bbox.ComputeWorldBound(prim).ComputeAlignedRange()
    return [list(extent.GetMin()), list(extent.GetMax())]


def triangles_from_mesh(prim, transform):
    mesh = UsdGeom.Mesh(prim)
    points = np.array(mesh.GetPointsAttr().Get(), dtype=np.float64)
    matrix = np.array(transform)
    points = points @ matrix[:3, :3] + matrix[3, :3]
    indices = np.array(mesh.GetFaceVertexIndicesAttr().Get())
    counts = np.array(mesh.GetFaceVertexCountsAttr().Get())
    if np.all(counts == 3):
        return points[indices.reshape(-1, 3)]
    faces = []
    head = 0
    for count in counts:
        end = head + count
        faces.extend((indices[head], indices[i], indices[i + 1]) for i in range(head + 1, end - 1))
        head = end
    return points[np.array(faces)]


def triangles_from_cylinder(prim, transform):
    cylinder = UsdGeom.Cylinder(prim)
    radius = cylinder.GetRadiusAttr().Get()
    half_height = cylinder.GetHeightAttr().Get() * 0.5
    angles = np.arange(32) * (2 * np.pi / 32)
    ring = np.column_stack((np.cos(angles)*radius, np.full(32, half_height), np.sin(angles)*radius))
    lower = ring.copy()
    lower[:, 1] *= -1
    cap_up = np.array([0,half_height,0])
    cap_down = np.array([0,-half_height,0])
    all_tris = []
    for k in range(32):
        j = (k + 1) % 32
        all_tris.extend([
            [ring[k], ring[j], cap_up], [lower[j], lower[k], cap_down],
            [ring[k], lower[k], lower[j]], [ring[k], lower[j], ring[j]],
        ])
    matrix = np.array(transform)
    return np.array(all_tris) @ matrix[:3, :3] + matrix[3, :3]


def rendered_triangles(stage):
    home = stage.GetPrimAtPath(ROOT)
    cache = UsdGeom.XformCache(Usd.TimeCode.Default())
    from_world = cache.GetLocalToWorldTransform(home).GetInverse()
    for prim in Usd.PrimRange(home):
        if prim.IsA(UsdGeom.PointInstancer):
            instancer = UsdGeom.PointInstancer(prim)
            index = instancer.GetProtoIndicesAttr().Get()
            targets = instancer.GetPrototypesRel().GetTargets()
            transforms = instancer.ComputeInstanceTransformsAtTime(
                Usd.TimeCode.Default(), Usd.TimeCode.Default(),
                UsdGeom.PointInstancer.ExcludeProtoXform,
            )
            instancer_to_home = cache.GetLocalToWorldTransform(prim) * from_world
            for prototype, matrix in zip(index, transforms):
                target = stage.GetPrimAtPath(targets[prototype])
                for piece in Usd.PrimRange(target):
                    if piece.IsA(UsdGeom.Mesh):
                        local, _ = cache.ComputeRelativeTransform(piece, prim)
                        yield str(piece.GetPath()), triangles_from_mesh(piece, local * matrix * instancer_to_home)
        elif prim.IsA(UsdGeom.Mesh) or prim.IsA(UsdGeom.Cylinder):
            if any(ancestor.IsA(UsdGeom.PointInstancer) for ancestor in ancestry(prim, home)):
                continue
            matrix = cache.GetLocalToWorldTransform(prim) * from_world
            tessellate = triangles_from_mesh if prim.IsA(UsdGeom.Mesh) else triangles_from_cylinder
            yield str(prim.GetPath()), tessellate(prim, matrix)


def ancestry(prim, root):
    parent = prim.GetParent()
    while parent != root:
        yield parent
        parent = parent.GetParent()


def casts(source, vectors, payload):
    source, vectors = np.array(source), np.array(vectors)
    start, end = source, source + vectors
    lower = np.min(np.minimum(start, end), axis=0) - 1e-6
    upper = np.max(np.maximum(start, end), axis=0) + 1e-6
    results = []
    for name, triangles in payload:
        tri_lower, tri_upper = triangles.min(axis=1), triangles.max(axis=1)
        overlap = np.all(tri_lower <= upper, axis=1) & np.all(tri_upper >= lower, axis=1)
        q = triangles[overlap]
        if not len(q):
            continue
        a, b, c = q[:, 0], q[:, 1], q[:, 2]
        edge1, edge2 = b-a, c-a
        for ray, (origin, direction) in enumerate(zip(source, vectors)):
            h = np.cross(direction, edge2)
            determinant = np.einsum("ij,ij->i", edge1, h)
            valid = np.abs(determinant) > 1e-10
            f = np.divide(1.0, determinant, out=np.zeros_like(determinant), where=valid)
            rel = origin - a
            u = f * np.einsum("ij,ij->i", rel, h)
            qvec = np.cross(rel, edge1)
            v = f * (qvec @ direction)
            t = f * np.einsum("ij,ij->i", edge2, qvec)
            hit = valid & (u >= -1e-8) & (v >= -1e-8) & (u+v <= 1+1e-8) & (t >= 0) & (t <= 1)
            if np.any(hit):
                results.append((ray, name, float(np.min(t[hit]))))
    return results


def clearance_segment(payload, a, b):
    ax, az = a
    bx, bz = b
    dx, dz = bx - ax, bz - az
    length = np.hypot(dx, dz)
    # 0.72 m body clearance, 1.90 m standing clearance above the 0.08 m floor.
    origins = [
        [ax - dz / length * side, h, az + dx / length * side]
        for side in np.linspace(-0.36, 0.36, 11)
        for h in np.arange(0.13, 1.991, 0.06)
    ]
    result = casts(origins, [[dx, 0, dz]] * len(origins), payload)
    return {
        "from": a, "to": b, "rays": len(origins),
        "obstructions": [
            {"mesh": name, "point": (np.array(origins[ray]) + t*np.array([dx,0,dz])).round(5).tolist()}
            for ray, name, t in result[:8]
        ],
        "blockedRays": len({ray for ray, _, _ in result}),
    }


def floor_profile(payload, points):
    origins = [[x, 0.112, z] for x,z in points]
    vectors = [[0, -0.113, 0]] * len(points)
    hits = casts(origins, vectors, payload)
    heights = [None] * len(points)
    for ray, _, t in hits:
        h = 0.112 - t * 0.113
        if heights[ray] is None or h > heights[ray]:
            heights[ray] = h
    missing = [points[i] for i, h in enumerate(heights) if h is None]
    if missing:
        return {"samples": len(points), "missing": missing[:8], "missingCount": len(missing)}
    return {"samples": len(points), "limitsY": [min(heights), max(heights)], "missingCount": 0}


def verify(path):
    stage = Usd.Stage.Open(str(path))
    assert stage is not None and not stage.GetCompositionErrors()
    assert UsdGeom.GetStageMetersPerUnit(stage) == 1 and UsdGeom.GetStageUpAxis(stage) == "Y"
    assert {str(p.GetPath()) for p in stage.GetPseudoRoot().GetChildren()} == set(MODULES)
    assert not stage.GetPrimAtPath("/World")
    footprints_path = path.with_name("footprints.json")
    footprints = json.loads(footprints_path.read_text(encoding="utf-8"))
    bbox = UsdGeom.BBoxCache(Usd.TimeCode.Default(), ["default", "render", "proxy"])
    manifests = {}
    for root in MODULES:
        p = stage.GetPrimAtPath(root)
        assert not UsdGeom.Xformable(p).GetOrderedXformOps()
        assert not stage.GetPrimAtPath(root + "/Ground")
        i = UsdGeom.PointInstancer.Get(stage, root + "/Kit")
        ids = i.GetIdsAttr().Get()
        proto_count = len(i.GetPrototypesRel().GetTargets())
        assert len(ids) == len(set(ids)) == len(i.GetPositionsAttr().Get())
        rows = footprints["modules"][p.GetName()]["instances"]
        expected_ids = {row["sourceIndex"] for row in rows}
        if root == "/EspaQuarters":
            hero_id, = (row["sourceIndex"] for row in rows if row["sourceRole"] == "landmark")
            expected_ids.remove(hero_id)
            target, = i.GetPrototypesRel().GetTargets()
            assert target.name == "QuarterRow"
            assert not stage.GetPrimAtPath(target.AppendChild("hovel_unit")).IsActive()
            assert stage.GetPrimAtPath(target.AppendChild("PlainVault")).IsActive()
        assert set(ids) == expected_ids
        if root == "/EspaCity":
            assert not set(ids).intersection(footprints["resolvedCityIntersections"])
            assert set(i.GetInvisibleIdsAttr().Get()) == {
                row["sourceIndex"] for row in footprints["cityDockingBays"]
            }
        assert all(y == 0 for _, y, _ in i.GetPositionsAttr().Get())
        assert max(i.GetProtoIndicesAttr().Get()) < proto_count
        manifests[root] = {
            "geometryBoundsXYZM": corners(p, bbox),
            "instances": len(ids),
            "prototypes": proto_count,
            "hiddenDockingIds": list(i.GetInvisibleIdsAttr().Get() or []),
        }
    shell = ROOT + "/Exterior/hovel_unit/Proto/mesh"
    primary = stage.GetPrimAtPath(shell)
    assert primary and "anakin-openings.usdc" in primary.GetAttribute("points").GetPropertyStack()[0].layer.identifier
    borrowed, textures, unresolved = UsdUtils.ComputeAllDependencies(str(path))
    assert not unresolved, "Unresolved dependencies"
    hero_source, = [Path(layer.realPath) for layer in borrowed if Path(layer.realPath).as_posix().endswith(ASSET)]
    complete = list(rendered_triangles(stage))
    street = clearance_segment(complete, (0, 0.30), (0, -7.95))
    yard = clearance_segment(complete, (0, -7.95), (0, -11.9))
    workshop = clearance_segment(complete, (0, -4.0), (3.1, -4.0))
    floor_points = [(0, z) for z in np.arange(0.32, -8.40, -0.04)]
    floor_points += [(x, -4.0) for x in np.arange(0, 3.101, 0.04)]
    floor = floor_profile(complete, floor_points)
    receipt = {
        "stage": path.name,
        "sha256": {
            p.name: sha256(p)
            for p in [footprints_path, *sorted(path.parent.glob("*.usd*"))]
        },
        "layoutSourceSha256": footprints.get("sourceSha256", {}),
        "heroSourceSha256": {ASSET: sha256(hero_source)},
        "moduleBounds": manifests,
        "heroBoundsXYZM": corners(stage.GetPrimAtPath(ROOT), bbox),
        "compositionErrors": len(stage.GetCompositionErrors()),
        "unresolvedDependencies": len(unresolved),
        "layers": len(borrowed),
        "externalAssetPaths": len(textures),
        "renderTrianglesTested": sum(len(triangles) for _, triangles in complete),
        "streetToMainRoom": street,
        "mainRoomToYard": yard,
        "mainRoomToAnakinWorkshop": workshop,
        "interiorFloor": floor,
        "landContact": "blocked pending mgr-land v4 supports",
        "litComparison": "pending mgr-world/mgr-scene combined render",
    }
    (path.parent / "readback.json").write_text(json.dumps(receipt, indent=2) + "\n", encoding="utf-8")
    for label, route in (("street", street), ("yard", yard), ("workshop", workshop)):
        print(label, route["rays"], route["blockedRays"], route["obstructions"][:3])
    print("floor", floor)
    print("assets", len(textures), "USD layers", len(borrowed), "errors", len(stage.GetCompositionErrors()))
    assert not any(p["blockedRays"] for p in [street, yard, workshop])
    assert floor["missingCount"] == 0


if __name__ == "__main__":
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("path", type=Path)
    verify(parser.parse_args().path.resolve())
