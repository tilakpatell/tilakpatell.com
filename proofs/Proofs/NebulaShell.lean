module

public import Mathlib

/-!
# A remnant's broken shell, proved

How a remnant's shell (the Veil's) is broken into sheets on the universe map:
`src/components/universe/nebula/outline.js` (`reachMean`, `shellArcs`, `shellSet`) and
`shaders.js` (`nebReachMean`, `nebArcs`, `nebSet`: the same, line for line). Over the reals, with
the constants as variables (`k` is a wave's count of crests, `φ` its phase, `depth` is
`SHELL_SET.depth`):

* `wave_mean`: a wave `sin (k u + φ)` over the directions of a sphere (`u`, the direction's
  cosine with the wave's axis, even over `−1 … 1`) averages `sin φ · sin k / k`: what `reachMean`
  adds up a wave at a time, so the level a shell's arcs are cut at is each seed's own mean and
  every remnant keeps the same share of its shell;
* `wave_mean_abs_le`: that mean is never over `1 / |k|`: the more crests, the nearer nothing;
* `set_ge_one`, `set_le`: the factor a point's radius is taken by toward a sheet is between one
  and `1 + depth`;
* `set_mul_ge`, `inside_stays`: so a radius is only ever taken up, and gas that is nowhere at
  the sphere that is marched is nowhere at it still: a sheet is only ever set in, never cut by
  the sphere (which would be a circle on the sky again).
-/

namespace NebulaShell

public section

/-- `reachMean`, a wave of it: the mean of `sin (k u + φ)` for `u` even over `−1 … 1`. -/
theorem wave_mean (k φ : ℝ) (hk : k ≠ 0) :
    (∫ u in (-1 : ℝ)..1, Real.sin (k * u + φ)) / 2 = Real.sin φ * Real.sin k / k := by
  rw [intervalIntegral.integral_comp_mul_add (fun x => Real.sin x) hk φ, integral_sin]
  have h : Real.cos (k * -1 + φ) - Real.cos (k * 1 + φ) = 2 * (Real.sin φ * Real.sin k) := by
    rw [show k * -1 + φ = φ - k by ring, show k * 1 + φ = φ + k by ring, Real.cos_sub,
      Real.cos_add]
    ring
  rw [h, smul_eq_mul]
  field_simp

/-- A wave's mean is never over `1 / |k|`. -/
theorem wave_mean_abs_le (k φ : ℝ) :
    |Real.sin φ * Real.sin k / k| ≤ 1 / |k| := by
  rw [abs_div, abs_mul]
  have h : |Real.sin φ| * |Real.sin k| ≤ 1 := by
    have h1 := Real.abs_sin_le_one φ
    have h2 := Real.abs_sin_le_one k
    nlinarith [abs_nonneg (Real.sin φ), abs_nonneg (Real.sin k)]
  exact div_le_div_of_nonneg_right h (abs_nonneg k)

/-- `shellSet` (`nebSet`): the factor a point's radius is taken by, `t` how far up the third
set of waves its direction is. -/
noncomputable def set (depth t : ℝ) : ℝ := 1 + depth * min 1 (max 0 t)

theorem set_ge_one (depth t : ℝ) (hd : 0 ≤ depth) : 1 ≤ set depth t := by
  unfold set
  have h : 0 ≤ min 1 (max 0 t) := le_min zero_le_one (le_max_left 0 t)
  nlinarith [mul_nonneg hd h]

theorem set_le (depth t : ℝ) (hd : 0 ≤ depth) : set depth t ≤ 1 + depth := by
  unfold set
  have h : min 1 (max 0 t) ≤ 1 := min_le_left 1 _
  nlinarith [mul_le_mul_of_nonneg_left h hd]

/-- A radius is only ever taken up. -/
theorem set_mul_ge (depth t r : ℝ) (hd : 0 ≤ depth) (hr : 0 ≤ r) : r ≤ r * set depth t := by
  have h := set_ge_one depth t hd
  nlinarith

/-- The envelope has no gas from a radius of one out (`nebEnvelope`'s `rho >= 1.0`): a point
there is there still once its radius is taken up, so no sheet reaches the marched sphere. -/
theorem inside_stays (depth t r : ℝ) (hd : 0 ≤ depth) (hr : 1 ≤ r) : 1 ≤ r * set depth t :=
  le_trans hr (set_mul_ge depth t r hd (le_trans zero_le_one hr))

end

end NebulaShell
