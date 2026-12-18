"""The planet map for the page: Astra's height tiles of planet/map/<current>, as the web reads them.

    python scripts/tatooine/port/planet/planet_tiles.py

The published map (scripts/houdini/world/planet/publish.py) already writes the browser's tiles
(tiles/<L>/<face>/<tj>_<ti>.h.bin, uint16, read by src/astra/planet/mapworld.js), so the export is the
tiles and meta.json, linked (hard links, a copy where a link cannot be made) into
<shared>/web/planet/<version>/, and a row 'planet' in web/manifest.json. The ground past the land
(src/tatooine/land/planetTiles.js) reads them, so the region, the plains and the globe are one world.
"""

import json
import os
import shutil
import time
from pathlib import Path

SHARED = Path(os.environ.get("TAT_SHARED", Path.home() / "tatooine-master"))


def main():
    src_root = SHARED / "planet" / "map"
    version = json.loads((src_root / "current.json").read_text())["version"]
    src = src_root / version
    out = SHARED / "web" / "planet" / version
    meta = json.loads((src / "meta.json").read_text())
    suffixes = ["h.bin", "m.png", "w.png"]
    keys = sorted(f.relative_to(src / "tiles").as_posix()[:-6] for f in (src / "tiles").rglob("*.h.bin"))
    n = len(keys)
    if not n or n != meta["tiles"]["count"]:
        raise ValueError(f"incomplete planet: {n} height tiles")
    linked = 0
    for key in keys:
        for suffix in suffixes:
            relative = Path("tiles") / f"{key}.{suffix}"
            original, dst = src / relative, out / relative
            if not original.is_file():
                raise FileNotFoundError(original)
            dst.parent.mkdir(parents=True, exist_ok=True)
            if not dst.exists():
                try:
                    os.link(original, dst)
                    linked += 1
                except OSError:
                    shutil.copy2(original, dst)
    for name in ("meta.json", "heights.json"):
        shutil.copy2(src / name, out / name)
    (out / "coverage.json").write_text(json.dumps(keys, separators=(",", ":")))
    wm_path = SHARED / "web" / "manifest.json"
    wm = json.loads(wm_path.read_text())
    wm["parts"]["planet"] = {"version": version, "path": f"planet/{version}", "made": time.strftime("%Y-%m-%dT%H:%M:%SZ", time.gmtime()),
                             "files": ["meta.json", "heights.json", "coverage.json"] + [f"tiles/<L>/<face>/<tj>_<ti>.{suffix}" for suffix in suffixes],
                             "tiles": n, "coverage": "coverage.json", "channels": meta["masks"]["channels"],
                             "from": f"planet/map/{version}", "reader": "src/astra/planet/mapworld.js"}
    tmp = wm_path.with_suffix(".planet.tmp")
    tmp.write_text(json.dumps(wm, indent=1))
    os.replace(tmp, wm_path)
    print(f"{n} tiles ({linked} linked) under {out}")


if __name__ == "__main__":
    main()
