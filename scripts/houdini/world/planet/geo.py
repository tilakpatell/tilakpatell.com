"""Sphere geometry for a planet: great-circle walks, the region's tangent map, the cube's faces.

Degrees in, degrees out; metres for lengths; the radius is always passed in, never assumed.
"""
import math


def destination(lat, lon, bearing_deg, dist_m, R):
    """The point dist_m along the great circle from (lat, lon) at an initial bearing (clockwise from north)."""
    p1, l1, b, d = math.radians(lat), math.radians(lon), math.radians(bearing_deg), dist_m / R
    p2 = math.asin(math.sin(p1) * math.cos(d) + math.cos(p1) * math.sin(d) * math.cos(b))
    l2 = l1 + math.atan2(math.sin(b) * math.sin(d) * math.cos(p1), math.cos(d) - math.sin(p1) * math.sin(p2))
    return math.degrees(p2), (math.degrees(l2) + 540.0) % 360.0 - 180.0


def distance_bearing(lat1, lon1, lat2, lon2, R):
    """Great-circle distance in metres and initial bearing in degrees from point 1 to point 2."""
    p1, p2 = math.radians(lat1), math.radians(lat2)
    dl = math.radians(lon2 - lon1)
    # haversine: exact near zero, where the cosine form loses centimetres
    h = math.sin((p2 - p1) / 2) ** 2 + math.cos(p1) * math.cos(p2) * math.sin(dl / 2) ** 2
    d = 2 * math.asin(min(1.0, math.sqrt(h)))
    b = math.atan2(math.sin(dl) * math.cos(p2), math.cos(p1) * math.sin(p2) - math.sin(p1) * math.cos(p2) * math.cos(dl))
    return d * R, (math.degrees(b) + 360.0) % 360.0


def region_to_latlon(x, z, lat0, lon0, R):
    """Region metres (x east, z north of the centre) to latitude and longitude: azimuthal equidistant."""
    dist = math.hypot(x, z)
    if dist == 0:
        return lat0, lon0
    return destination(lat0, lon0, math.degrees(math.atan2(x, z)), dist, R)


def latlon_to_region(lat, lon, lat0, lon0, R):
    """The inverse of region_to_latlon."""
    d, b = distance_bearing(lat0, lon0, lat, lon, R)
    return d * math.sin(math.radians(b)), d * math.cos(math.radians(b))


def in_ellipse(lat, lon, clat, clon, radii_km, rot_deg, R):
    """Whether a point lies in an ellipse on the ground: radii in km, the first along bearing rot_deg."""
    x, z = latlon_to_region(lat, lon, clat, clon, R)
    a = math.radians(rot_deg)
    u = (x * math.sin(a) + z * math.cos(a)) / 1000.0
    v = (x * math.cos(a) - z * math.sin(a)) / 1000.0
    return (u / radii_km[0]) ** 2 + (v / radii_km[1]) ** 2 <= 1.0
