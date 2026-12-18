"""Spectra to colour: the CIE 1931 observer, Planck's law, XYZ to linear Rec.709.

Pure numpy, so Houdini's Python can read it as well as the solver.
"""
import numpy as np
# ---------------------------------------------------------------------------
# CIE 1931 2-degree observer (the multi-lobe fit of Wyman, Sloan and
# Shirley 2013, JCGT 2(2), within about 1% of the tables), Planck's law.


def _g(x, mu, s1, s2):
    s = np.where(x < mu, s1, s2)
    return np.exp(-0.5 * ((x - mu) / s) ** 2)


def cie_xyz(nm):
    nm = np.asarray(nm, dtype=np.float64)
    x = 1.056 * _g(nm, 599.8, 37.9, 31.0) + 0.362 * _g(nm, 442.0, 16.0, 26.7) - 0.065 * _g(nm, 501.1, 20.4, 26.2)
    y = 0.821 * _g(nm, 568.8, 46.9, 40.5) + 0.286 * _g(nm, 530.9, 16.3, 31.1)
    z = 1.217 * _g(nm, 437.0, 11.8, 36.0) + 0.681 * _g(nm, 459.0, 26.0, 13.8)
    return np.stack([x, y, z], axis=-1)


XYZ_TO_REC709 = np.array([
    [3.2404542, -1.5371385, -0.4985314],
    [-0.9692660, 1.8760108, 0.0415560],
    [0.0556434, -0.2040259, 1.0572252],
])

KM = 683.002  # lm/W at 555 nm


def planck(nm, T):
    lam = np.asarray(nm, dtype=np.float64) * 1e-9
    h, c, k = 6.62607015e-34, 2.99792458e8, 1.380649e-23
    return (2 * h * c * c / lam**5) / (np.exp(h * c / (lam * k * T)) - 1.0)


def spectrum_to_xyz(spec, nm):
    """Spectral quantity (last axis over nm) to CIE XYZ, photometric (Y in lux or cd/m2)."""
    nm = np.asarray(nm, dtype=np.float64)
    w = np.gradient(nm)  # band widths
    cmf = cie_xyz(nm) * w[:, None] * KM
    return np.asarray(spec) @ cmf


def xyz_to_rec709(xyz):
    return np.asarray(xyz) @ XYZ_TO_REC709.T


def spectrum_to_rec709(spec, nm):
    return xyz_to_rec709(spectrum_to_xyz(spec, nm))


def reflectance_to_rec709(refl, nm, illuminant_K=6504):
    """A reflectance spectrum's linear Rec.709 albedo under a white of the given temperature (white maps to 1)."""
    e = planck(nm, illuminant_K)
    w = spectrum_to_rec709(e, nm)
    return spectrum_to_rec709(np.asarray(refl) * e, nm) / w
