"""Everything that stands on the land, read out of the Houdini world's USD: which model stands where.

Run with hython (it has pxr):

    hython scripts/tatooine/port/models/placements.py [--out DIR] [--only NAME,...]

It reads every source named in SOURCES (the placement, walls and town USDs, the hero models and the film models'
context, each through its pointer), walks each one and sorts what it finds into models:

- a PointInstancer: one instance per point, of the prototype its protoIndex names;
- an instanceable prim (the walls' kit pieces, the hero models): one instance of its prototype;
- a prim that references another file (a film model, a house): one instance of that file;
- plain meshes left over (a town piece made in place): one model of its own, placed once.

A model is keyed by where its geometry lives: a published model's folder without its version
(`models/vaporator`, `town/houses/cantina`), or `<source>/<prim name>` for one made inline. Its geometry is read later
by meshes.py from `file` and `prim` (both written here), in the frame of that prim with the prim's own transform left
out; an instance's matrix maps that frame into the stage frame (x east, y up, z = -north, metres).

Out, under DIR (default <shared>/web/_work/models):
    sources.json                { models: { key: { file, prim, count, raw, from: [source...], tone? } }, made, sources }
    raw/<safe key>.f32          float32 rows of 12: the 4x3 of each instance's matrix, row-major as USD writes it
                                (rows: x axis, y axis, z axis, translation), so p_world = [p, 1] * M.
"""

import argparse
import json
import os
import re
import sys
import time
from pathlib import Path

import numpy as np
from pxr import Gf, Sdf, Usd, UsdGeom

SHARED = Path(os.environ.get("TAT_SHARED", Path.home() / "tatooine-master")).resolve()


def pointed(part):
    """A part's published USD through its current.json (its `path`, or <version>/<name>.usd)."""
    d = SHARED / part
    cur = json.loads((d / "current.json").read_text())
    if cur.get("path"):
        return d / cur["path"]
    v = cur["version"]
    found = sorted((d / v).glob("*.usd*"))
    return found[0]


def newest_stage_context():
    full = SHARED / "stage" / "full"
    vs = sorted(p for p in full.glob("v[0-9][0-9][0-9]") if (p / "context.usda").exists())
    return vs[-1] / "context.usda" if vs else None


def town_translate():
    st = Usd.Stage.Open(str(SHARED / "town" / "town.usd"), Usd.Stage.LoadNone)
    t = st.GetPrimAtPath("/World/Town").GetCustomData()["tat"]["regionTranslate"]
    return Gf.Vec3d(t)


# (name, file, roots, extra world translate or None)
def sources():
    tt = town_translate()
    out = [
        ("mouth-v3", SHARED / "placement" / "mouth-v3.usd", ["/World"], None),
        ("homestead", SHARED / "placement" / "homestead.usd", ["/World"], None),
        ("mos_espa", SHARED / "placement" / "mos_espa.usd", ["/World"], None),
        ("region", SHARED / "placement" / "region.usd", ["/World"], None),
        ("mos_eisley", SHARED / "placement" / "mos_eisley.usd", ["/World"], None),
        ("walls-mouth-v3", pointed("walls/mouth-v3"), ["/World"], None),
        ("walls-region", pointed("walls/region"), ["/World"], None),
        ("town-bays", SHARED / "town" / "town.usd", ["/World/Town/Bays", "/World/Town/Landmarks/market_spire"], tt),
        ("town-hero", SHARED / "town" / "hero.usda", ["/World/Town/Hero"], tt),
    ]
    ctx = newest_stage_context()
    if ctx:
        out.append(("context", ctx, ["/World/Context"], None))
        # the figure for scale before every shot camera (tat-scene's figures.usda): the person stands there
        if (ctx.parent / "figures.usda").exists():
            out.append(("figures", ctx.parent / "figures.usda", ["/World"], None))
    return out


