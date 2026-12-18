"""Measure composed Lars passages and palace foundation and doorstep geometry.

Run: python -B farm_palace_verify.py --out <version-dir>
"""
import argparse
import json
from pathlib import Path
import numpy as np
from pxr import Usd, UsdGeom
import farm_palace_build as build


def meshes(stage, root, angle):
    cache = UsdGeom.XformCache()
    transverse, outward = build.horizontal_axes(angle)
    out = {}
    for prim in Usd.PrimRange(stage.GetPrimAtPath(root)):
        if not prim.IsA(UsdGeom.Mesh):
            continue
        mesh = UsdGeom.Mesh(prim)
        points = np.asarray(mesh.GetPointsAttr().Get(), dtype=np.float64)
        mat = np.asarray(cache.GetLocalToWorldTransform(prim))
        points = points @ mat[:3,:3] + mat[3,:3]
        xz = points[:, [0, 2]] - build.COURT_XZ
        points = np.column_stack((xz @ transverse, xz @ outward, points[:,1]))
        out[str(prim.GetPath()).split("/Landmarks/")[1]] = points[polygon_triangles(mesh)]
    return out


def crossing_segments(tris, origin, endpoint, boundary_tolerance=5e-7):
    direction = np.asarray(endpoint) - origin
    a, b, c = tris.transpose(1,0,2)
    edge1, edge2 = b-a, c-a
    pvec = np.cross(direction, edge2)
    determinant = (edge1*pvec).sum(axis=1)
    nz = np.abs(determinant) > 1e-12
    if not nz.any():
        return np.empty(0)
    edge1, edge2, pvec = edge1[nz], edge2[nz], pvec[nz]
    inv = 1.0/determinant[nz]
    tv = np.asarray(origin)-a[nz]
    u = inv*(tv*pvec).sum(axis=1)
    qvec = np.cross(tv, edge1)
    v = inv*(qvec*direction).sum(axis=1)
    t = inv*(qvec*edge2).sum(axis=1)
    return t[(u >= -boundary_tolerance)&(v >= -boundary_tolerance)&
             (u+v <= 1+boundary_tolerance)&(t >= 0)&(t <= 1)]


def prepare_triangles(table, ts, rs, ys):
    prepared = {}
    for path, tris in table.items():
        mins, maxes = tris.min(axis=1), tris.max(axis=1)
        mask = ((mins <= [ts[1],rs[1],ys[1]]) & (maxes >= [ts[0],rs[0],ys[0]])).all(axis=1)
        prepared[path] = tris[mask], mins[mask], maxes[mask]
    return prepared


def hits(table, a, b):
    lo = np.minimum(a,b)-.00002
    hi = np.maximum(a,b)+.00002
    for path, (tris, mins, maxes) in table.items():
        mask = ((mins <= hi) & (maxes >= lo)).all(axis=1)
        for val in crossing_segments(tris[mask], a, b):
            yield path, val


def proof(table, sections, centre, half_width=.31):
    offsets = np.linspace(-half_width, half_width, 9)
    maximum_head = 3.
    body_lower = .178
    clearance = 1.90
    geometry = prepare_triangles(table, (centre-half_width-.01,centre+half_width+.01),
                                 (sections[0][0],sections[-1][1]),
                                 (min(y for _,_,y in sections)-.06, max(y for _,_,y in sections)+maximum_head))
    support_fail, head_fail, block_fail, body_fail = [], [], [], []
    min_head = None
    checks = 0
    for start, stop, floor in sections:
        samples = np.linspace(start+0.001, stop-0.001, max(2, int(np.ceil((stop-start)/.06))+1))
        for t in offsets+centre:
            for r in samples:
                checks += 1
                impacts = [(name, dy*(maximum_head+.055)-.055)
                           for name,dy in hits(geometry,[t,r,floor-.055],[t,r,floor+maximum_head])]
                if not any(abs(dy) <= .002 for _,dy in impacts):
                    support_fail.append((t,r,floor))
                head_hits = sorted((dy,name) for name,dy in impacts if dy >= body_lower)
                if head_hits:
                    dy, name = head_hits[0]
                    if min_head is None or dy < min_head[0]:
                        min_head = dy, name, t, r
                    if dy < clearance - 1e-5:
                        head_fail.append((t,r,dy,name))
                intrusions = [(dy,name) for name,dy in impacts if .023 < dy < body_lower]
                if intrusions:
                    dy,name=min(intrusions)
                    body_fail.append((t,r,dy,name))
            for height in (.22,.40,.8,1.2,1.6,1.90):
                for name,dist in hits(geometry,[t,start+.0003,floor+height],[t,stop-.0003,floor+height]):
                    rr = start+.0003+(stop-start-.0006)*dist
                    block_fail.append((t,rr,floor+height,name))
    def compact(fails):
        if not fails:
            return {"count": 0}
        paths = sorted({str(item[-1]) for item in fails if isinstance(item[-1],str)})
        return {"count": len(fails), "rMin": min(item[1] for item in fails),
                "rMax": max(item[1] for item in fails), "meshes": paths, "example": fails[:6]}
    return {"verticalSamples":checks, "minHeadroomM":min_head, "transverseHalfWidthM":half_width,
            "unsupported":compact(support_fail), "headObstruction":compact(head_fail),
            "bodyObstruction":compact(body_fail), "longitudinalObstruction":compact(block_fail)}


