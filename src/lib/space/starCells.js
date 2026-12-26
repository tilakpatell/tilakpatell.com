// A star's surface by its own temperature and gravity, for the baked stars
// (`?stars=baked`): how big its convection cells are, how long they live, how
// much they show, how cool its spots are, and how its edge darkens by colour.
// Pure maths, in kilometres, kelvin, seconds and nanometres.
//
// The cells go with the pressure scale height at the surface, H ∝ T / g
// (Freytag, Steffen & Dorch 2002; Trampedach et al. 2013): from the Sun's own
// (granules 1,000 to 1,500 km, supergranules some 30,000 km) a red dwarf's are
// finer, a giant's a handful across its disc. Their lives go with their size
// at the Sun's speeds. Past some 8,000 K a star's outer layer is radiative and
// shows no convection (Gray, The Observation and Analysis of Stellar
// Photospheres).
//
// The edge: the Eddington–Barbier relation over a grey atmosphere
// (I_λ(μ) ≈ B_λ(T at τ = μ), T⁴ = ¾ T_eff⁴ (τ + ⅔); Mihalas, Stellar
// Atmospheres), which puts the Sun's limb at 550 nm at 0.33 of its middle
// (measured: 0.30 + 0.93μ − 0.23μ², docs/research/2026-12-13-how-a-star-is-drawn.md),
// darker in the blue and lighter in the red, by any star's own temperature.
//
// STAR_CELLS: { sun: { temp, r (km), granule (km), supergranule (km), life
//   ([least, most] s) }, contrast (the Sun's granules' in green light, resolved),
//   calm: [from, to] K (the convection's fade) }
// cellsOf({ temp (K), ms (suns), r (km) }) → { granule, supergranule (km), life
//   ([least, most] s), contrast, across (granules across its radius) }
// spotTemperature(temp) → K: a spot's dark middle (Berdyugina 2005's fit)
// edgeLight(temp, nm, mu) → a disc's brightness at μ = cos(angle from its middle)
//   over its middle's, at a wavelength

export const STAR_CELLS = Object.freeze({
  sun: Object.freeze({ temp: 5772, r: 695700, granule: 1300, supergranule: 30000, life: Object.freeze([8 * 60, 20 * 60]) }),
  contrast: 0.15,
  calm: Object.freeze([6800, 8000]),
});

const smooth = (a, b, x) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

export function cellsOf({ temp, ms, r }) {
  const { sun } = STAR_CELLS;
  // g over the Sun's: M / R²
  const g = ms / (r / sun.r) ** 2;
  const k = temp / sun.temp / g;
  const granule = sun.granule * k;
  return {
    granule,
    supergranule: sun.supergranule * k,
    life: sun.life.map((s) => s * k),
    contrast: STAR_CELLS.contrast * (1 - smooth(STAR_CELLS.calm[0], STAR_CELLS.calm[1], temp)),
    across: r / granule,
  };
}

// (Berdyugina 2005, Living Reviews in Solar Physics 2, 8: ΔT = 3.58e-5 T² + 0.249 T − 808, over active stars)
export const spotTemperature = (temp) => temp - (3.58e-5 * temp * temp + 0.249 * temp - 808);

// (Planck's law up to its constant: B_λ(T) ∝ 1 / (exp(hc / λkT) − 1); hc/k = 1.4388e7 nm K)
const planck = (nm, t) => 1 / Math.expm1(1.4388e7 / (nm * t));
const eddington = (temp, tau) => temp * (0.75 * (tau + 2 / 3)) ** 0.25;

export const edgeLight = (temp, nm, mu) => planck(nm, eddington(temp, Math.max(0, mu))) / planck(nm, eddington(temp, 1));
