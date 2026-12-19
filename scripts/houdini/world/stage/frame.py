"""The frame every part of a world shares, as plain maths (no Houdini, no USD).

Land data is x east, z north, metres from the region's centre. USD and
Houdini are Y-up: (x, y, z) = (east, up, -north), metersPerUnit 1. Sun
azimuth is degrees clockwise from north, elevation degrees above level.
Lens lengths are for a full-frame sensor, 36 mm wide.

Tested by test_frame.py (python -m unittest, from this folder).
"""
import math

SENSOR_WIDTH_MM = 36.0


def to_usd(east, north, up):
    """A point in the region's frame to USD's (x, y, z)."""
    return (float(east), float(up), -float(north))


def from_usd(x, y, z):
    """USD's (x, y, z) back to (east, north, up)."""
    return (float(x), -float(z), float(y))


def sun_direction(azimuth_deg, elevation_deg):
    """The unit vector toward a sun, in USD's frame."""
    az, el = math.radians(azimuth_deg), math.radians(elevation_deg)
    east = math.sin(az) * math.cos(el)
    north = math.cos(az) * math.cos(el)
    return (east, math.sin(el), -north)


def distant_light_rotate_xyz(azimuth_deg, elevation_deg):
    """xformOp:rotateXYZ for a UsdLux DistantLight, which shines down its
    own -Z: the angles that turn -Z to point away from the sun."""
    # rotate X by -elevation tips -Z down to the light's travel; then Y turns it.
    # -Z rotated about Y by a points to (-sin a, 0, -cos a); we want the light
    # to travel from the sun, i.e. toward -sun_direction.
    return (-float(elevation_deg), 180.0 - float(azimuth_deg), 0.0)


def rotate_xyz_apply(rx, ry, rz, v):
    """Apply xformOp:rotateXYZ (X first, then Y, then Z) to a vector."""
    x, y, z = v
    a = math.radians(rx)
    y, z = y * math.cos(a) - z * math.sin(a), y * math.sin(a) + z * math.cos(a)
    b = math.radians(ry)
    x, z = x * math.cos(b) + z * math.sin(b), -x * math.sin(b) + z * math.cos(b)
    c = math.radians(rz)
    x, y = x * math.cos(c) - y * math.sin(c), x * math.sin(c) + y * math.cos(c)
    return (x, y, z)


def _sub(a, b):
    return tuple(p - q for p, q in zip(a, b))


def _cross(a, b):
    return (a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0])


def _norm(a):
    n = math.sqrt(sum(p * p for p in a))
    if n == 0:
        raise ValueError('zero-length vector')
    return tuple(p / n for p in a)


def look_at(eye, target, up=(0.0, 1.0, 0.0)):
    """A camera's local-to-world matrix (row-major, USD's row-vector
    convention: the last row is the translation) that sits at `eye` and
    looks down its -Z at `target`, both in USD's frame."""
    fwd = _norm(_sub(target, eye))
    right = _norm(_cross(fwd, up))
    true_up = _cross(right, fwd)
    back = tuple(-p for p in fwd)
    return (
        (right[0], right[1], right[2], 0.0),
        (true_up[0], true_up[1], true_up[2], 0.0),
        (back[0], back[1], back[2], 0.0),
        (float(eye[0]), float(eye[1]), float(eye[2]), 1.0),
    )


def horizontal_fov_deg(focal_mm, sensor_mm=SENSOR_WIDTH_MM):
    return math.degrees(2 * math.atan(sensor_mm / (2 * focal_mm)))


def vertical_aperture_mm(width_px, height_px, sensor_mm=SENSOR_WIDTH_MM):
    return sensor_mm * height_px / width_px


def pitch_deg(eye, target):
    """How far a camera at eye looks above (+) or below (-) level, USD frame."""
    d = _sub(target, eye)
    return math.degrees(math.atan2(d[1], math.hypot(d[0], d[2])))
