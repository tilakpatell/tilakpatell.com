module

public import Proofs.Sky

/-!
# A body of gas from inside itself, proved

`src/components/universe/sky/gas.js`'s `withinOf`: the share of its glow a body of a region's gas
gives the sky from `dist` off its middle,
`least + (1 − least) · smoothstep(from · r, to · r, dist)`, so a body the place is inside is no
lift over the whole frame. Stated over the reals with its
numbers as variables, and proved:

* `within_bounds`: the share lies between `least` and 1, for a `least` of 1 or less;
* `within_mono`: and never falls as the place draws away from the body's middle.
-/

namespace SkyGas

public section

/-- `withinOf(dist, r)`, its edges `a = from · r` and `b = to · r`. -/
noncomputable def within (least a b dist : ℝ) : ℝ := least + (1 - least) * Sky.smooth a b dist

theorem within_bounds {least : ℝ} (h1 : least ≤ 1) (a b dist : ℝ) :
    least ≤ within least a b dist ∧ within least a b dist ≤ 1 := by
  unfold within
  obtain ⟨s0, s1⟩ := Sky.smooth_bounds a b dist
  have hk : 0 ≤ 1 - least := by linarith
  constructor
  · nlinarith [mul_nonneg hk s0]
  · nlinarith [mul_le_mul_of_nonneg_left s1 hk]

theorem within_mono {least a b x y : ℝ} (h1 : least ≤ 1) (hab : a < b) (hxy : x ≤ y) :
    within least a b x ≤ within least a b y := by
  unfold within
  have hk : 0 ≤ 1 - least := by linarith
  nlinarith [mul_le_mul_of_nonneg_left (Sky.smooth_mono hab hxy) hk]

end

end SkyGas
