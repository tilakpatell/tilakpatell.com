"""The lane's one camera response: from a render's absolute light to a picture.

Every frame the weather lane shows passes through this, so frames under
different lights compare as photographs taken with one camera would:

1. White balance: the camera's Daylight preset. Bradford adaptation from the
   daylight locus at the recipe's white (5,500 K) to D65, in linear Rec.709.
2. Exposure: an incident meter. A level 18% grey card in the setting's light
   (suns plus sky, lux) is placed at the scene value that the display view
   turns into middle grey (display-linear 0.18). EV100 = log2(E x 100 / 250).
3. The tone: a camera's own rendering. Below 0.75 (display-linear) the scene
   value is kept, so a colour chart lands on its published sRGB values; above,
   a shoulder rolls the highlights off to white about 3.5 stops over middle
   grey, as a camera's JPEG clips 3 to 4 stops over. The shoulder works on each
   pixel's largest channel, so hues hold, and the brightest go toward white.
4. The sRGB encoding.

Why not ACES: measured on the calibration chart under noon light, the ACES 2.0
SDR view keeps colour (mean dE 8.5) but pulls the chart's greys 4.5 L* toward the
middle, so frames read flat beside photographs; this response gives dE 3.6 and
greys within 0.3 L*. The OCIO views stay here (oiio_view) for comparison.

A render holds linear Rec.709 cd/m2 when its lights are in lux (sky_usd.py; divide
by its render scale first). Pure numpy, so the website can carry the same curve.
"""
import math

import numpy as np

REC709_TO_XYZ = np.array([
    [0.4124564, 0.3575761, 0.1804375],
    [0.2126729, 0.7151522, 0.0721750],
    [0.0193339, 0.1191920, 0.9503041],
])
BRADFORD = np.array([
    [0.8951, 0.2664, -0.1614],
    [-0.7502, 1.7135, 0.0367],
    [0.0389, -0.0685, 1.0296],
])
D65_XY = (0.31271, 0.32902)
DISPLAY = "sRGB - Display"
VIEW = "ACES 2.0 - SDR 100 nits (Rec.709)"


def daylight_xy(T):
    """CIE daylight locus chromaticity at a correlated colour temperature (4,000 to 25,000 K)."""
    if T <= 7000:
        x = -4.6070e9 / T**3 + 2.9678e6 / T**2 + 0.09911e3 / T + 0.244063
    else:
        x = -2.0064e9 / T**3 + 1.9018e6 / T**2 + 0.24748e3 / T + 0.237040
    y = -3.0 * x * x + 2.870 * x - 0.275
    return x, y


def _xy_to_xyz(xy):
    x, y = xy
    return np.array([x / y, 1.0, (1 - x - y) / y])


def white_balance_matrix(T):
    """Linear Rec.709 to linear Rec.709: what a camera set to Daylight at T does to colour."""
    src = BRADFORD @ _xy_to_xyz(daylight_xy(T))
    dst = BRADFORD @ _xy_to_xyz(D65_XY)
    adapt = np.linalg.inv(BRADFORD) @ np.diag(dst / src) @ BRADFORD
    return np.linalg.inv(REC709_TO_XYZ) @ adapt @ REC709_TO_XYZ


def meter_lux(suns_info, lit=1.0):
    """The incident meter where the camera stands. In the sun it reads the setting's level light; in the land's
    shade (lit 0, from shade.Shade.lit at the camera) only the sky's. A photographer standing in a canyon's
    shade exposes between the two, so the shade keeps its detail and the sunlit rock does not burn: the
    geometric mean of the sunlit reading and the one where the camera stands."""
    full = float(suns_info["levelLux"])
    here = float(suns_info["skyOnLevelLux"]) + float(lit) * float(suns_info["sunsOnLevelLux"])
    # the setting's compensation, as the recipe gives it (sky.json camera.meterEvComp, copied into suns.json):
    # at sunset a photographer holds the light's colour by giving less than the meter says
    return math.sqrt(full * max(here, 1e-6)) * 2.0 ** -float(suns_info.get("meterEvComp", 0.0))


def develop_frame(rgb_cdm2, suns_info, lit=1.0, **kw):
    """The one call for a frame: the meter where the camera stands (lit from apply_aerial.lit_at), the
    setting's compensation, then develop."""
    return develop(rgb_cdm2, meter_lux(suns_info, lit), **kw)


