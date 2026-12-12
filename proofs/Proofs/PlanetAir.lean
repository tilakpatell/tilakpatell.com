module

public import Mathlib
public import Proofs.Sky

/-!
# A world seen from orbit, proved

The rules the cockpit's planets are drawn by (`src/components/cockpit/planetAir.js`, its JS
mirrors and the GLSL in the same file), stated over the reals and proved:

* `day_nonneg`, `day_le_one`, `day_mono`: the ground's light at the sun's height `mu` (`dayOf`)
  lies in [0, 1] while the sun is no higher than overhead, and never falls as the sun climbs;
* `dusk_bounds`: the share the sunlight reddens by (`duskOf`) lies in [0, 1];
* `expand`: a point `t` along a ray of unit direction from `o` is on the sphere of radius `r`
  about the origin exactly when `t² + 2bt + c = 0`, `b = o·d`, `c = |o|² − r²`;
* `near_on`, `far_on`: so the two answers `throughAir` gives, `−b ∓ √(b² − c)`, are on it;
* `air_bounds`: the air's light, `1 − e^(−x)` for an `x` that is never negative, lies in
  [0, 1), so however long the ray runs through the air it never reaches white.
-/

open Real

namespace PlanetAir

public section

/-- `dayOf(mu)`: Lambert's fall, and a little light wrapped past the terminator. -/
noncomputable def day (mu : ℝ) : ℝ :=
  max mu 0 * (17 / 20) + 3 / 20 * Sky.smooth (-3 / 20) (1 / 5) mu

theorem day_nonneg (mu : ℝ) : 0 ≤ day mu := by
  unfold day
  have h1 := (Sky.smooth_bounds (-3 / 20) (1 / 5) mu).1
  have h2 : 0 ≤ max mu 0 := le_max_right _ _
  linarith

theorem day_le_one {mu : ℝ} (h : mu ≤ 1) : day mu ≤ 1 := by
  unfold day
  have h1 := (Sky.smooth_bounds (-3 / 20) (1 / 5) mu).2
  have h2 : max mu 0 ≤ 1 := max_le h (by norm_num)
  linarith

theorem day_mono {x y : ℝ} (h : x ≤ y) : day x ≤ day y := by
  unfold day
  have h1 : Sky.smooth (-3 / 20) (1 / 5) x ≤ Sky.smooth (-3 / 20) (1 / 5) y :=
    Sky.smooth_mono (by norm_num) h
  have h2 : max x 0 ≤ max y 0 := max_le_max h (le_refl 0)
  linarith

/-- `duskOf(mu)`: `e^(−mu² / 0.02)`, a band round the terminator, on its lit side. -/
noncomputable def dusk (mu : ℝ) : ℝ :=
  exp (-(50 * mu ^ 2)) * Sky.smooth (-1 / 4) (1 / 20) mu

theorem dusk_bounds (mu : ℝ) : 0 ≤ dusk mu ∧ dusk mu ≤ 1 := by
  unfold dusk
  have hs := Sky.smooth_bounds (-1 / 4) (1 / 20) mu
  have he0 : 0 < exp (-(50 * mu ^ 2)) := exp_pos _
  have hneg : -(50 * mu ^ 2) ≤ 0 := by nlinarith [sq_nonneg mu]
  have he1 : exp (-(50 * mu ^ 2)) ≤ 1 := by
    calc exp (-(50 * mu ^ 2)) ≤ exp 0 := Real.exp_le_exp.mpr hneg
      _ = 1 := Real.exp_zero
  constructor
  · exact mul_nonneg he0.le hs.1
  · calc exp (-(50 * mu ^ 2)) * Sky.smooth (-1 / 4) (1 / 20) mu ≤ 1 * 1 :=
          mul_le_mul he1 hs.2 hs.1 zero_le_one
      _ = 1 := one_mul 1

/-- Along a ray of unit direction, the sphere's equation is a quadratic in `t`. -/
theorem expand (ox oy oz dx dy dz t r : ℝ) (hd : dx ^ 2 + dy ^ 2 + dz ^ 2 = 1) :
    (ox + t * dx) ^ 2 + (oy + t * dy) ^ 2 + (oz + t * dz) ^ 2 - r ^ 2 =
      t ^ 2 + 2 * (ox * dx + oy * dy + oz * dz) * t + (ox ^ 2 + oy ^ 2 + oz ^ 2 - r ^ 2) := by
  linear_combination t ^ 2 * hd

theorem near_on {b c : ℝ} (h : 0 ≤ b ^ 2 - c) :
    (-b - Real.sqrt (b ^ 2 - c)) ^ 2 + 2 * b * (-b - Real.sqrt (b ^ 2 - c)) + c = 0 := by
  have hs := Real.sq_sqrt h
  linear_combination hs

theorem far_on {b c : ℝ} (h : 0 ≤ b ^ 2 - c) :
    (-b + Real.sqrt (b ^ 2 - c)) ^ 2 + 2 * b * (-b + Real.sqrt (b ^ 2 - c)) + c = 0 := by
  have hs := Real.sq_sqrt h
  linear_combination hs

/-- The air's light, `1 − e^(−x)`. -/
noncomputable def air (x : ℝ) : ℝ := 1 - exp (-x)

theorem air_bounds {x : ℝ} (hx : 0 ≤ x) : 0 ≤ air x ∧ air x < 1 := by
  unfold air
  have hp : 0 < exp (-x) := exp_pos _
  have h1 : exp (-x) ≤ 1 := by
    calc exp (-x) ≤ exp 0 := Real.exp_le_exp.mpr (neg_nonpos.mpr hx)
      _ = 1 := Real.exp_zero
  constructor
  · linarith
  · linarith

end

end PlanetAir
