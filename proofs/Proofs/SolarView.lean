module

public import Mathlib
public import Proofs.SystemLaw

/-!
# The Sun's apparent radius and the planets' order in the home system

`placeSun` in `src/components/universe/solarLimb.js` scales the photosphere about the eye.
The camera can see the same disc even when the real centre lies beyond the far plane.
`position` in `src/components/universe/solarSystem.js` measures each planet's distance in
units of the current Earth-to-Sun distance before applying the map's power law.
-/

namespace SolarView

public section

/-- The camera reserves the fraction `share` of the distance to its far plane for the Sun. -/
noncomputable def scale (far share d r : ℝ) : ℝ := min 1 (far * share / (d + r))

/-- The scale in `placeSun` keeps points in front of the eye and never enlarges the model. -/
theorem scale_bounds {far share d r : ℝ} (hf : 0 < far) (hs : 0 < share) (hd : 0 < d)
    (hr : 0 ≤ r) : 0 < scale far share d r ∧ scale far share d r ≤ 1 :=
  ⟨lt_min zero_lt_one (div_pos (mul_pos hf hs) (add_pos_of_pos_of_nonneg hd hr)),
    min_le_left _ _⟩

/-- A sphere already inside the reserved range keeps its original position and size. -/
theorem near_unchanged {far share d r : ℝ} (hd : 0 < d) (hr : 0 ≤ r)
    (h : d + r ≤ far * share) : scale far share d r = 1 :=
  min_eq_left ((one_le_div (add_pos_of_pos_of_nonneg hd hr)).mpr h)

/-- Even the farthest point of the photosphere stays strictly inside the far plane. -/
theorem far_clear {far share d r : ℝ} (hf : 0 < far) (hs : share < 1)
    (hd : 0 < d) (hr : 0 ≤ r) :
    scale far share d r * d + scale far share d r * r < far := by
  rw [← mul_add]
  have h := add_pos_of_pos_of_nonneg hd hr
  exact lt_of_le_of_lt ((le_div_iff₀ h).mp (min_le_right 1 (far * share / (d + r))))
    (mul_lt_of_lt_one_right hf hs)

/-- From outside the Sun, the tangent ray makes the same angle with the centre after scaling. -/
theorem angular_radius {far share d r : ℝ} (hf : 0 < far) (hs : 0 < share)
    (hr : 0 ≤ r) (h : r < d) :
    Real.arcsin (scale far share d r * r / (scale far share d r * d)) =
      Real.arcsin (r / d) := by
  have hs' := (scale_bounds hf hs (hr.trans_lt h) hr).1
  rw [mul_div_mul_left _ _ hs'.ne']

/-- The current Earth-to-Sun distance maps to exactly the original orbit anchor. -/
theorem earth_fixed (anchor power : ℝ) {unit : ℝ} (hu : 0 < unit) :
    SystemLaw.law anchor power (unit / unit) = anchor := by
  rw [div_self hu.ne', SystemLaw.law_anchor]

/-- Using Earth's changing distance as the unit keeps the order of heliocentric distances. -/
theorem orbit_order {anchor power unit x y : ℝ} (ha : 0 < anchor) (hp : 0 < power)
    (hu : 0 < unit) (hx : 0 ≤ x) (hxy : x < y) :
    SystemLaw.law anchor power (x / unit) < SystemLaw.law anchor power (y / unit) :=
  SystemLaw.law_strictMono ha hp (div_nonneg hx hu.le) (div_lt_div_of_pos_right hxy hu)

end

end SolarView