def floor_join(stage, first, last):
    """Trace both centre-to-portal strips and measure the natural floor."""
    delta = last-first
    length = float(np.linalg.norm(delta))
    angle = np.degrees(np.arctan2(delta[0],delta[1]))
    across, forward = build.horizontal_axes(angle)
    centre, start = first @ across, first @ forward
    end = start+length
    table = prepare_triangles(meshes(stage,build.FARM_ROOT,angle),
                              (centre-.401,centre+.401),(start,end),(-6.1,0))
    minimum, maximum, max_step, obstruction, unsupported = 0,-10,0,0,0
    segments = int(np.ceil(length/.06))
    for t in np.linspace(centre-.4,centre+.4,9):
        previous = None
        for r in np.linspace(start,end,segments+1):
            levels = sorted(-6.1+6.1*dist for _,dist in hits(table,[t,r,-6.1],[t,r,0]))
            floor = next((y for y in reversed(levels) if y <= -4.4), None)
            if floor is None:
                unsupported += 1
                continue
            minimum, maximum = min(minimum,floor), max(maximum,floor)
            if previous is not None:
                max_step = max(max_step,abs(floor-previous))
                for height in (.20,.60,1.,1.4,1.90):
                    hits_between = hits(table,[t,r-length/segments,previous+height],[t,r,floor+height])
                    obstruction += int(any(hits_between))
            obstruction += sum(bool(floor+.178 < y < floor+1.9) for y in levels)
            previous = floor
    return {"lengthM":length,"widthM":.8,"samples":9*(segments+1),"minimumFloor":minimum,
            "maximumFloor":maximum,"maximumStepM":max_step,"obstructions":obstruction,
            "unsupported":unsupported}


def polygon_triangles(mesh):
    counts = np.asarray(mesh.GetFaceVertexCountsAttr().Get())
    indices = np.asarray(mesh.GetFaceVertexIndicesAttr().Get())
    if np.all(counts == 3):
        return indices.reshape(-1,3)
    return np.asarray([(indices[offset], indices[offset+index], indices[offset+index+1])
                       for count, offset in zip(counts,np.cumsum(counts)-counts)
                       for index in range(1,count-1)])


def palace_proof(stage):
    root = stage.GetPrimAtPath(build.PALACE_ROOT)
    cache = UsdGeom.XformCache()
    geometry = {}
    for prim in Usd.PrimRange(root):
        if prim.IsA(UsdGeom.PointInstancer):
            triangles = []
            for mesh, matrix in build.instance_geometry(UsdGeom.PointInstancer(prim),cache):
                xyz = np.asarray(mesh.GetPointsAttr().Get()) @ matrix[:3,:3] + matrix[3,:3]
                triangles.append(xyz[polygon_triangles(mesh)])
            geometry[str(prim.GetName())] = np.concatenate(triangles)
        if prim.IsA(UsdGeom.Mesh) and str(prim.GetPath()).startswith(build.PALACE_ROOT+"/Foundations/"):
            mesh = UsdGeom.Mesh(prim)
            geometry[str(prim.GetName())] = np.asarray(mesh.GetPointsAttr().Get())[polygon_triangles(mesh)]

    names = {"palace_02_bd_mesh":"KeepFooting", "palace_01_bd_a_mesh":"HighTowerFooting",
             "palace_01_tower_mesh":"LookoutFooting", "palace_01_bd_b_mesh":"palace_01_terraincap_01_mesh",
             "doorentranceground_01_mesh":"GateApron","doorentrancepalace_03_mesh":"GateApron",
             "palace_01_archentrance_01_mesh":"GateApron"}
    support = {}
    for name, base in names.items():
        points = np.unique(geometry[name].reshape(-1,3),axis=0)
        tolerance = .20 if name == "palace_01_archentrance_01_mesh" else .075
        feet = points[points[:,1]<=points[:,1].min()+tolerance]
        table = prepare_triangles({base:geometry[base][:,:,[0,2,1]]},(-100,100),(-50,110),(-10,20))
        depths = []
        for x,y,z in feet:
            intersections = [(-10+30*prop)-y for _,prop in hits(table,[x,z,-10],[x,z,20])]
            if intersections:
                depths.append(max(intersections))
        support[name] = {"support":base,"footSamples":len(feet),"hitCount":len(depths),
                         "minimumEmbedM":min(depths,default=None),"maxEmbedM":max(depths,default=None)}

    across, forward = build.horizontal_axes(195)
    front = np.array([5.20025,19.37925])
    table = {}
    for name, triangles in geometry.items():
        xz = triangles[:,:,[0,2]]-front
        table[name] = np.stack((xz @ across,xz @ forward,triangles[:,:,1]),axis=2)
    approach = prepare_triangles(table,(-.401,.401),(.40,4.99),(1.,5.))
    support_misses, blocks = 0,0
    for t in np.linspace(-.4,.4,9):
        for r in np.linspace(.405,4.99,85):
            floor = 2.835- max(0,r-1.35)*((2.835-2.49)/(5-1.35))
            heights = sorted(1+4*prop for _,prop in hits(approach,[t,r,1],[t,r,5.]))
            support_misses += not any(abs(h-floor)<.02 for h in heights)
            blocks += sum(bool(floor+.03<h<floor+1.90) for h in heights)
    return {"footings":support,"approach":{"widthM":.8,"rRange":[.405,4.99],"supportMissing":support_misses,
                                          "bodyObstruction":blocks,"gateClosed":True},
            "activeInstancers":sorted(set(geometry)&build.PALACE_ARCHITECTURE)}