def ev100_incident(lux):
    return math.log2(max(lux, 1e-6) * 100.0 / 250.0)


def exposure_scale(level_lux, mid_scene):
    """Scale from cd/m2 to the scene values the view expects: a level 18% card at mid_scene."""
    card = 0.18 * level_lux / math.pi
    return mid_scene / card


def mid_grey_scene(view_fn):
    """The scene value the view turns into display-linear 0.18, by bisection on its curve."""
    lo, hi = 1e-3, 10.0
    for _ in range(60):
        mid = math.sqrt(lo * hi)
        v = view_fn(np.full((1, 1, 3), mid, np.float32))[0, 0, 1]
        lin = srgb_decode(v)
        lo, hi = (mid, hi) if lin < 0.18 else (lo, mid)
    return math.sqrt(lo * hi)


def srgb_decode(v):
    v = float(v)
    return v / 12.92 if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4


def oiio_view(rgb):
    """The display view through OpenImageIO's OCIO (Houdini's config, from $OCIO)."""
    import OpenImageIO as oiio

    h, w = rgb.shape[:2]
    buf = oiio.ImageBuf(oiio.ImageSpec(w, h, 3, oiio.FLOAT))
    buf.set_pixels(oiio.ROI(0, w, 0, h, 0, 1, 0, 3), np.ascontiguousarray(rgb, np.float32))
    out = oiio.ImageBufAlgo.ociodisplay(buf, DISPLAY, VIEW, fromspace="scene_linear")
    if out.has_error:
        raise RuntimeError(out.geterror())
    return np.asarray(out.get_pixels(oiio.FLOAT)).reshape(h, w, 3)


KNEE = 0.75


def shoulder(x):
    """Identity below the knee; above, a smooth roll to 1 with slope 1 at the knee."""
    x = np.asarray(x, dtype=np.float64)
    over = np.maximum(x - KNEE, 0.0)
    return np.where(x <= KNEE, x, KNEE + (1 - KNEE) * (1 - np.exp(-over / (1 - KNEE))))


def srgb_encode(lin):
    lin = np.clip(lin, 0.0, 1.0)
    return np.where(lin <= 0.0031308, 12.92 * lin, 1.055 * lin ** (1 / 2.4) - 0.055)


def photo_view(rgb):
    """Display-encoded sRGB from exposed scene-linear Rec.709 (18% grey at 0.18): the camera's tone."""
    rgb = np.maximum(np.asarray(rgb, dtype=np.float64), 0.0)
    peak = rgb.max(-1, keepdims=True)
    toned = shoulder(peak)
    scaled = rgb * np.where(peak > 1e-9, toned / np.maximum(peak, 1e-9), 0.0)
    # the brightest go toward white, as film and sensors do once a channel nears its top
    t = (np.clip((toned - KNEE) / (1 - KNEE), 0, 1) ** 2) * 0.6
    out = scaled * (1 - t) + toned * t
    return srgb_encode(out)


LMS_FROM_709 = np.array([[0.4122214708, 0.5363325363, 0.0514459929],
                         [0.2119034982, 0.6806995451, 0.1073969566],
                         [0.0883024619, 0.2817188376, 0.6299787005]])
OKLAB_FROM_LMS = np.array([[0.2104542553, 0.7936177850, -0.0040720468],
                           [1.9779984951, -2.4285922050, 0.4505937099],
                           [0.0259040371, 0.7827717662, -0.8086757660]])

# The film look (FILM): what a camera's standard picture style, and the films' own prints, do beyond the plain
# response: more contrast round middle grey, with deeper shadows, and more colour. Tuned so the five canyon
# shots land on the reference photographs of the filming places (refs/<shot>/, the graded Tamerza one left out),
# measured on the ground: shadows (L* 5th percentile) about 18 to 25, median chroma about 19, hue unchanged.
# The chroma gain was 1.8 while the floor material was olive; with tat-surfaces' measured albedos (binding v012)
# 1.35 puts the 2 km aerial's lit terrain at R/G 1.50, R/B 2.28, saturation 0.54, the middle of the Tunisian
# photographs in notes/colour-check.md (1.8 overshot to R/B 3.05).
FILM = {"toe": 1.8, "shoulder": 0.85, "chroma": 1.35, "chromaShadowL": 0.10, "chromaHighL": 0.96, "warmHueDeg": 60.0, "warmHalfWidthDeg": 25.0, "chromaMax": 0.10}


