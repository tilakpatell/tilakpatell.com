"""Sizes of stones, as nature gives them, and the fit to a count.

A stone's size `D` is its intermediate axis (the b axis of sedimentology), in
metres: the width a sieve or a pebble count measures, and the width a stone
shows from above.

Two families cover the ground:

- **power law** (rockfall, talus, broken rock): the number of stones larger
  than D goes as D**-b between Dmin and Dmax. Rockfall inventories give b
  between 1.5 and 3 for the b axis (fragmentation by impact; the steeper the
  more broken).
- **log-normal** (water-sorted gravel and pavement clasts): log D is normal,
  with a median D50 and a spread sigma (the sorting, in natural log units).

`fit_power` and `fit_lognormal` fit either to a list of measured sizes, the
way a count from a photograph is used. Pure numpy.
"""
import math

import numpy as np


def power_law(rng, n, dmin, dmax, b):
    """n sizes with N(>D) proportional to D**-b, truncated to [dmin, dmax]."""
    u = rng.random(n)
    a = dmin ** -b
    z = dmax ** -b
    return (a - u * (a - z)) ** (-1.0 / b)


def power_law_count(n_above_ref, d_ref, d, b):
    """How many stones are larger than d, given how many are larger than d_ref."""
    return n_above_ref * (np.asarray(d, float) / d_ref) ** -b


def lognormal(rng, n, d50, sigma, dmin=0.0, dmax=np.inf):
    """n sizes, log-normal about d50 with spread sigma, cut to [dmin, dmax]
    (cut stones are drawn again, so the count stays n)."""
    out = np.empty(0)
    while out.size < n:
        d = d50 * np.exp(rng.normal(0.0, sigma, 2 * (n - out.size) + 16))
        out = np.concatenate([out, d[(d >= dmin) & (d <= dmax)]])
    return out[:n]


def mean_area_power(dmin, dmax, b):
    """The mean of D**2 under the truncated power law: what one stone covers,
    in units of D**2 (times pi/4 for a disc, about 0.7 for a rough stone)."""
    if abs(b - 2.0) < 1e-9:
        num = 2.0 * math.log(dmax / dmin)
    else:
        num = b / (b - 2.0) * (dmin ** (2 - b) - dmax ** (2 - b))
    den = dmin ** -b - dmax ** -b
    return num / den * 1.0


def count_for_cover(area, cover, dmin, dmax, b, shape=0.7):
    """How many stones in [dmin, dmax] cover `cover` (0..1) of `area` (m2)."""
    return int(round(area * cover / (shape * mean_area_power(dmin, dmax, b))))


def fit_power(d, dmin=None):
    """The exponent b of a power-law tail, by maximum likelihood (the Hill
    estimator, as Clauset, Shalizi and Newman, 2009), for sizes >= dmin.
    Returns (b, dmin, n, standard error)."""
    d = np.asarray(d, float)
    dmin = float(dmin if dmin is not None else d.min())
    t = d[d >= dmin]
    n = t.size
    b = n / np.sum(np.log(t / dmin))
    return b, dmin, n, b / math.sqrt(n)


def fit_lognormal(d):
    """(d50, sigma) of a log-normal, from the logs' mean and spread."""
    l = np.log(np.asarray(d, float))
    return float(np.exp(l.mean())), float(l.std(ddof=1))


def exceedance(d, at):
    """The share of stones larger than each size in `at`: the curve a count is
    drawn as, and compared on."""
    d = np.sort(np.asarray(d, float))
    return 1.0 - np.searchsorted(d, np.asarray(at, float), side='right') / d.size


def percentile_sizes(d, ps=(16, 50, 84)):
    """D16, D50, D84 (and any others asked): the sizes a count reports."""
    return {f'D{p}': float(np.percentile(d, p)) for p in ps}
