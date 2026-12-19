"""camera.py's film look keeps the meter's promise (an 18% card is sRGB 118, greys stay grey) and adds the colour.

  python scripts/houdini/world/sky/test_camera.py
"""
import os
import sys

import numpy as np

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import camera as C  # noqa: E402


def test_middle_grey_holds():
    v = C.film_view(np.full((1, 1, 3), 0.18))[0, 0]
    assert np.allclose(v * 255, 118, atol=1.0), v * 255


def test_greys_stay_grey():
    for x in (0.02, 0.1, 0.5, 2.0):
        v = C.film_view(np.full((1, 1, 3), x))[0, 0]
        assert np.ptp(v) < 2e-3, (x, v)


def test_shadows_deeper_ochre_richer():
    shadow = C.film_view(np.full((1, 1, 3), 0.04))[0, 0, 0]
    assert shadow < C.photo_view(np.full((1, 1, 3), 0.04))[0, 0, 0]
    ochre = np.array([[[0.22, 0.17, 0.12]]])
    f, p = C.film_view(ochre)[0, 0], C.photo_view(ochre)[0, 0]
    assert np.ptp(f) > 1.3 * np.ptp(p)


def test_meter_in_shade_between():
    info = {"levelLux": 37500.0, "skyOnLevelLux": 15000.0, "sunsOnLevelLux": 22500.0}
    assert C.meter_lux(info, 1.0) == 37500.0
    assert 15000.0 < C.meter_lux(info, 0.0) < 37500.0


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