def asset_integrity(stage, build_root):
    assert UsdGeom.GetStageUpAxis(stage) == UsdGeom.Tokens.y
    assert UsdGeom.GetStageMetersPerUnit(stage) == 1
    for prim in Usd.PrimRange(stage.GetPrimAtPath(build_root)):
        for attr in prim.GetAttributes():
            if attr.GetName() == "inputs:file":
                asset = attr.Get()
                assert not asset or asset.resolvedPath, str(prim.GetPath())
        if prim.IsA(UsdGeom.Mesh):
            mesh = UsdGeom.Mesh(prim)
            points = np.asarray(mesh.GetPointsAttr().Get())
            valid, why = mesh.ValidateTopology(mesh.GetFaceVertexIndicesAttr().Get(),
                                               mesh.GetFaceVertexCountsAttr().Get(),len(points))
            assert valid, (str(prim.GetPath()),why)
            assert np.all(np.isfinite(points)), str(prim.GetPath())
            uv = UsdGeom.PrimvarsAPI(mesh).GetPrimvar("st").Get()
            assert uv is None or np.all(np.isfinite(uv)), str(prim.GetPath())


def main():
    parser = argparse.ArgumentParser()
    parser.add_argument("--out", type=Path, required=True)
    args = parser.parse_args()
    farm = Usd.Stage.Open(str(args.out/"lars.usda"))
    assert farm.GetPrimAtPath(build.FARM_ROOT+"/OriginalPassages/StairVault")

    stair = build.deck_profile()
    # Stay inside the floor mesh at the two terminal boundaries.
    dining = [(7.50,17.05,build.LOWER_FLOOR)]
    stair_t, stair_r = build.horizontal_axes(build.DOME_ANGLE)
    _, dining_r = build.horizontal_axes(build.DINING_ANGLE)
    asset_integrity(farm,build.FARM_ROOT)
    palace = Usd.Stage.Open(str(args.out/"palace.usda"))
    asset_integrity(palace,build.PALACE_ROOT)
    report = {
        "palace": palace_proof(palace),
        "courtToStair":floor_join(farm,np.zeros(2),stair_t*build.PORTAL_CENTRE+stair_r*6.60),
        "courtToDining":floor_join(farm,np.zeros(2),dining_r*7.65),
        "stair": proof(meshes(farm,build.FARM_ROOT,build.DOME_ANGLE),stair,build.PORTAL_CENTRE),
        "dining": proof(meshes(farm,build.FARM_ROOT,build.DINING_ANGLE),dining,0),
        "stairWide": proof(meshes(farm,build.FARM_ROOT,build.DOME_ANGLE),stair,build.PORTAL_CENTRE,.4),
        "diningWide": proof(meshes(farm,build.FARM_ROOT,build.DINING_ANGLE),dining,0,.4),
    }
    (args.out/"verification.json").write_text(json.dumps(report,indent=2)+"\n",encoding="utf-8")
    print(json.dumps(report,indent=2))
    for name in ("stair","dining","stairWide","diningWide"):
        for test in ("unsupported","headObstruction","bodyObstruction","longitudinalObstruction"):
            assert report[name][test]["count"] == 0, (name,test,report[name][test])
    for name in ("courtToStair","courtToDining"):
        result = report[name]
        assert result["unsupported"] == result["obstructions"] == 0 and result["maximumStepM"] < .17, result
    for result in report["palace"]["footings"].values():
        assert result["hitCount"] == result["footSamples"] and result["minimumEmbedM"] > 0, result
    approach = report["palace"]["approach"]
    assert approach["supportMissing"] == approach["bodyObstruction"] == 0, approach


if __name__ == "__main__":
    main()
