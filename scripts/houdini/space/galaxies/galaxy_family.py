"""The galaxy family: a member's numbers from its type and seed.

A member is one baked galaxy. Its type sets what is simulated (the pattern
that drives the gas, how much gas, how fast stars form) and the parts drawn
in the game round the baked disc (the bulge, the thick disc and a bar's
thickness, the halo and its globular clusters). Its seed varies all of it
within the type's range, as real galaxies of a type vary: the pitch of the
arms, the bar's length and strength, the gas, the bulge's size, the age of
the young light. The game turns and mirrors each member again by the sky
galaxy's own seed and tints nothing: a population's colour is its stars'.

Held to: M51 and M74 (grand-design spirals), NGC 1300 and NGC 1365 (barred),
M104 and NGC 5866 (lenticular and early-type discs with a dust ring), M87 and
M49 (giant ellipticals), the Antennae (an interacting pair, a later round).

member(kind, seed) -> dict, plain numbers only (JSON-ready); sim_setup(m)
turns one into galaxy_sim's Disc, GasSetup and StarSetup.
"""

from __future__ import annotations

import math

import numpy as np

from galaxy_sim import Disc, GasSetup, Pattern, StarSetup

KINDS = ("spiral", "barred", "lenticular", "elliptical")
# the game's sky kinds (src/lib/space/galaxies.js's GALAXY_KINDS) and the member type each is drawn as
SKY_KIND = {"spiral": "spiral", "barred": "barred", "ring": "lenticular", "elliptical": "elliptical"}

# vertical scale heights (sech^2), as shares of the disc's radius (15 kpc): thin disc 300 pc, thick 1 kpc,
# young stars and HII 100 pc, dust 90 pc, so the dust is a lane inside the stars seen edge on
HEIGHTS = {"old": 0.02, "thick": 0.065, "young": 0.0068, "dust": 0.006}


def _rng(kind, seed):
    return np.random.default_rng([KINDS.index(kind), int(seed)])


def member(kind, seed):
    if kind not in KINDS:
        raise ValueError(f"no galaxy type {kind!r}")
    r = _rng(kind, seed)
    u = lambda a, b: float(r.uniform(a, b))  # noqa: E731
    m = {"kind": kind, "seed": int(seed), "heights": dict(HEIGHTS)}
    if kind == "spiral":
        m.update(
            arms=2 if r.random() < 0.8 else 3,
            pitch=u(14, 26),  # degrees: M51's arms are about 20 degrees open
            eps=u(0.035, 0.06),
            corotation=u(0.62, 0.8),
            # (the gas alone near Toomre's Q of 1.5 to 2 between the arms, so only the shocked arms break up into
            # spurs and clumps; at 0.08 it was near 1 everywhere and broke up all over the disc)
            gas=u(0.04, 0.055),
            scale=u(0.38, 0.5),
            sf=u(0.2, 0.32),  # (a resolution matter as much as a rate: the ring of clusters keeps about 300 Myr)
            bulge={"re": u(0.06, 0.1), "n": u(1.5, 2.8), "q": u(0.65, 0.8), "share": u(0.08, 0.16)},
            disc_scale=u(0.24, 0.3),
            arm_contrast=u(0.15, 0.25),
            globulars=int(r.integers(140, 260)),
        )
    elif kind == "barred":
        bar = u(0.3, 0.4)
        m.update(
            arms=2,
            pitch=u(16, 24),
            bar=bar,  # the bar's radius, where its pull peaks
            bar_eps=u(0.16, 0.24),
            bar_axes=[bar * 1.35, bar * u(0.3, 0.38)],  # its stars' half-length and half-width
            eps=u(0.03, 0.045),
            corotation=bar * u(1.15, 1.3),
            gas=u(0.035, 0.05),
            scale=u(0.42, 0.55),
            sf=u(0.18, 0.28),
            bulge={"re": u(0.04, 0.07), "n": u(1.2, 2.2), "q": u(0.75, 0.9), "share": u(0.06, 0.12)},
            disc_scale=u(0.26, 0.32),
            arm_contrast=u(0.12, 0.2),
            globulars=int(r.integers(160, 300)),
        )
    elif kind == "lenticular":
        m.update(
            ring=[u(0.55, 0.68), u(0.05, 0.08)],  # where the gas and dust gather, and how wide
            oval=u(0.012, 0.02),
            corotation=u(0.42, 0.5),
            gas=u(0.012, 0.022),
            sf=u(0.08, 0.16),
            bulge={"re": u(0.17, 0.24), "n": u(3.3, 4.2), "q": u(0.72, 0.85), "share": u(0.55, 0.7)},
            disc_scale=u(0.25, 0.32),
            arm_contrast=0.0,
            globulars=int(r.integers(900, 1500)),
        )
    else:  # elliptical: no disc to simulate, a triaxial Sersic spheroid and a rich globular system
        m.update(
            bulge={"re": u(0.2, 0.3), "n": u(3.6, 4.6), "q": u(0.62, 0.92), "share": 1.0},
            axes=[1.0, u(0.82, 0.97), u(0.62, 0.9)],
            globulars=int(r.integers(3000, 5000)),
        )
    return m


def sim_setup(m, count=None):
    """galaxy_sim's inputs for a member (None for an elliptical, which has no gas disc to simulate)."""
    kind = m["kind"]
    if kind == "elliptical":
        return None
    omega = 1.0 / m["corotation"] ** 1.0  # flat rotation curve: Omega(r) = 1 / r, so corotation where they match
    patterns = []
    if kind in ("spiral", "barred"):
        inner = m["bar"] * 1.05 if kind == "barred" else 0.12
        # (a bar's arms end at its outer Lindblad resonance, where Omega + kappa / 2 is its pattern's speed: past it
        # the gas was pushed out into one ring)
        outer = min(0.95, m["corotation"] * (1 + 1 / math.sqrt(2)) * 1.05) if kind == "barred" else 0.95
        pitch = math.radians(m["pitch"])
        # (the arms start where the bar ends, on its axis: the phase that puts the spiral's ridge at angle 0 there)
        patterns.append(Pattern("spiral", m=m["arms"], eps=m["eps"], omega=omega, pitch=pitch, r_scale=inner,
                                r_out=outer, phase=math.log(inner) / math.tan(pitch)))
    if kind == "barred":
        patterns.append(Pattern("bar", m=2, eps=m["bar_eps"], omega=omega, r_scale=m["bar"]))
    if kind == "lenticular":
        patterns.append(Pattern("bar", m=2, eps=m["oval"], omega=omega, r_scale=0.3))
    gas = GasSetup(mass=m["gas"], profile="ring" if kind == "lenticular" else "exp", scale=m.get("scale", 0.45),
                   ring=tuple(m.get("ring", (0.62, 0.09))))
    if count:
        gas.count = int(count)
    # (a ring's gas is its own mean: what is dense there is less above it)
    stars = StarSetup(efficiency=m["sf"], threshold=1.6 if kind == "lenticular" else 2.5)
    return Disc(patterns=patterns), gas, stars
