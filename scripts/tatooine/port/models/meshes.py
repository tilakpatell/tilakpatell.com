"""Each model's geometry and materials out of USD, as plain arrays the Node half (build.mjs) makes glTF of.

    hython scripts/tatooine/port/models/meshes.py [--work DIR] [--keys a,b] [--match REGEX] [--force]

Reads <work>/sources.json (placements.py) and, for each model, opens `file` and takes every drawn mesh under `prim`
(the default prim when `prim` is empty), in that prim's own frame (its transform left out, as placements.py's matrices
carry it). Proxy and guide meshes, and invisible ones, are left out. Polygons are fanned into triangles, every corner
its own vertex (build.mjs welds), face-varying normals and st kept.

Materials: a UsdPreviewSurface is read as it is (its texture files, factors and the normal map); a MaterialX
standard_surface is read through its image nodes by role (base colour, normal, roughness, ORM, metalness), and when
the colour is projected from object position (the town's triplanar plaster, the walls' detail), the projection's
scale is kept and the material is marked `projected`. Everything not carried (noise, wear masks, displacement) is
listed in `extras.usd` for site-materials' modelMaterial().

Out, <work>/geo/<safe key>/: mesh.json, pos.f32, nrm.f32 (absent when no mesh has normals), uv.f32, idx.u32.
"""

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom, UsdShade

SHARED = Path(os.environ.get("TAT_SHARED", Path.home() / "tatooine-master")).resolve()


def safe(key):
    return re.sub(r"[^A-Za-z0-9_.-]+", "__", key)


def m44(m):
    return np.array(m, dtype=np.float64).reshape(4, 4)


def asset_path(v):
    if isinstance(v, Sdf.AssetPath):
        return (v.resolvedPath or v.path or "").replace("\\", "/")
    return None


ROLE_WORDS = [
    ("normal", ("normal", "_nrm", "_n.", "nor_gl", "_nor")),
    ("orm", ("_orm", "arm")),
    ("roughness", ("rough",)),
    ("metalness", ("metal",)),
    ("occlusion", ("_ao", "occlusion")),
    ("height", ("height", "disp", "_h.", "bump")),
    ("color", ("albedo", "diff", "color", "colour", "basecolor", "_col", "_d.", "_a.")),
]


def role_of(path):
    n = Path(path).name.lower()
    for role, words in ROLE_WORDS:
        if any(w in n for w in words):
            return role
    return "other"


def upstream(shader, name):
    i = shader.GetInput(name)
    if not i:
        return None, None
    src = i.GetConnectedSources()[0]
    if src:
        return UsdShade.Shader(src[0].source.GetPrim()), i
    return None, i


def walk_up(shader, seen=None):
    """Every shader upstream of this one (inclusive)."""
    seen = seen if seen is not None else set()
    if shader is None or str(shader.GetPath()) in seen:
        return seen
    seen.add(str(shader.GetPath()))
    for i in shader.GetInputs():
        for s in i.GetConnectedSources()[0]:
            walk_up(UsdShade.Shader(s.source.GetPrim()), seen)
    return seen


def projection_scale(stage, image):
    """For an image fed by object position (triplanar), the scale on that position, else None (it reads st)."""
    path = set()
    walk_up(image, path)
    ids = {p: UsdShade.Shader(stage.GetPrimAtPath(p)).GetIdAttr().Get() or "" for p in path}
    if not any("position" in v for v in ids.values()):
        return None
    for p, v in ids.items():
        if v.startswith("ND_multiply_vector2") or v.startswith("ND_divide_vector3"):
            sh = UsdShade.Shader(stage.GetPrimAtPath(p))
            x = sh.GetInput("in2").Get() if sh.GetInput("in2") else None
            if x is not None:
                try:
                    s = float(x[0])
                except TypeError:
                    s = float(x)
                return s if v.startswith("ND_multiply") else 1.0 / s
    return 1.0


