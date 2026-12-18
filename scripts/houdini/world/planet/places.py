"""Turns a planet recipe's places into latitudes and longitudes: planet/places.json.

    python scripts/houdini/world/planet/places.py <recipe planet.json> <out places.json>

A place is given one of five ways, all read from the recipe (this file holds no world's numbers):
  - {"anchor": id}: an anchor's region coordinates;
  - {"regionX": m, "regionZ": m}: metres east and north of the region's centre;
  - {"fromAnchor": id, "bearingDeg": b, "distanceKm": d}: a great-circle walk from an anchor;
  - {"fromPlace": id, "bearingDeg": b, "distanceKm": d}: a walk from a place given earlier in the list;
  - {"lat": deg, "lon": deg}: where a map already put it.
A place may carry "window": the land made where it stands, {"km4": side at 4 m, "km1": side at 1 m}; the
row then gives each window's square in the region's chart, so the land lane cuts it where the place is.
An area is a place with "area" in place of "at": its centre given as above, and two radii in km,
the first along the bearing "rotDeg" (clockwise from north), the second across it.

Region metres become latitude and longitude on the sphere by the region's own map: the region is
a plane tangent at its centre, with z to true north (an azimuthal equidistant map, the same as
geo.region_to_latlon). Over 12 km from the centre it differs from the sphere by under 1 cm.
"""
import json
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import geo  # noqa: E402


def resolve_centre(spec, recipe, anchors_ll, done=None):
    R = recipe["body"]["radiusKm"] * 1000.0
    reg = recipe["region"]
    if "lat" in spec:
        return spec["lat"], spec["lon"]
    if "fromPlace" in spec:
        lat, lon = done[spec["fromPlace"]]
        return geo.destination(lat, lon, spec["bearingDeg"], spec["distanceKm"] * 1000.0, R)
    if "anchor" in spec:
        return anchors_ll[spec["anchor"]]
    if "regionX" in spec:
        return geo.region_to_latlon(spec["regionX"], spec["regionZ"], reg["centreLatDeg"], reg["centreLonDeg"], R)
    if "fromAnchor" in spec:
        lat, lon = anchors_ll[spec["fromAnchor"]]
        return geo.destination(lat, lon, spec["bearingDeg"], spec["distanceKm"] * 1000.0, R)
    raise ValueError(f"a place needs lat, anchor, regionX, fromAnchor or fromPlace: {spec}")


def build(recipe):
    R = recipe["body"]["radiusKm"] * 1000.0
    reg = recipe["region"]
    anchors_ll = {
        k: geo.region_to_latlon(a["regionX"], a["regionZ"], reg["centreLatDeg"], reg["centreLonDeg"], R)
        for k, a in recipe["anchors"].items()
    }
    out, done = [], {}
    # a place may walk from one listed after it: resolve in passes, each place once its parent is known
    todo = list(recipe["places"])
    while todo:
        left = []
        for p in todo:
            spec = p.get("at") or p.get("area")
            if spec.get("fromPlace") and spec["fromPlace"] not in done:
                left.append(p)
                continue
            done[p["id"]] = resolve_centre(spec, recipe, anchors_ll, done)
        if len(left) == len(todo):
            raise ValueError("places walk from unknown or circular parents: " + ", ".join(p["id"] for p in left))
        todo = left
    for p in recipe["places"]:
        spec = p.get("at") or p.get("area")
        lat, lon = done[p["id"]]
        row = {
            "id": p["id"], "name": p["name"], "lat": round(lat, 5), "lon": round(lon, 5),
            "on": p["on"], "kind": p["kind"], "sources": p["sources"],
        }
        x, z = geo.latlon_to_region(lat, lon, reg["centreLatDeg"], reg["centreLonDeg"], R)
        row["regionX"], row["regionZ"] = round(x, 1), round(z, 1)
        if "area" in p:
            row["area"] = {"radiiKm": spec["radiiKm"], "rotDeg": spec.get("rotDeg", 0)}
        if "note" in p:
            row["note"] = p["note"]
        if "window" in p:
            w = {}
            for key, cell in (("km4", 4.0), ("km1", 1.0)):
                if key in p["window"]:
                    side = p["window"][key] * 1000.0
                    w[key] = {"cellM": cell, "sideM": side, "x0": round(x - side / 2, 1), "z0": round(z - side / 2, 1)}
            row["window"] = w
        out.append(row)
    # which areas each place stands in, for the check against the sources
    areas = [r for r in out if "area" in r]
    for r in out:
        r["inside"] = [a["id"] for a in areas if a is not r and geo.in_ellipse(
            r["lat"], r["lon"], a["lat"], a["lon"], a["area"]["radiiKm"], a["area"]["rotDeg"], R)]
    return {
        "what": "every named place on Tatooine: latitude and longitude (degrees, north and east), what it stands on, and its sources",
        "by": "tat-planet",
        "made": "scripts/houdini/world/planet/places.py from scripts/houdini/world/recipes/tatooine/planet.json",
        "radiusKm": recipe["body"]["radiusKm"],
        "region": {"centreLatDeg": reg["centreLatDeg"], "centreLonDeg": reg["centreLonDeg"], "sizeM": reg["sizeM"],
                    "map": "azimuthal equidistant about the centre, x east, z true north, metres"},
        "kinds": "film, canon, legends, real or ours: as sizes.json",
        "places": out,
    }


def main():
    recipe = json.loads(Path(sys.argv[1]).read_text(encoding="utf-8"))
    data = build(recipe)
    dst = Path(sys.argv[2])
    tmp = dst.with_suffix(".new.json")
    tmp.write_text(json.dumps(data, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
    tmp.replace(dst)
    for r in data["places"]:
        km = math.hypot(r["regionX"], r["regionZ"]) / 1000
        print(f'{r["id"]:18s} {r["lat"]:9.4f} {r["lon"]:9.4f} {km:7.1f} km  in {",".join(r["inside"]) or "-"}')


if __name__ == "__main__":
    main()
