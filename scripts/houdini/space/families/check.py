"""Checks of the solved families that need no Houdini: every family's
layouts are the same for the same seed, differ across seeds, stay inside the
box, and format into VEX with nothing left unfilled.

    python scripts/houdini/space/families/check.py
"""
import json
import os
import re
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import layouts  # noqa: E402
import vex  # noqa: E402


def inside(points, limit=1.0):
    return all(np.all(np.abs(np.asarray(p)) <= limit) for p in points)


def check():
    for family in layouts.FAMILIES:
        make = layouts.LAYOUTS[family]
        seen = set()
        for seed in range(1, 41):
            a, b = make(seed), make(seed)
            assert json.dumps(a) == json.dumps(b), (family, seed, "not the same twice")
            seen.add(json.dumps(a))
            assert a["family"] == family and len(a["tune"]) == 4
            assert abs(np.linalg.norm(a["star"]) - 1) < 1e-9, (family, seed)
            if family == "walls":
                assert inside([p["base"] for p in a["peaks"]] + [p["top"] for p in a["peaks"]] + [b_["at"] for b_ in a["bays"]], 0.95)
                assert a["star"][1] > 0.6 and a["star"][2] > 0, "the cluster is above the wall, in front of it"
            if family == "globules":
                cores = a["cores"]
                assert 3 <= len(cores) <= 7
                assert inside([c["at"] for c in cores], 0.8)
                assert inside([np.array(c["at"]) - np.array(a["star"]) * 0.55 for c in cores], 0.9), "a tail leaves the box"
            if family == "shells":
                assert inside([a["centre"]], 0.1) and 0.5 < a["radius"] < 0.7
                assert inside([c["at"] for c in a["clouds"]], 0.95)
            code = vex.cloud(a, vex.DEFAULTS[family])
            assert not re.search(r"%\(\w+\)", code), (family, "unfilled")
            if family != "shells":
                assert not re.search(r"%\(\w+\)", vex.settle(a, vex.DEFAULTS[family]))
                vex.EVAPORATE % vex.DEFAULTS[family]
        assert len(seen) == 40, (family, "seeds repeat")
    s = vex.DEFAULTS["shells"]
    vex.SHOCK % dict(s, tnow=1.0, layer=0.02)
    vex.ARRIVE % {"centre": vex.vec([0, 0, 0]), "h": 0.01}
    vex.RELAX % {"e": 0.01}
    print("families: layouts and VEX check out for 40 seeds each")


check()