def read_material(mat):
    if not mat:
        return {"name": "none", "baseColorFactor": [0.6, 0.6, 0.6, 1], "roughnessFactor": 0.9, "metallicFactor": 0}
    stage = mat.GetPrim().GetStage()
    out = {"name": mat.GetPrim().GetName(), "path": str(mat.GetPath()), "textures": {}, "extras": {}}
    shaders = [UsdShade.Shader(p) for p in Usd.PrimRange(mat.GetPrim()) if p.GetTypeName() == "Shader"]
    ids = {str(s.GetPath()): (s.GetIdAttr().Get() or "") for s in shaders}
    preview = [s for s in shaders if ids[str(s.GetPath())] == "UsdPreviewSurface"]
    if preview:
        ps = preview[0]
        out["kind"] = "preview"
        for inp, role in (("diffuseColor", "color"), ("normal", "normal"), ("roughness", "roughness"),
                          ("metallic", "metalness"), ("occlusion", "occlusion"), ("opacity", "opacity")):
            src, i = upstream(ps, inp)
            if src is not None:
                f = asset_path(src.GetInput("file").Get()) if src.GetInput("file") else None
                if f:
                    ch = None
                    if i is not None:
                        conn = i.GetConnectedSources()[0]
                        ch = str(conn[0].sourceName) if conn else None
                    t = {"file": f, "channel": ch}
                    if role == "normal":
                        sc = src.GetInput("scale").Get() if src.GetInput("scale") else None
                        t["scale"] = float(sc[0]) / 2.0 if sc is not None else 1.0
                    out["textures"].setdefault(role, t)
            elif i is not None and i.Get() is not None:
                v = i.Get()
                if role == "color":
                    out["baseColorFactor"] = [float(v[0]), float(v[1]), float(v[2]), 1]
                elif role == "roughness":
                    out["roughnessFactor"] = float(v)
                elif role == "metalness":
                    out["metallicFactor"] = float(v)
                elif role == "opacity" and float(v) < 1:
                    out["opacity"] = float(v)
        return out
    # MaterialX: images by role
    out["kind"] = "mtlx"
    surf = [s for s in shaders if "standard_surface" in ids[str(s.GetPath())]]
    images = [s for s in shaders if ids[str(s.GetPath())].startswith("ND_image") or ids[str(s.GetPath())].startswith("ND_tiledimage")]
    if surf:
        ss = surf[0]
        for name, role in (("base_color", "color"), ("normal", "normal"), ("specular_roughness", "roughness"), ("metalness", "metalness")):
            src, i = upstream(ss, name)
            if src is None and i is not None and i.Get() is not None:
                v = i.Get()
                if role == "color":
                    out["baseColorFactor"] = [float(v[0]), float(v[1]), float(v[2]), 1]
                elif role == "roughness":
                    out["roughnessFactor"] = float(v)
                elif role == "metalness":
                    out["metallicFactor"] = float(v)
        base = surf[0]
        feeding = {}
        for name in ("base_color", "normal", "specular_roughness", "metalness"):
            src, _ = upstream(base, name)
            if src is not None:
                feeding[name] = walk_up(src)
    else:
        feeding = {}
    for im in images:
        f = asset_path(im.GetInput("file").Get()) if im.GetInput("file") else None
        if not f:
            continue
        p = str(im.GetPath())
        role = None
        for name, role_name in (("base_color", "color"), ("normal", "normal"), ("specular_roughness", "roughness"), ("metalness", "metalness")):
            if p in feeding.get(name, ()):
                guess = role_of(f)
                role = role_name if guess in ("other", role_name) or (role_name == "roughness" and guess == "orm") else guess
                if role_name in ("roughness", "metalness") and guess == "orm":
                    role = "orm"
                break
        if role is None:
            role = role_of(f)
        if role == "height" or "ratio" in Path(f).name:
            out["extras"].setdefault("detail", []).append({"file": f, "role": role, "projected": projection_scale(stage, im)})
            continue
        t = {"file": f}
        ps = projection_scale(stage, im)
        if ps is not None:
            t["projected"] = ps
        if role in out["textures"]:
            # the town's plaster blends several scans; its own tat_* set is the wall's main colour
            if role == "color" and "/tat_" in f and "/tat_" not in out["textures"]["color"]["file"]:
                out["extras"].setdefault("more", []).append(dict(out["textures"]["color"], role=role))
                out["textures"]["color"] = t
                continue
            out["extras"].setdefault("more", []).append(dict(t, role=role))
            continue
        out["textures"][role] = t
    out["extras"]["nodes"] = len(shaders)
    return out


