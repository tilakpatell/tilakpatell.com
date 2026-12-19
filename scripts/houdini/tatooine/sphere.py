"""Tatooine as a sphere (FINISH.md, "The sphere"): every land tile is a chart on it.

Radius 5,232.5 km. The chart is azimuthal equidistant about lat 33.6, lon 8.0 (metres of arc): x east, z true north, a
point's distance from the anchor in the chart is its great-circle distance on the sphere, and its bearing is the chart's
angle. Heights are radial, metres above the datum sphere. Astra's flight chart (src/lib/land/flight/sphere.js, chartOf)
is the same map with -z north: the converter is the only place the sign flips.
"""
import math

import numpy as np

RADIUS_M = 5232500.0
ANCHOR = (33.6, 8.0)                      # lat, lon, degrees
CHART = {'kind': 'azimuthal equidistant (the exponential map)', 'anchorLatDeg': ANCHOR[0], 'anchorLonDeg': ANCHOR[1],
         'radiusM': RADIUS_M, 'units': 'metres of arc', 'x': 'east', 'z': 'true north (Astra chartOf: -z north)',
         'heights': 'radial, metres above the datum sphere of radius radiusM'}


def to_latlon(x, z, anchor=ANCHOR, R=RADIUS_M):
    """Chart (x east, z north, metres of arc) to latitude and longitude in degrees."""
    x, z = np.asarray(x, np.float64), np.asarray(z, np.float64)
    p0, l0 = math.radians(anchor[0]), math.radians(anchor[1])
    c = np.hypot(x, z) / R                                       # the angle from the anchor
    az = np.arctan2(x, z)                                        # the bearing, clockwise from north
    lat = np.arcsin(np.sin(p0) * np.cos(c) + np.cos(p0) * np.sin(c) * np.cos(az))
    lon = l0 + np.arctan2(np.sin(az) * np.sin(c) * np.cos(p0), np.cos(c) - np.sin(p0) * np.sin(lat))
    return np.degrees(lat), np.degrees(lon)


def to_chart(lat, lon, anchor=ANCHOR, R=RADIUS_M):
    """Latitude and longitude in degrees to the chart."""
    p, l = np.radians(lat), np.radians(lon)
    p0, l0 = math.radians(anchor[0]), math.radians(anchor[1])
    cosc = np.clip(np.sin(p0) * np.sin(p) + np.cos(p0) * np.cos(p) * np.cos(l - l0), -1, 1)
    c = np.arccos(cosc)
    az = np.arctan2(np.cos(p) * np.sin(l - l0), np.cos(p0) * np.sin(p) - np.sin(p0) * np.cos(p) * np.cos(l - l0))
    return R * c * np.sin(az), R * c * np.cos(az)


def great_circle(lat1, lon1, lat2, lon2, R=RADIUS_M):
    """Metres along the sphere between two points (haversine, accurate at every distance used here)."""
    p1, p2 = np.radians(lat1), np.radians(lat2)
    dp, dl = p2 - p1, np.radians(lon2 - lon1)
    h = np.sin(dp / 2) ** 2 + np.cos(p1) * np.cos(p2) * np.sin(dl / 2) ** 2
    return 2 * R * np.arcsin(np.sqrt(h))


def check_tile(x0, z0, size):
    """A tile's four corners: each one's chart distance from the anchor against its great-circle distance (equal by the
    chart, to the metre's tenth or the build is wrong), and each edge's chart length against the great circle along it
    (the chart's distortion, which it does not promise to keep)."""
    corners = [(x0, z0), (x0 + size, z0), (x0 + size, z0 + size), (x0, z0 + size)]
    out = {'corners': [], 'edges': []}
    for x, z in corners:
        lat, lon = to_latlon(x, z)
        gc = float(great_circle(ANCHOR[0], ANCHOR[1], lat, lon))
        back = to_chart(lat, lon)
        out['corners'].append({'chart': [x, z], 'latLon': [round(float(lat), 9), round(float(lon), 9)],
                               'chartFromAnchorM': round(math.hypot(x, z), 3), 'greatCircleM': round(gc, 3),
                               'errorM': round(abs(math.hypot(x, z) - gc), 4),
                               'roundTripM': round(float(math.hypot(back[0] - x, back[1] - z)), 4)})
    for a_, b_ in zip(corners, corners[1:] + corners[:1]):
        la, lo = to_latlon(*a_)
        lb, lob = to_latlon(*b_)
        out['edges'].append({'chartM': round(math.hypot(b_[0] - a_[0], b_[1] - a_[1]), 3),
                             'greatCircleM': round(float(great_circle(la, lo, lb, lob)), 3)})
    out['worstCornerErrorM'] = max(c['errorM'] for c in out['corners'])
    out['worstRoundTripM'] = max(c['roundTripM'] for c in out['corners'])
    out['passes'] = out['worstCornerErrorM'] <= 0.1 and out['worstRoundTripM'] <= 0.1
    return out
