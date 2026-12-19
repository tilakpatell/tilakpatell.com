"""The camera's response -> web/camera/<version>/develop.json: what the post pass needs to develop a frame as Houdini's do.

    python scripts/tatooine/port/camera_pack.py [--camera-py <path>]

Imports scripts/houdini/world/sky/camera.py (the lane's one response; claude/tatooine-weather-2 until it is on main: taken
from that branch with git when this checkout does not have it) and writes its constants and, for every setting of the
published sky, the meter reading (incident lux where the camera stands, in the sun), so the browser's twin
(src/tatooine/port/develop.js) is fed the same numbers. `check` holds sample pixels: the browser test
(develop.test.js) must reproduce them.
"""

import argparse
import importlib.util
import json
import subprocess
import sys
import tempfile
from pathlib import Path

import numpy as np

sys.path.insert(0, str(Path(__file__).parent))
import web  # noqa: E402

REPO = Path(__file__).resolve().parents[3]
BRANCH = "origin/claude/tatooine-weather-2"


def load_camera(path):
    if path is None:
        local = REPO / "scripts/houdini/world/sky/camera.py"
        if local.exists() and "def film_view" in local.read_text():
            path = local
        else:
            data = subprocess.run(["git", "show", f"{BRANCH}:scripts/houdini/world/sky/camera.py"], cwd=REPO, capture_output=True, check=True).stdout
            tmp = Path(tempfile.gettempdir()) / "tat_camera.py"
            tmp.write_bytes(data)
            path = tmp
    spec = importlib.util.spec_from_file_location("camera", path)
    m = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(m)
    return m, str(path)


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--camera-py")
    a = ap.parse_args()
    cam, src = load_camera(a.camera_py)
    sky = web.SHARED / "sky"
    ver = web.pointer(sky)
    settings = {}
    for s in ("morning", "noon", "sunset"):
        info = json.loads((sky / ver / s / "suns.json").read_text())
        settings[s] = {"levelLux": info["levelLux"], "skyOnLevelLux": info["skyOnLevelLux"], "sunsOnLevelLux": info["sunsOnLevelLux"],
                       "meterEvComp": info.get("meterEvComp", 0.0), "meterLuxInSun": cam.meter_lux(info, 1.0), "meterLuxInShade": cam.meter_lux(info, 0.0)}
    samples = [(0.05, 0.04, 0.03), (0.18, 0.18, 0.18), (0.5, 0.3, 0.15), (1.4, 1.0, 0.5), (0.01, 0.012, 0.02), (0.9, 0.9, 1.0)]
    check = [{"in": list(v), "film_view": [round(float(x), 6) for x in cam.film_view(np.array([[v]], np.float32))[0, 0]]} for v in samples]
    doc = {
        "from": "sky/camera.py (claude/tatooine-weather-2)", "skyVersion": ver, "whiteK": 5500, "knee": cam.KNEE, "film": cam.FILM,
        "whiteBalance": [round(float(x), 9) for x in cam.white_balance_matrix(5500).flatten()],
        "order": "white balance, scale = pi / lux * 2^evComp (a level 18% card at scene 0.18), film_view, sRGB",
        "settings": settings, "check": check,
    }
    d = web.version_dir("camera", ver)
    (d / "develop.json").write_text(json.dumps(doc, indent=1))
    web.publish("camera", ver, {"files": ["develop.json"], "camera_py": src.replace("\\", "/")})
    print("camera", ver, {k: round(v["meterLuxInSun"]) for k, v in settings.items()})


if __name__ == "__main__":
    main()