def prim_mesh(mesh, rel):
    """(positions (n,3), normals (n,3) or None, uv (n,2) or None, tri corner index (m,3)) with every corner its own vertex."""
    pts = mesh.GetPointsAttr().Get()
    counts = mesh.GetFaceVertexCountsAttr().Get()
    fvi = mesh.GetFaceVertexIndicesAttr().Get()
    if not pts or not counts or not fvi:
        return None
    pts = np.array(pts, dtype=np.float64)
    counts = np.array(counts, dtype=np.int64)
    fvi = np.array(fvi, dtype=np.int64)
    # triangle fan over each face, as corner indices
    starts = np.concatenate([[0], np.cumsum(counts)[:-1]])
    ntri = np.maximum(counts - 2, 0)
    face_of_tri = np.repeat(np.arange(len(counts)), ntri)
    k = np.arange(ntri.sum()) - np.repeat(np.cumsum(ntri) - ntri, ntri)
    s = starts[face_of_tri]
    tri = np.stack([s, s + k + 1, s + k + 2], axis=1)
    if (mesh.GetOrientationAttr().Get() == UsdGeom.Tokens.leftHanded) != (np.linalg.det(rel[:3, :3]) < 0):
        tri = tri[:, [0, 2, 1]]
    p = np.c_[pts[fvi], np.ones(len(fvi))] @ rel
    p = p[:, :3]
    nrm_rel = np.linalg.inv(rel[:3, :3]).T

    def corner(values, interp, indices=None):
        if values is None:
            return None
        v = np.array(values, dtype=np.float64)
        if indices is not None and len(indices):
            v = v[np.array(indices)]
        if interp in ("vertex", "varying"):
            return v[fvi] if len(v) >= len(pts) else None
        if interp == "faceVarying":
            return v if len(v) == len(fvi) else None
        if interp == "uniform":
            return v[np.repeat(np.arange(len(counts)), counts)]
        if interp == "constant":
            return np.repeat(v[:1], len(fvi), axis=0)
        return None

    api = UsdGeom.PrimvarsAPI(mesh)
    n = None
    pvn = api.GetPrimvar("normals")
    if pvn and pvn.HasValue():
        n = corner(pvn.Get(), pvn.GetInterpolation(), pvn.GetIndices() if pvn.IsIndexed() else None)
    elif mesh.GetNormalsAttr().HasValue():
        n = corner(mesh.GetNormalsAttr().Get(), mesh.GetNormalsInterpolation())
    if n is not None:
        n = n @ nrm_rel
        ln = np.linalg.norm(n, axis=1, keepdims=True)
        n = n / np.maximum(ln, 1e-12)
    uv = None
    for name in ("st", "uv", "st0", "UVMap", "map1"):
        pv = api.GetPrimvar(name)
        if pv and pv.HasValue():
            uv = corner(pv.Get(), pv.GetInterpolation(), pv.GetIndices() if pv.IsIndexed() else None)
            if uv is not None:
                break
    return p.astype(np.float32), (n.astype(np.float32) if n is not None else None), (uv.astype(np.float32) if uv is not None else None), tri


