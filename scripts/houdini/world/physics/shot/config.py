"""The physics test shot: a flat strip, a Tusken walking four ground bands, a landspeeder passing, dust.

All numbers of the shot in one place. Frame f is at t = (f - 1) / 24 s (the particles' convention);
USD time codes are frame numbers at 24 fps. World: x east, y up, z = -north, metres.
"""
import json
import math
import os

HERE = os.path.dirname(os.path.abspath(__file__))
PHYS = os.path.dirname(HERE)                                   # scripts/houdini/world/physics
WORLD = os.path.dirname(PHYS)                                  # scripts/houdini/world
MASTER = os.environ.get("TAT_SHARED", "C:/Users/tilak/tatooine-master")
STAMPS = os.path.join(MASTER, "physics", "stamps", "v001")

FPS = 24
FRAMES = 120                                                   # 5 s
GATE_T = 3.0
GATE_FRAME = int(round(GATE_T * FPS)) + 1                      # 73

PX = 0.005                                                     # the baked grid, nodes at x0 + i * PX
X0, X1, Z0, Z1 = -7.0, 7.0, -4.0, 4.0
NX = int(round((X1 - X0) / PX)) + 1                            # 2801
NZ = int(round((Z1 - Z0) / PX)) + 1                            # 1601

BAND_W = 2.4                                                   # four bands from x = -6, each 2.4 m: the walker (-6..+3.9 m) crosses all
BANDS = [("sand", -6.0, -6.0 + BAND_W), ("mud", -6.0 + BAND_W, -6.0 + 2 * BAND_W), ("gravel", -6.0 + 2 * BAND_W, -6.0 + 3 * BAND_W),
         ("hardpan", -6.0 + 3 * BAND_W, -6.0 + 4 * BAND_W)]   # sand beyond them
BLEND = 0.4                                                    # soft blend width between bands (metres)
RIPPLE_WAVELENGTH = 0.08
RIPPLE_AMPLITUDE = 0.003                                       # 6 mm crest to trough
OUTER_BLEND = 1.0                                              # the bands blend to sand over 1 m outside the strip
RING = (-16.0, 16.0, -12.0, 12.0)                              # the rippled sand ring round the strip (x0, x1, z0, z1)
RING_PX = 0.02
RING_FADE = 1.0                                                # ripples fade to flat over the last metre of the ring

# surfaces/surfaces.usda looks used for the bands (mud = the sand look, albedo x 0.55, roughness 0.35)
LOOK_OF_BAND = {"sand": "wash_sand_rippled", "gravel": "desert_pavement_fine", "hardpan": "desert_pavement"}
MUD_ALBEDO, MUD_ROUGHNESS, MUD_COAT = 0.6, 0.45, 0.1
WET_ALBEDO, DISTURBED_LIGHTEN = 0.7, 0.08
MUD_NOISE = 0.002                                              # mud relief: flat plus 2 mm of low noise

# mesh tiers: (|z| from, |z| to, step in nodes of PX)
TIERS = [(0.0, 1.0, 1), (1.0, 2.5, 2), (2.5, 4.0, 4)]
SKIRT = 0.04

CAMERA = {"focal": 35.0, "horizontalAperture": 36.0, "eye": (0.0, 1.6, -6.0), "target": (0.0, 0.3, 0.0)}      # the gate shot
# the film: 1.2 m high at z = -4.5, panning to the walker, its aim lagging 0.3 s
CAMERA_FILM = {"focal": 35.0, "horizontalAperture": 36.0, "eye": (0.0, 1.2, -4.5), "targetY": 0.4, "lagS": 0.3}
CAMERA_WIDE = {"focal": 35.0, "horizontalAperture": 36.0, "eye": (0.0, 1.6, -13.0), "target": (0.0, 0.3, 0.0)}

WALKER = {"x0": -6.0, "z": 0.0, "heading": math.pi / 2}
FIGURE = {"x": 6.5, "z": 2.0}
SPEEDER = {"z": 3.0, "v": 15.0, "hover": 0.6, "size": (4.0, 2.0, 1.0), "tCentre": 3.0, "xFrom": -30.0, "xTo": 30.0}
WIND = [2.0, 0.0, 0.0]


def sky_version():
    with open(os.path.join(MASTER, "sky", "current.json")) as f:
        return json.load(f)["version"]


def sky_usd():
    return os.path.join(MASTER, "sky", sky_version(), "sky.usd")


def band_of(x):
    for n, a, b in BANDS:
        if a <= x < b:
            return n
    return "sand"
