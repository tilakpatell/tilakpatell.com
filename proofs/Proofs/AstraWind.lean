module

public import Mathlib

/-!
# The wind aloft on a generated world, proved

The jet stream and the climb to it (`src/lib/space/jet.js`, read by `src/lib/space/world.js`'s
`jetOf` and `windOf`). The jet is the thermal wind `k / ω` (`k` the positive rest of
`(g / (2 √½ T)) · (ΔT / L) · Δz`) held to the speed a contrast can drive, `b = √(g Δz ΔT / T)`;
the wind at a height is `s + (j − s) · e(x)` with `e(x) = x² (3 − 2x)` the smoothstep, `x`
clamped to [0, 1]. Over the reals, the constants as variables:

* `jet_nonneg`, `jet_le_bound`: the jet is never negative and never past its bound;
* `thermal_anti`: a faster turn gives a weaker thermal wind;
* `ease_mem`, `ease_mono`: the smoothstep lies in [0, 1] on [0, 1] and only rises there;
* `wind_mem`: with the jet over the surface wind, the wind at any height lies between them;
* `wind_mono`: and it only rises with height.
-/

namespace AstraWind

public section

/-- The jet: the thermal wind `k / ω`, held to the bound `b`. -/
noncomputable def jet (k ω b : ℝ) : ℝ := min (k / ω) b

theorem jet_nonneg {k ω b : ℝ} (hk : 0 ≤ k) (hω : 0 < ω) (hb : 0 ≤ b) : 0 ≤ jet k ω b := by
  unfold jet
  exact le_min (div_nonneg hk hω.le) hb

theorem jet_le_bound (k ω b : ℝ) : jet k ω b ≤ b := min_le_right _ _

theorem thermal_anti {k ω₁ ω₂ : ℝ} (hk : 0 < k) (h1 : 0 < ω₁) (h12 : ω₁ < ω₂) : k / ω₂ < k / ω₁ :=
  div_lt_div_of_pos_left hk h1 h12

/-- The smoothstep. -/
def ease (x : ℝ) : ℝ := x ^ 2 * (3 - 2 * x)

theorem ease_mem {x : ℝ} (h0 : 0 ≤ x) (h1 : x ≤ 1) : ease x ∈ Set.Icc 0 1 := by
  unfold ease
  constructor
  · have : 0 ≤ 3 - 2 * x := by linarith
    positivity
  · nlinarith [sq_nonneg (x - 1), mul_nonneg h0 (sub_nonneg.mpr h1)]

theorem ease_mono {a b : ℝ} (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ 1) : ease a ≤ ease b := by
  unfold ease
  have hd : 0 ≤ b - a := by linarith
  have key : 2 * (a ^ 2 + a * b + b ^ 2) ≤ 3 * (a + b) := by
    nlinarith [mul_nonneg ha (sub_nonneg.mpr (le_trans hab hb)),
      mul_nonneg (le_trans ha hab) (sub_nonneg.mpr hb), sq_nonneg (a - b)]
  have : b ^ 2 * (3 - 2 * b) - a ^ 2 * (3 - 2 * a) =
      (b - a) * (3 * (a + b) - 2 * (a ^ 2 + a * b + b ^ 2)) := by ring
  nlinarith [mul_nonneg hd (sub_nonneg.mpr key)]

/-- The wind at a height whose eased share is `e`. -/
def wind (s j e : ℝ) : ℝ := s + (j - s) * e

theorem wind_mem {s j e : ℝ} (hsj : s ≤ j) (h0 : 0 ≤ e) (h1 : e ≤ 1) :
    wind s j e ∈ Set.Icc s j := by
  unfold wind
  have hd : 0 ≤ j - s := by linarith
  constructor
  · nlinarith [mul_nonneg hd h0]
  · nlinarith [mul_nonneg hd (sub_nonneg.mpr h1)]

theorem wind_mono {s j a b : ℝ} (hsj : s ≤ j) (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ 1) :
    wind s j (ease a) ≤ wind s j (ease b) := by
  unfold wind
  have hd : 0 ≤ j - s := by linarith
  nlinarith [mul_nonneg hd (sub_nonneg.mpr (ease_mono ha hab hb))]

end

end AstraWind
