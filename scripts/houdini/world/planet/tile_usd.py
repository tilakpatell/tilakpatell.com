"""A tile's USD (any Python with pxr: Houdini's own python313 runs it without a licence), for tile.py.

    python tile_usd.py build DIR [--surfaces <master>/surfaces/binding_mouth-v3.usd]
    python tile_usd.py verify DIR

build writes, beside the tile's rasters (tile.py's folder: meta.json, height.npy and the layers, rows north first):
  ground.usdc  the ground as one mesh /World/Land/tile_<x0>_<z0>/land in the tile's chart, as the land lane's own
               land.usd meshes are (x east, y the height over the datum, z = -north; quads, row 0 north; vertex
               normals; st over the tile; customData land.cellM; flat, the stage's sphere.py bends it), carrying
               as float vertex primvars the eleven masks the land material reads (rock talus gravel pavement varnish
               sand silt deposit fresh salt ledge) and bed, the wear lane's weather_dust, weather_varnish,
               weather_streak and weather_drift, the physics lane's ground_class (int, codes in physics.json), and
               displayColor from the masks as a fallback
  tile.usd     what a stage opens: ground.usdc and placement.usd (the placement lane's own tile_usd.py) as
               sublayers, /World/Looks/land_mouth referenced from the surfaces lane's binding layer, and the land
               mesh bound to it
verify opens tile.usd and prints, as its last line, JSON with "failures": every land mesh bound to
/World/Looks/land_mouth, that material textured (its images there on disk), every primvar there, vertex, one a point,
finite and in 0..1, the extent the points' own and the tile's size, every point instancer's prototypes resolved to
meshes, its indices in range and its points on the tile.
"""
import json
import os
import sys
import time
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade, Vt

MASTER = Path("C:/Users/tilak/tatooine-master")
SURFACES = MASTER / "surfaces" / "binding_mouth-v3.usd"
LOOK = "/World/Looks/land_mouth"
MASKS = ("rock", "talus", "gravel", "pavement", "varnish", "sand", "silt", "deposit", "fresh", "salt", "ledge")
WEAR = ("weather_dust", "weather_varnish", "weather_streak", "weather_drift")
FLOATS = MASKS + ("bed",) + WEAR
SWATCH = dict(rock=(150, 112, 82), talus=(168, 132, 98), gravel=(176, 146, 112), pavement=(124, 96, 72), sand=(214, 182, 136),
              silt=(196, 170, 136), deposit=(190, 160, 122), fresh=(196, 150, 110), salt=(236, 230, 218))


def tile_name(meta):
    w = meta["window"]
    return f"tile_{int(round(w['x0']))}_{int(round(w['z0']))}".replace("-", "m")


def load(folder, name):
    p = Path(folder) / f"{name}.npy"
    return np.load(p) if p.exists() else None


def colours(f):
    """displayColor: the masks' swatches mixed in order over a mid grey, darker where varnished, linear 0..1."""
    base = np.full(f["rock"].shape + (3,), 150.0, np.float32)
    for k in ("gravel", "pavement", "talus", "rock", "deposit", "fresh", "silt", "sand", "salt"):
        w = np.clip(f[k], 0, 1)[..., None]
        base = base * (1 - w) + np.array(SWATCH[k], np.float32) * w
    base *= (1 - 0.3 * np.clip(f["varnish"], 0, 1))[..., None]
    return ((base / 255.0) ** 2.2).astype(np.float32)


