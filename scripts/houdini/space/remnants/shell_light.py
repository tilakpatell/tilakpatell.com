"""What a piece of a remnant's sheet gives off, from its solve: the shock's
speed into the gas (`vs`) and the gas it met (`rho`). Pure numpy.

A shock shines in the optical lines only where the gas behind it cools
within the remnant's age: its cooling time goes as vs^3.4 / rho (the
cooling function past 10^5 K falls about as T^-0.7, T as vs^2), so a slow
shock into dense gas is radiative and bright, and a fast one into thin gas
stays hot and all but dark (a faint Balmer line at its front, nothing
more). That is why the Cygnus Loop is bundles of threads with black sky
between them: the bright part is only where the blast met denser gas.

A radiative shock's light is the energy it processes, rho vs^3. Its lines
sit in order behind the front, by how far the gas has cooled ([O III]
first, then H-alpha, then [S II]), so the cooler lines lag the front by a
length that goes as the cooling length: vs^4 / rho, longer for a fast
shock, shorter in dense gas. Fast radiative shocks are [O III]-strong;
slow ones are hydrogen's and sulphur's.

light(vs, rho, share) -> (flux, fast, lag): flux 0..1 (1 at the brightest
0.2 %), fast 0..1 (the shock's speed over the fastest radiative one's),
lag 0..1 (over its 99th percentile). `share` is how much of the sheet is
radiative (by area, about), the member's own.
"""
import numpy as np


def light(vs, rho, share=0.3, balmer=0.04):
    vs = np.maximum(np.asarray(vs, np.float64), 0)
    rho = np.maximum(np.asarray(rho, np.float64), 1e-4)
    scale = np.median(vs[vs > 0]) if np.any(vs > 0) else 1.0
    v = vs / scale
    cooling = v ** 3.4 / rho
    # the cooling time under which a shock has cooled: the share of the sheet that has
    edge = np.percentile(cooling, 100 * share)
    radiative = 1.0 / (1.0 + (cooling / edge) ** 2.5)
    flux = rho * v ** 3 * radiative + balmer * rho * v * (1 - radiative)
    top = np.percentile(flux, 99.8)
    flux = np.clip(flux / max(top, 1e-12), 0, 1)
    hot = v * radiative
    fast = np.clip(hot / max(np.percentile(hot, 99.5), 1e-9), 0, 1)
    lag = v ** 4 / rho * radiative
    lag = np.clip(lag / max(np.percentile(lag[radiative > 0.5], 99) if np.any(radiative > 0.5) else 1, 1e-12), 0, 1)
    return flux, fast, lag