def film_view(rgb, toe=None, chroma=None, shoulder_k=None):
    """photo_view with the film look: on each pixel's largest channel, a power in exposure round middle grey,
    steeper below it (deeper shadows) and gentler above it (pale rock stays off white), so the hues hold; the
    photographic shoulder; then the chroma raised in Oklab, less so in the deepest shadows and nearest white,
    where film and sensors lose it."""
    lo = FILM["toe"] if toe is None else toe
    hi = FILM["shoulder"] if shoulder_k is None else shoulder_k
    c = FILM["chroma"] if chroma is None else chroma
    rgb = np.maximum(np.asarray(rgb, dtype=np.float64), 0.0)
    peak = rgb.max(-1, keepdims=True)
    r = np.maximum(peak, 1e-9) / 0.18
    lifted = 0.18 * np.where(r < 1.0, r ** lo, r ** hi)
    rgb = rgb * np.where(peak > 1e-9, lifted / np.maximum(peak, 1e-9), 0.0)
    enc = photo_view(rgb)
    lin = np.where(enc <= 0.04045, enc / 12.92, ((enc + 0.055) / 1.055) ** 2.4)
    lms = np.cbrt(np.maximum(lin @ LMS_FROM_709.T, 0.0))
    lab = lms @ OKLAB_FROM_LMS.T
    L = lab[..., :1]
    w = np.clip((L - FILM["chromaShadowL"]) / 0.15, 0, 1) * np.clip((1.0 - L) / (1.0 - FILM["chromaHighL"]), 0, 1)
    # only the earth colours (red-brown to ochre, about 30 to 90 degrees of Oklab hue) take the gain: the
    # blue of open shade and anything greener than ochre keep theirs, so an olive material is not made green
    hue = np.degrees(np.arctan2(lab[..., 2:], lab[..., 1:2]))
    off = np.abs((hue - FILM["warmHueDeg"] + 180.0) % 360.0 - 180.0)
    toward = np.clip((FILM["warmHalfWidthDeg"] + 15.0 - off) / 15.0, 0, 1)
    lab[..., 1:] *= 1.0 + (c - 1.0) * w * toward
    # and no colour past the most the reference photographs hold, rolled off softly
    ch = np.hypot(lab[..., 1:2], lab[..., 2:])
    cap = FILM["chromaMax"]
    soft = np.where(ch > 0.7 * cap, 0.7 * cap + 0.3 * cap * np.tanh((ch - 0.7 * cap) / (0.3 * cap)), ch)
    lab[..., 1:] *= soft / np.maximum(ch, 1e-9)
    lms = (lab @ np.linalg.inv(OKLAB_FROM_LMS).T) ** 3
    lin = lms @ np.linalg.inv(LMS_FROM_709).T
    return srgb_encode(np.clip(lin, 0.0, 1.0))


def develop(rgb_cdm2, level_lux, white_K=5500, view_fn=None, mid=None, ev_comp=0.0):
    """A render's linear Rec.709 cd/m2 to display-encoded sRGB in 0..1, and the settings used.

    ev_comp is exposure compensation in stops against the incident meter (negative is darker), as a
    photographer dials it in; 0 is the lane's one response."""
    view_fn = film_view if view_fn is None else view_fn
    m = white_balance_matrix(white_K)
    wb = np.einsum("ij,hwj->hwi", m, rgb_cdm2[..., :3])
    if mid is None:
        mid = 0.18 if view_fn in (photo_view, film_view) else mid_grey_scene(view_fn)
    k = exposure_scale(level_lux, mid) * 2.0 ** ev_comp
    out = view_fn((wb * k).astype(np.float32))
    name = {photo_view: "photographic (camera.py: identity to 0.75, shoulder to white 3.5 stops over grey), sRGB",
            film_view: f"film (camera.py: toe {FILM['toe']} and {FILM['shoulder']} round grey, the photographic shoulder, chroma x{FILM['chroma']} in Oklab), sRGB"}.get(view_fn, VIEW)
    return np.clip(out, 0, 1), {"whiteBalanceK": white_K, "EV100": ev100_incident(level_lux) - ev_comp, "evComp": ev_comp, "midGreyScene": mid,
                                "scale": k, "view": name}