def rel_key(asset):
    """`models/vaporator` from .../tatooine-master/models/vaporator/v001/vaporator.usd (versions and file dropped)."""
    p = Path(asset).resolve()
    try:
        r = p.relative_to(SHARED)
    except ValueError:
        return None
    parts = list(r.parts[:-1])
    while parts and re.fullmatch(r"v\d{3}", parts[-1]):
        parts.pop()
    if not parts:
        return r.stem
    if parts[-1] != r.stem:
        parts.append(r.stem)
    return "/".join(parts)


def strongest_ref(prim):
    """The asset path of the strongest external reference or payload on the prim, resolved against its layer."""
    for spec in prim.GetPrimStack():
        items = list(spec.referenceList.GetAddedOrExplicitItems()) + list(spec.payloadList.GetAddedOrExplicitItems())
        for r in items:
            if r.assetPath:
                return Sdf.ComputeAssetPathRelativeToLayer(spec.layer, r.assetPath)
    return None


def safe(key):
    return re.sub(r"[^A-Za-z0-9_.-]+", "__", key)


def m44(m):
    return np.array(m, dtype=np.float64).reshape(4, 4)


class Collect:
    def __init__(self):
        self.models = {}  # key -> { file, prim, from:set, mats:[np (n,4,4)] , tone }

    def add(self, key, file, prim, source, mats, extra=None):
        row = self.models.get(key)
        if row is None:
            row = self.models[key] = {"file": str(file), "prim": str(prim), "from": set(), "mats": []}
        row["from"].add(source)
        row["mats"].append(np.asarray(mats, dtype=np.float64).reshape(-1, 4, 4))
        if extra:
            row.update(extra)


def tat(prim):
    cd = prim.GetCustomData()
    return cd.get("tat") if cd else None


def model_of(prim, src_name, src_file):
    """(key, file, prim path) for a prototype or a referencing prim."""
    asset = strongest_ref(prim)
    if asset and Path(asset).suffix.startswith(".usd") and Path(asset).exists():
        key = rel_key(asset)
        if key:
            return key, asset, ""
    return f"{src_name}/{prim.GetParent().GetName()}/{prim.GetName()}", src_file, str(prim.GetPath())


def walk(stage, root, src_name, src_file, pre, col, skip):
    xc = UsdGeom.XformCache()
    it = iter(Usd.PrimRange(root, Usd.TraverseInstanceProxies(Usd.PrimIsActive & Usd.PrimIsLoaded & ~Usd.PrimIsAbstract)))
    for prim in it:
        if prim == root:
            continue
        name = prim.GetName()
        if name in skip or not prim.IsActive():
            it.PruneChildren()
            continue
        img = UsdGeom.Imageable(prim)
        if img and img.ComputeVisibility() == UsdGeom.Tokens.invisible:
            it.PruneChildren()
            continue
        t = prim.GetTypeName()
        if t in ("Camera", "Material", "Shader") or prim.GetName() == "Looks":
            it.PruneChildren()
            continue
        if t == "PointInstancer":
            pi = UsdGeom.PointInstancer(prim)
            protos = pi.GetPrototypesRel().GetTargets()
            idx = np.array(pi.GetProtoIndicesAttr().Get() or [], dtype=np.int64)
            if len(idx) == 0:
                it.PruneChildren()
                continue
            inst = np.array(pi.ComputeInstanceTransformsAtTime(Usd.TimeCode.Default(), Usd.TimeCode.Default(),
                                                               UsdGeom.PointInstancer.IncludeProtoXform), dtype=np.float64).reshape(-1, 4, 4)
            world = m44(xc.GetLocalToWorldTransform(prim)) @ pre
            for k, pp in enumerate(protos):
                sel = idx == k
                if not sel.any():
                    continue
                proto = stage.GetPrimAtPath(pp)
                key, file, ppath = model_of(proto, src_name, src_file)
                if ppath == "" and not file:
                    continue
                extra = None
                tt = tat(proto)
                if tt and "tone" in tt:
                    extra = {"tone": [float(x) for x in tt["tone"]]}
                col.add(key, file, ppath, src_name, inst[sel] @ world, extra)
            it.PruneChildren()
            continue
        if prim.IsInstance() or (t in ("Xform", "") and strongest_ref(prim)):
            key, file, ppath = model_of(prim, src_name, src_file)
            if prim.IsInstance() and ppath:
                # an inline instanceable prim: the prototype is the same subtree as this prim
                key = f"{src_name}/proto/{prim.GetPrototype().GetPath().name}"
                col.models.setdefault(key, {"file": str(src_file), "prim": ppath, "from": set(), "mats": []})
            # the geometry is read in this prim's frame without its own ops
            local = m44(xc.GetLocalToWorldTransform(prim))
            col.add(key, file, ppath, src_name, (local @ pre)[None])
            it.PruneChildren()
            continue
        if t == "Mesh":
            parent = prim.GetParent()
            key = f"{src_name}/{parent.GetName()}"
            world = m44(xc.GetLocalToWorldTransform(parent)) @ pre
            if key not in col.models:
                col.add(key, src_file, str(parent.GetPath()), src_name, world[None])
            it.PruneChildren()
            continue