def build(folder, surfaces=SURFACES):
    t0 = time.time()
    folder = Path(folder).resolve()
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    w = meta["window"]
    x0, z0, cell, n = float(w["x0"]), float(w["z0"]), float(meta["cell"]), int(meta["samples"])
    size = (n - 1) * cell
    h = load(folder, "height").astype(np.float64)
    f = {k: load(folder, k) for k in FLOATS}
    missing = [k for k, v in f.items() if v is None]
    cls = load(folder, "ground_class")
    if missing or cls is None:
        raise SystemExit(f"tile_usd: {folder} lacks {missing + ([] if cls is not None else ['ground_class'])}")
    name = tile_name(meta)
    root = f"/World/Land/{name}"
    mesh_path = f"{root}/land"

    # the ground: rows north first, so row r is at north z0 + size - r cell, USD z = -north
    xs = x0 + np.arange(n) * cell
    zs = -(z0 + size - np.arange(n) * cell)
    X, Z = np.meshgrid(xs, zs)
    P = np.stack([X, h, Z], -1).reshape(-1, 3).astype(np.float32)
    gr, gc = np.gradient(h, cell)                      # along rows (+z), along columns (+x)
    N = np.stack([-gc, np.ones_like(h), -gr], -1)
    N /= np.linalg.norm(N, axis=-1, keepdims=True)
    r, c = np.meshgrid(np.arange(n - 1), np.arange(n - 1), indexing="ij")
    a = (r * n + c).ravel()
    fvi = np.stack([a, a + n, a + n + 1, a + 1], -1).ravel().astype(np.int32)
    st_ = np.stack([np.tile(np.arange(n) / (n - 1), n), np.repeat(1 - np.arange(n) / (n - 1), n)], -1).astype(np.float32)

    gpath = folder / "ground.usdc"
    tmp = folder / "ground.tmp.usdc"
    if tmp.exists():
        tmp.unlink()
    stage = Usd.Stage.CreateNew(str(tmp))
    UsdGeom.SetStageUpAxis(stage, UsdGeom.Tokens.y)
    UsdGeom.SetStageMetersPerUnit(stage, 1.0)
    world = UsdGeom.Xform.Define(stage, "/World")
    stage.SetDefaultPrim(world.GetPrim())
    UsdGeom.Xform.Define(stage, "/World/Land")
    top = UsdGeom.Xform.Define(stage, root)
    top.GetPrim().SetCustomDataByKey("tat", dict(tile=meta.get("tile", folder.name), x0=x0, z0=z0, cellM=cell, samples=n, sizeM=size,
                                                 chart=json.dumps(meta.get("chart", {})), by="tat-planet tile_usd.py"))
    m = UsdGeom.Mesh.Define(stage, mesh_path)
    m.CreatePointsAttr(Vt.Vec3fArray.FromNumpy(P))
    m.CreateFaceVertexCountsAttr(Vt.IntArray.FromNumpy(np.full((n - 1) ** 2, 4, np.int32)))
    m.CreateFaceVertexIndicesAttr(Vt.IntArray.FromNumpy(fvi))
    m.CreateNormalsAttr(Vt.Vec3fArray.FromNumpy(N.reshape(-1, 3).astype(np.float32)))
    m.SetNormalsInterpolation(UsdGeom.Tokens.vertex)
    m.CreateSubdivisionSchemeAttr(UsdGeom.Tokens.none)
    lo, hi = P.min(0), P.max(0)
    m.CreateExtentAttr(Vt.Vec3fArray([Gf.Vec3f(*map(float, lo)), Gf.Vec3f(*map(float, hi))]))
    m.GetPrim().SetCustomDataByKey("land", dict(cellM=cell))
    pv = UsdGeom.PrimvarsAPI(m)
    for k in FLOATS:
        pv.CreatePrimvar(k, Sdf.ValueTypeNames.FloatArray, UsdGeom.Tokens.vertex).Set(
            Vt.FloatArray.FromNumpy(np.ascontiguousarray(f[k], np.float32).ravel()))
    pv.CreatePrimvar("ground_class", Sdf.ValueTypeNames.IntArray, UsdGeom.Tokens.vertex).Set(
        Vt.IntArray.FromNumpy(np.ascontiguousarray(cls, np.int32).ravel()))
    pv.CreatePrimvar("st", Sdf.ValueTypeNames.TexCoord2fArray, UsdGeom.Tokens.vertex).Set(Vt.Vec2fArray.FromNumpy(st_))
    pv.CreatePrimvar("displayColor", Sdf.ValueTypeNames.Color3fArray, UsdGeom.Tokens.vertex).Set(
        Vt.Vec3fArray.FromNumpy(colours(f).reshape(-1, 3)))
    stage.GetRootLayer().Save()
    del stage
    os.replace(tmp, gpath)

    # the stage's file: the ground, the placement, the look and the binding
    tpath = folder / "tile.usd"
    if tpath.exists():
        tpath.unlink()
    lay = Sdf.Layer.CreateNew(str(tpath), {"format": "usda"})
    subs = ["./ground.usdc"] + (["./placement.usd"] if (folder / "placement.usd").exists() else [])
    lay.subLayerPaths = subs
    lay.defaultPrim = "World"
    lay.pseudoRoot.SetInfo("metersPerUnit", 1.0)
    lay.pseudoRoot.SetInfo("upAxis", "Y")
    look_src = Path(surfaces).resolve()
    lay.customLayerData = dict(by="tat-planet tile.py / tile_usd.py", tile=meta.get("tile", folder.name), look=str(look_src).replace("\\", "/"),
                               lookVersion=look_version(look_src), made=time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()))
    stage = Usd.Stage.Open(lay)
    UsdGeom.Xform.Define(stage, "/World")
    UsdGeom.Scope.Define(stage, "/World/Looks")
    mat = UsdShade.Material.Define(stage, LOOK)
    mat.GetPrim().GetReferences().AddReference(str(look_src).replace("\\", "/"), LOOK)
    over = stage.OverridePrim(mesh_path)
    UsdShade.MaterialBindingAPI.Apply(over).Bind(mat)
    for path, kind in (("/World", "Xform"), ("/World/Looks", "Scope")):     # defined here, whatever the sublayers hold
        spec = lay.GetPrimAtPath(path)
        spec.specifier, spec.typeName = Sdf.SpecifierDef, kind
    lay.Save()
    del stage
    return dict(file="tile.usd", ground="ground.usdc", placement="placement.usd" if "./placement.usd" in subs else None, mesh=mesh_path,
                points=int(n * n), faces=int((n - 1) ** 2), primvars=list(FLOATS) + ["ground_class", "st", "displayColor"], look=LOOK,
                lookFrom=str(look_src).replace("\\", "/"), lookVersion=look_version(look_src), extent=[lo.tolist(), hi.tolist()],
                mb=round((gpath.stat().st_size + tpath.stat().st_size) / 1e6, 1), seconds=round(time.time() - t0, 1))