def export(key, row, out_dir):
    stage = Usd.Stage.Open(row["file"])
    root = stage.GetPrimAtPath(row["prim"]) if row["prim"] else stage.GetDefaultPrim()
    if not root and not row["prim"]:
        kids = [p for p in stage.GetPseudoRoot().GetChildren() if p.IsDefined()]
        root = kids[0] if len(kids) == 1 else None
    if not root:
        return {"error": f"no prim {row['prim'] or '<default>'} in {row['file']}"}
    xc = UsdGeom.XformCache()
    inv_root = np.linalg.inv(m44(xc.GetLocalToWorldTransform(root)))
    groups = {}  # material path -> lists
    mats = {}
    def take(prim, rel):
        mesh = UsdGeom.Mesh(prim)
        got = prim_mesh(mesh, rel)
        if got is None:
            return
        mat, _ = UsdShade.MaterialBindingAPI(prim).ComputeBoundMaterial()
        mk = str(mat.GetPath()) if mat else "none"
        if mk not in mats:
            mats[mk] = read_material(mat)
            if not mat:
                dc = mesh.GetDisplayColorAttr().Get()
                if dc:
                    mats[mk]["baseColorFactor"] = [float(dc[0][0]), float(dc[0][1]), float(dc[0][2]), 1]
        groups.setdefault(mk, []).append(got)

    it = iter(Usd.PrimRange(root, Usd.TraverseInstanceProxies()))
    for prim in it:
        img = UsdGeom.Imageable(prim)
        if img:
            purpose = img.ComputePurpose()
            if purpose in (UsdGeom.Tokens.proxy, UsdGeom.Tokens.guide) or img.ComputeVisibility() == UsdGeom.Tokens.invisible:
                it.PruneChildren()
                continue
        if prim.GetTypeName() == "PointInstancer":
            # a model built of instanced parts (the film models' kits): each part baked where it stands
            pi = UsdGeom.PointInstancer(prim)
            idx = np.array(pi.GetProtoIndicesAttr().Get() or [], dtype=np.int64)
            inst = np.array(pi.ComputeInstanceTransformsAtTime(Usd.TimeCode.Default(), Usd.TimeCode.Default(),
                                                               UsdGeom.PointInstancer.IncludeProtoXform), dtype=np.float64).reshape(-1, 4, 4)
            to_root = m44(xc.GetLocalToWorldTransform(prim)) @ inv_root
            for k, pp in enumerate(pi.GetPrototypesRel().GetTargets()):
                proto = stage.GetPrimAtPath(pp)
                inv_proto = np.linalg.inv(m44(xc.GetLocalToWorldTransform(proto)))
                for sub in Usd.PrimRange(proto, Usd.TraverseInstanceProxies()):
                    if sub.GetTypeName() != "Mesh":
                        continue
                    simg = UsdGeom.Imageable(sub)
                    if simg.ComputePurpose() in (UsdGeom.Tokens.proxy, UsdGeom.Tokens.guide):
                        continue
                    local = m44(xc.GetLocalToWorldTransform(sub)) @ inv_proto
                    for m in inst[idx == k]:
                        take(sub, local @ m @ to_root)
            it.PruneChildren()
            continue
        if prim.GetTypeName() != "Mesh":
            continue
        take(prim, m44(xc.GetLocalToWorldTransform(prim)) @ inv_root)
    if not groups:
        return {"error": "no meshes"}
    out_dir.mkdir(parents=True, exist_ok=True)
    P, N, UV, I, G = [], [], [], [], []
    has_n = all(g[1] is not None for gs in groups.values() for g in gs)
    has_uv = any(g[2] is not None for gs in groups.values() for g in gs)
    base = 0
    istart = 0
    mat_list = []
    for mk, gs in groups.items():
        mi = len(mat_list)
        mat_list.append(mats[mk])
        n_idx = 0
        for p, n, uv, tri in gs:
            P.append(p)
            if has_n:
                N.append(n)
            if has_uv:
                UV.append(uv if uv is not None else np.zeros((len(p), 2), np.float32))
            I.append((tri + base).astype(np.uint32))
            base += len(p)
            n_idx += tri.size
        G.append({"material": mi, "start": istart, "count": n_idx})
        istart += n_idx
    pos = np.concatenate(P)
    np.ascontiguousarray(pos).tofile(out_dir / "pos.f32")
    if has_n:
        np.ascontiguousarray(np.concatenate(N)).tofile(out_dir / "nrm.f32")
    if has_uv:
        uv = np.concatenate(UV)
        uv[:, 1] = 1.0 - uv[:, 1]  # glTF's v runs down
        np.ascontiguousarray(uv).tofile(out_dir / "uv.f32")
    np.concatenate(I).ravel().tofile(out_dir / "idx.u32")
    doc = {
        "key": key, "file": row["file"], "prim": row["prim"], "vertices": int(len(pos)), "triangles": int(istart // 3),
        "normals": has_n, "uv": has_uv, "bounds": [pos.min(0).tolist(), pos.max(0).tolist()],
        "groups": G, "materials": mat_list,
    }
    if row.get("tone"):
        doc["tone"] = row["tone"]
    (out_dir / "mesh.json").write_text(json.dumps(doc, indent=1))
    return {"triangles": doc["triangles"], "materials": len(mat_list)}


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--work", default=str(SHARED / "web" / "_work" / "models"))
    ap.add_argument("--keys", default="")
    ap.add_argument("--match", default="")
    ap.add_argument("--force", action="store_true")
    a = ap.parse_args()
    work = Path(a.work)
    src = json.loads((work / "sources.json").read_text())["models"]
    keys = [k for k in src if (not a.keys or k in a.keys.split(",")) and (not a.match or re.search(a.match, k))]
    report = {}
    t0 = time.time()
    for i, k in enumerate(keys):
        d = work / "geo" / safe(k)
        if not a.force and (d / "mesh.json").exists() and (d / "mesh.json").stat().st_mtime > Path(src[k]["file"]).stat().st_mtime:
            continue
        try:
            r = export(k, src[k], d)
        except Exception as e:  # one bad model must not stop the rest
            r = {"error": repr(e)}
        report[k] = r
        if "error" in r or i % 200 == 0:
            print(f"[{i + 1}/{len(keys)}] {k}: {r} ({time.time() - t0:.0f} s)", flush=True)
    rep = work / "meshes-report.json"
    old = json.loads(rep.read_text()) if rep.exists() else {}
    old.update(report)
    rep.write_text(json.dumps(old, indent=1))
    print(f"{len(report)} exported, {sum(1 for r in report.values() if 'error' in r)} errors, {time.time() - t0:.0f} s")


if __name__ == "__main__":
    main()
