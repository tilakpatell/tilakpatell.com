"""Tests for geo.py: python scripts/houdini/world/planet/test_geo.py (plain asserts, no framework)."""
import math
import sys
from pathlib import Path

sys.path.insert(0, str(Path(__file__).resolve().parent))
import geo  # noqa: E402

R = 5232.5e3


def close(a, b, tol):
    return abs(a - b) <= tol


def test_walk_and_back():
    for lat, lon, b, d in [(33.6, 8.0, 295, 136e3), (-70, 170, 10, 900e3), (0, 0, 90, 1000e3)]:
        lat2, lon2 = geo.destination(lat, lon, b, d, R)
        d2, b2 = geo.distance_bearing(lat, lon, lat2, lon2, R)
        assert close(d2, d, 0.01), (d2, d)
        assert close((b2 - b + 540) % 360 - 180, 0, 1e-6), (b2, b)


def test_quarter_circle():
    lat2, _ = geo.destination(0, 0, 0, math.pi * R / 2, R)
    assert close(lat2, 90, 1e-9)


def test_region_round_trip():
    for x, z in [(3000, -3600), (-12288, 12288), (0, 0), (250e3, -40e3)]:
        lat, lon = geo.region_to_latlon(x, z, 33.6, 8.0, R)
        x2, z2 = geo.latlon_to_region(lat, lon, 33.6, 8.0, R)
        assert close(x2, x, 1e-3) and close(z2, z, 1e-3), (x, z, x2, z2)


def test_region_north_is_north():
    lat, lon = geo.region_to_latlon(0, 10000, 33.6, 8.0, R)
    assert lat > 33.6 and close(lon, 8.0, 1e-9)


def test_ellipse():
    c = (33.6, 8.0)
    on_axis = geo.destination(*c, 30, 99e3, R)
    off_axis = geo.destination(*c, 120, 51e3, R)
    assert geo.in_ellipse(*on_axis, *c, [100, 50], 30, R)
    assert not geo.in_ellipse(*off_axis, *c, [100, 50], 30, R)


if __name__ == "__main__":
    for name, fn in list(globals().items()):
        if name.startswith("test_"):
            fn()
            print("ok", name)