def look_version(src):
    """The version folder the surfaces lane's binding layer sublayers now (binding_mouth-v3/v007/...), for the record."""
    try:
        lay = Sdf.Layer.FindOrOpen(str(src))
        return [p for p in lay.subLayerPaths][0] if lay and lay.subLayerPaths else None
    except Exception:  # noqa: BLE001
        return None


# ------------------------------------------------------------------------------------------- verify
def textures(mat_prim):
    """Every image a material's network reads: (resolved or authored path, there on disk)."""
    out = []
    for p in Usd.PrimRange(mat_prim):
        for a in p.GetAttributes():
            if a.GetTypeName() != Sdf.ValueTypeNames.Asset:
                continue
            v = a.Get()
            if v is None or not v.path:
                continue
            path = v.resolvedPath or v.path
            out.append((path, os.path.exists(path)))
    return out


def surface_connected(mat):
    for ctx in ("mtlx", ""):
        o = mat.GetSurfaceOutput(ctx) if ctx else mat.GetSurfaceOutput()
        if o and o.HasConnectedSource():
            return True
    return False


def verify(folder):
    t0 = time.time()
    folder = Path(folder).resolve()
    fails = []
    meta = json.loads((folder / "meta.json").read_text(encoding="utf-8"))
    w = meta["window"]
    x0, z0, cell, n = float(w["x0"]), float(w["z0"]), float(meta["cell"]), int(meta["samples"])
    size = (n - 1) * cell
    stage = Usd.Stage.Open(str(folder / "tile.usd"))
    if stage is None:
        return dict(failures=["usd: tile.usd does not open"])
    errs = [str(e) for e in stage.GetCompositionErrors()] if hasattr(stage, "GetCompositionErrors") else []
    if errs:
        fails += [f"usd: composition error: {e}" for e in errs[:10]]
    info = dict(compositionErrors=len(errs), meshes={}, instancers={}, looks={})
    if UsdGeom.GetStageUpAxis(stage) != UsdGeom.Tokens.y or UsdGeom.GetStageMetersPerUnit(stage) != 1.0:
        fails.append("usd: the stage is not Y up in metres")
    land = stage.GetPrimAtPath("/World/Land")
    land_meshes = [p for p in Usd.PrimRange(land)] if land else []
    land_meshes = [p for p in land_meshes if p.IsA(UsdGeom.Mesh)]
    if not land_meshes:
        fails.append("usd: no land mesh under /World/Land")
    h = load(folder, "height")
    for prim in land_meshes:
        path = str(prim.GetPath())
        mi = {}
        mat, rel = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
        mpath = str(mat.GetPath()) if mat else None
        mi["material"] = mpath
        if mpath != LOOK:
            fails.append(f"usd: {path} is bound to {mpath}, not {LOOK} (untextured land is refused)")
        elif not mat.GetPrim().IsDefined() or not surface_connected(mat):
            fails.append(f"usd: {LOOK} does not resolve to a material with a surface (its reference is broken)")
        else:
            if mpath not in info["looks"]:
                tex = textures(mat.GetPrim())
                info["looks"][mpath] = dict(images=len(tex), missing=[t for t, ok in tex if not ok][:5])
            li = info["looks"][mpath]
            if li["images"] == 0:
                fails.append(f"usd: {mpath} reads no images (untextured land is refused)")
            if li["missing"]:
                fails.append(f"usd: {mpath} reads images not on disk: {li['missing']}")
        m = UsdGeom.Mesh(prim)
        P = np.asarray(m.GetPointsAttr().Get(), np.float64)
        npts = len(P)
        mi["points"] = npts
        if npts == 0 or not np.isfinite(P).all():
            fails.append(f"usd: {path} has no points or non-finite ones")
            info["meshes"][path] = mi
            continue
        fvc = np.asarray(m.GetFaceVertexCountsAttr().Get())
        fvi = np.asarray(m.GetFaceVertexIndicesAttr().Get())
        if fvc.sum() != fvi.size or fvi.min() < 0 or fvi.max() >= npts:
            fails.append(f"usd: {path} has faces outside its points")
        pv = UsdGeom.PrimvarsAPI(prim)
        bad = []
        for k in FLOATS + ("ground_class",):
            v = pv.GetPrimvar(k)
            if not v or not v.HasValue():
                bad.append(f"{k} missing")
                continue
            a = np.asarray(v.Get())
            if v.GetInterpolation() != UsdGeom.Tokens.vertex or a.size != npts:
                bad.append(f"{k} is {v.GetInterpolation()} x {a.size}, not vertex x {npts}")
                continue
            if not np.isfinite(a).all():
                bad.append(f"{k} not finite")
            elif k in MASKS or k in WEAR:
                if a.min() < -1e-4 or a.max() > 1 + 1e-4:
                    bad.append(f"{k} outside 0..1 ({a.min():.3f}..{a.max():.3f})")
        if bad:
            fails.append(f"usd: {path} primvars: {'; '.join(bad)}")
        ext = m.GetExtentAttr().Get()
        lo, hi = P.min(0), P.max(0)
        if ext is None:
            fails.append(f"usd: {path} has no extent")
        else:
            e = np.asarray(ext, np.float64)
            if np.abs(e[0] - lo).max() > 1e-2 or np.abs(e[1] - hi).max() > 1e-2:
                fails.append(f"usd: {path}'s extent {e.tolist()} is not its points' {lo.tolist()} {hi.tolist()}")
        span = hi - lo
        if abs(span[0] - size) > cell or abs(span[2] - size) > cell:
            fails.append(f"usd: {path} spans {span[0]:.1f} x {span[2]:.1f} m, not the tile's {size:.1f}")
        if abs(lo[0] - x0) > 0.05 or abs(-hi[2] - z0) > 0.05:
            fails.append(f"usd: {path}'s south-west corner is ({lo[0]:.2f}, {-hi[2]:.2f}), not the tile's ({x0}, {z0})")
        if lo[1] < -2000 or hi[1] > 12000 or span[1] > 6000:
            fails.append(f"usd: {path}'s heights {lo[1]:.1f}..{hi[1]:.1f} m are not a planet's ground")
        if h is not None and (abs(lo[1] - float(h.min())) > 0.05 or abs(hi[1] - float(h.max())) > 0.05):
            fails.append(f"usd: {path}'s heights are not height.npy's")
        mi.update(extent=[lo.round(2).tolist(), hi.round(2).tolist()], primvars=len(pv.GetPrimvars()))
        info["meshes"][path] = mi

    # placement: every instancer's prototypes resolve to meshes, indices in range, points on the tile
    tol = 2 * cell
    placed = stage.GetPrimAtPath("/World/Placed")
    if (folder / "placement.usd").exists() and not placed:
        fails.append("usd: placement.usd is there but /World/Placed is not in the stage")
    for prim in (Usd.PrimRange(placed) if placed else []):
        if not prim.IsA(UsdGeom.PointInstancer):
            continue
        path = str(prim.GetPath())
        inst = UsdGeom.PointInstancer(prim)
        targets = inst.GetPrototypesRel().GetTargets()
        idx = np.asarray(inst.GetProtoIndicesAttr().Get() or [], np.int64)
        pos = np.asarray(inst.GetPositionsAttr().Get() or [], np.float64).reshape(-1, 3)
        ii = dict(instances=int(idx.size), prototypes=len(targets), meshes=0, unbound=0)
        for t in targets:
            pp = stage.GetPrimAtPath(t)
            if not pp or not pp.IsValid():
                fails.append(f"usd: {path}'s prototype {t} is not in the stage")
                continue
            ms = [q for q in Usd.PrimRange(pp, Usd.TraverseInstanceProxies()) if q.IsA(UsdGeom.Mesh)]
            if not ms:
                fails.append(f"usd: {path}'s prototype {t} holds no mesh (its reference did not resolve)")
            ii["meshes"] += len(ms)
            ii["unbound"] += sum(1 for q in ms if not UsdShade.MaterialBindingAPI(q).ComputeBoundMaterial()[0])
        if idx.size != len(pos):
            fails.append(f"usd: {path} has {idx.size} indices for {len(pos)} points")
        if idx.size and (idx.min() < 0 or idx.max() >= len(targets)):
            fails.append(f"usd: {path} indexes prototypes outside its {len(targets)}")
        if len(pos):
            if not np.isfinite(pos).all():
                fails.append(f"usd: {path} has non-finite points")
            else:
                out = ((pos[:, 0] < x0 - tol) | (pos[:, 0] > x0 + size + tol) | (-pos[:, 2] < z0 - tol) | (-pos[:, 2] > z0 + size + tol)).mean()
                if out > 0:
                    fails.append(f"usd: {out:.2%} of {path}'s points lie off the tile")
                if h is not None and (pos[:, 1].min() < float(h.min()) - 10 or pos[:, 1].max() > float(h.max()) + 10):
                    fails.append(f"usd: {path}'s points stand off the ground ({pos[:, 1].min():.1f}..{pos[:, 1].max():.1f} m)")
            ii["extent"] = [pos.min(0).round(1).tolist(), pos.max(0).round(1).tolist()]
        info["instancers"][path] = ii
    info["seconds"] = round(time.time() - t0, 1)
    info["failures"] = fails
    return info


def main(argv):
    if len(argv) < 2 or argv[0] not in ("build", "verify"):
        raise SystemExit(__doc__)
    if argv[0] == "build":
        surfaces = argv[argv.index("--surfaces") + 1] if "--surfaces" in argv else SURFACES
        out = build(argv[1], surfaces)
    else:
        out = verify(argv[1])
    print(json.dumps(out, default=float))


if __name__ == "__main__":
    main(sys.argv[1:])