def replaced_houses():
    """Plan houses the hero models stand in for (hero.usda's `replaces`)."""
    st = Usd.Stage.Open(str(SHARED / "town" / "hero.usda"), Usd.Stage.LoadNone)
    out = set()
    for p in st.Traverse():
        t = tat(p)
        if t and t.get("replaces"):
            out.add(t["replaces"].replace("-", "_"))
    return out


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--out", default=str(SHARED / "web" / "_work" / "models"))
    ap.add_argument("--only", default="")
    a = ap.parse_args()
    out = Path(a.out)
    (out / "raw").mkdir(parents=True, exist_ok=True)
    only = set(x for x in a.only.split(",") if x)
    hero_off = replaced_houses()
    col = Collect()
    used = []
    for name, file, roots, translate in sources():
        if only and name not in only:
            continue
        t0 = time.time()
        stage = Usd.Stage.Open(str(file))
        pre = np.eye(4)
        if translate is not None:
            pre[3, :3] = [translate[0], translate[1], translate[2]]
        skip = hero_off if name == "mos_eisley" else set()
        skip = skip | {"Scale", "Cameras", "figure"} if name == "context" else skip
        before = sum(sum(len(m) for m in r["mats"]) for r in col.models.values())
        for r in roots:
            p = stage.GetPrimAtPath(r)
            if p:
                walk(stage, p, name, str(file), pre, col, skip)
        after = sum(sum(len(m) for m in r["mats"]) for r in col.models.values())
        used.append({"name": name, "file": str(file), "instances": after - before})
        print(f"{name}: {after - before} instances, {time.time() - t0:.0f} s", flush=True)

    doc = {"made": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()), "sources": used, "models": {}}
    if only and (out / "sources.json").exists():
        # a partial run keeps every other source's models
        old = json.loads((out / "sources.json").read_text())
        doc["models"] = {k: v for k, v in old["models"].items() if not set(v["from"]) & only}
        doc["sources"] = [s for s in old["sources"] if s["name"] not in only] + used
    for key, r in sorted(col.models.items()):
        mats = np.concatenate(r["mats"]) if r["mats"] else np.zeros((0, 4, 4))
        rows = mats[:, :, :3].reshape(-1, 12).astype(np.float32)
        fn = f"raw/{safe(key)}.f32"
        rows.tofile(out / fn)
        row = {"file": r["file"], "prim": r["prim"], "count": int(len(rows)), "raw": fn, "from": sorted(r["from"])}
        if "tone" in r:
            row["tone"] = r["tone"]
        doc["models"][key] = row
    (out / "sources.json").write_text(json.dumps(doc, indent=1))
    print(f"{len(doc['models'])} models, {sum(m['count'] for m in doc['models'].values())} instances -> {out}")


if __name__ == "__main__":
    main()
