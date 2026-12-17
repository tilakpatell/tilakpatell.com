"""publish.py: a version is written whole, then the pointers; a published version is never written again.

  python scripts/houdini/world/sky/test_publish.py
"""
import json
import os
import sys
import tempfile

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import apply_aerial as AA  # noqa: E402
import publish as P  # noqa: E402

SUN = {"name": "Tatoo I", "direction": [0.9170619077103441, 0.30901699437494723, 0.2520038781728133], "elevationDeg": 18.0,
       "azimuthDeg": 105.4, "angularRadiusDeg": 0.33, "rgbLux": [65327.3, 51000.5, 31286.6], "normalLux": 52624.5}
SUN2 = dict(SUN, name="Tatoo II", rgbLux=[300.0, 40.0, -6.0], angularRadiusDeg=0.24)


def test_orient_matches_sky_usd():
    # the quaternion sky_usd.py (Gf.Rotation) wrote for the morning's Tatoo I
    q = P.orient(SUN["direction"])
    assert np.allclose(q, (0.7912028431991424, -0.19528304089850762, 0.5795365345265346, 0), atol=1e-9)


def test_negative_blue_clipped():
    text = "\n".join(P.lights_text({"suns": [SUN2]}, "./x.exr", 0))
    colour = [line for line in text.splitlines() if "inputs:color" in line][0]
    assert "-" not in colour.split("=")[1]


def test_publish_whole_then_pointer():
    with tempfile.TemporaryDirectory() as m:
        src, staging = os.path.join(m, "sky"), os.path.join(m, "staging")
        for s in ("morning", "noon"):
            os.makedirs(os.path.join(src, s))
            os.makedirs(os.path.join(staging, s))
            open(os.path.join(src, s, "dome.exr"), "wb").write(b"exr")
            json.dump({"suns": [SUN, SUN2], "levelLux": 37000.0}, open(os.path.join(src, s, "suns.json"), "w"))
            np.savez(os.path.join(src, s, f"aerial-{s}-1.7m.npz"), x=np.zeros(1))
            np.savez(os.path.join(src, s, f"aerial-{s}-120m.npz"), x=np.zeros(1))
            np.savez(os.path.join(staging, s, "shade-mouth-v2.npz"), x=np.zeros(1))
        final, meta = P.publish(m, "v002", src, staging, "mouth-v2")
        assert sorted(os.listdir(os.path.join(final, "rigs"))) == ["morning.usda", "noon.usda"]
        assert "@./v002/sky.usd@" in open(os.path.join(src, "sky.usd")).read()
        assert json.load(open(os.path.join(src, "current.json")))["version"] == "v002"
        assert AA.sky_dir(m, "noon") == os.path.join(src, "v002", "noon")
        rig = open(os.path.join(final, "rigs", "noon.usda")).read()
        assert "@../noon/dome.exr@" in rig and "variantSet" not in rig
        try:
            P.publish(m, "v002", src, staging, "mouth-v2")
            raise AssertionError("published twice")
        except SystemExit:
            pass


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
