"""Sinkage table: z for every reference load on every ground material.

Reads physics/materials.json (Bekker pressure-sinkage, Wong 2008) and writes
physics/sinkage.json. Plain python3 + json.

Env TAT_SHARED overrides the root (default C:/Users/tilak/tatooine-master).
Optional argv: [materials.json] [sinkage.json].
"""
import json
import math
import os
import sys

ROOT = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
SRC = sys.argv[1] if len(sys.argv) > 1 else os.path.join(ROOT, "physics", "materials.json")
DST = sys.argv[2] if len(sys.argv) > 2 else os.path.join(ROOT, "physics", "sinkage.json")


def r4(x):
    """Round to 4 significant figures."""
    if x == 0 or not math.isfinite(x):
        return x
    return round(x, 3 - int(math.floor(math.log10(abs(x)))))


def cell(load, mat, max_sink):
    if load.get("hover"):
        fx, fy = load["footprintM"]
        p = load["massKg"] * 9.81 / 1000.0 / (fx * fy)
        return {"hover": True, "pKPa": r4(p), "z": 0, "rimHeightM": 0, "rimWidthM": 0}

    area = load["contactAreaM2"]
    b = load["bM"]
    p = load["massKg"] * 9.81 * load["peakFactor"] / load["contacts"] / area / 1000.0
    out = {"pKPa": r4(p)}
    bek = mat.get("bekker")
    crust = mat.get("crust")
    z = 0.0
    if bek is None:
        z = 0.0
    elif crust and p < crust["breakKPa"]:
        z = 0.0
        out["crustHolds"] = True
    else:
        z = (p / (bek["kc"] / b + bek["kphi"])) ** (1.0 / bek["n"])
        layer = mat.get("layerDepthM")
        if layer is not None and layer < max_sink:
            if z > layer:                      # a wet layer over firm ground: nothing sinks below it
                z = layer
                out["layerLimited"] = True
        elif z > max_sink:
            z = max_sink
            out["clamped"] = True

    # rim width: scaled by sinkage, but never narrower than 3 grains (d50) or 5 mm
    d50 = (mat.get("d50mm") or 0.0) / 1000.0
    rim_w = max(mat.get("rimWidthOverSink", 0.0) * z, 3.0 * d50, 0.005) if z > 0 else 0.0
    perimeter = 2.0 * (b + area / b)
    volume = area * z
    rim_h = mat.get("displace", 0.0) * volume / (perimeter * rim_w) if rim_w > 0 else 0.0
    out["z"] = r4(z)
    out["rimHeightM"] = r4(rim_h)
    out["rimWidthM"] = r4(rim_w)
    return out


def main():
    with open(SRC) as f:
        d = json.load(f)
    max_sink = d["realtime"]["maxSinkM"]
    loads = {k: v for k, v in d["loads"].items() if not k.startswith("about")}
    mats = d["materials"]
    table = {}
    for ln, load in loads.items():
        table[ln] = {mn: cell(load, m, max_sink) for mn, m in mats.items()}
    out = {
        "about": "Sinkage of every reference load on every ground material, made by sinkage.py from materials.json v001 (Bekker pressure-sinkage; crust holds below breakKPa; z clamped to realtime.maxSinkM).",
        "units": {"p": "kPa", "z": "m"},
        "table": table,
    }
    os.makedirs(os.path.dirname(DST), exist_ok=True)
    with open(DST, "w") as f:
        json.dump(out, f, indent=1)
        f.write("\n")

    names = list(mats)
    print("z in cm (* = crust holds, ! = clamped, ^ = limited by the layer depth); rows loads, cols materials")
    print("%-12s" % "" + "".join("%11s" % n for n in names))
    for ln in loads:
        row = ""
        for mn in names:
            c = table[ln][mn]
            s = "%.1f" % (c["z"] * 100)
            if c.get("crustHolds"):
                s += "*"
            if c.get("clamped"):
                s += "!"
            if c.get("layerLimited"):
                s += "^"
            row += "%11s" % s
        print("%-12s" % ln + row)
    print("wrote", DST)


if __name__ == "__main__":
    main()
