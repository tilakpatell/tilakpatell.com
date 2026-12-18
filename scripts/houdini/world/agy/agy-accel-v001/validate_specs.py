"""Validate planet-spec JSON files against planet-spec.schema.json (stdlib + optional jsonschema)."""
from __future__ import annotations

import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent


def fallback_validate(doc: dict, schema: dict) -> list[str]:
    errs: list[str] = []
    for k in schema["required"]:
        if k not in doc:
            errs.append(f"missing required top key: {k}")
    if doc.get("schema") != "world.planet-spec.v1":
        errs.append("bad schema const")
    extra = set(doc) - set(schema["properties"])
    if extra:
        errs.append(f"unexpected top keys: {sorted(extra)}")
    for k in ("masterDir", "recipeFile", "surfacesDir", "paletteSource", "workDir"):
        if not doc.get("paths", {}).get(k):
            errs.append(f"missing paths.{k}")
    if len(doc.get("materials", {}).get("physicsClasses", [])) > 7:
        errs.append("physicsClasses exceeds v003/v004 byte range (max 7)")
    if len(doc.get("biomeFamilies", [])) < 1:
        errs.append("biomeFamilies empty")
    if doc.get("body", {}).get("radiusKm", 0) <= 100:
        errs.append("body.radiusKm out of range")
    return errs


def main() -> int:
    schema = json.loads((HERE / "planet-spec.schema.json").read_text(encoding="utf-8"))
    try:
        import jsonschema  # type: ignore[import-not-found]
        use_js = True
    except ImportError:
        use_js = False

    targets = [HERE / "tatooine.planet.json", HERE / "kryos.planet.json"]
    ok = True
    for p in targets:
        doc = json.loads(p.read_text(encoding="utf-8"))
        if use_js:
            jsonschema.validate(doc, schema)
            errs: list[str] = []
        else:
            errs = fallback_validate(doc, schema)
        print(f"{p.name}: {'PASS' if not errs else 'FAIL'} (validator={'jsonschema' if use_js else 'stdlib'}) {errs}")
        if errs:
            ok = False
    return 0 if ok else 1


if __name__ == "__main__":
    sys.exit(main())
