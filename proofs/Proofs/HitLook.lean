module

public import Mathlib

/-!
# A hit's flash, proved

`src/lib/three/fx/hitLook.js`. A hit's flash `a` seconds after its rise `r` (`0 < r < L`, `L` its
life) is `(1 − (a − r)/(L − r))²` of its peak (`flashAt`, past the rise and inside its life). Over
the reals:

* `fall_nonneg`, `fall_le_one`: it is a share of the peak;
* `fall_anti`: past its peak it only fades;
* `fall_end`: it is out at the end of its life.
-/

namespace HitLook

public section

/-- The flash's share of its peak, `a` seconds in, past its rise `r`, inside its life `L`. -/
noncomputable def fall (r L a : ℝ) : ℝ := (1 - (a - r) / (L - r)) ^ 2

theorem fall_nonneg (r L a : ℝ) : 0 ≤ fall r L a := sq_nonneg _

theorem fall_le_one {r L a : ℝ} (hrL : r < L) (ha : r ≤ a) (hL : a ≤ L) : fall r L a ≤ 1 := by
  unfold fall
  have hp : 0 < L - r := by linarith
  have h0 : 0 ≤ (a - r) / (L - r) := div_nonneg (by linarith) hp.le
  have h1 : (a - r) / (L - r) ≤ 1 := (div_le_one hp).mpr (by linarith)
  nlinarith

theorem fall_anti {r L a₁ a₂ : ℝ} (hrL : r < L) (h1 : r ≤ a₁) (h : a₁ ≤ a₂) (h2 : a₂ ≤ L) :
    fall r L a₂ ≤ fall r L a₁ := by
  unfold fall
  have hp : 0 < L - r := by linarith
  have e1 : (a₁ - r) / (L - r) ≤ (a₂ - r) / (L - r) :=
    div_le_div_of_nonneg_right (by linarith) hp.le
  have e2 : (a₂ - r) / (L - r) ≤ 1 := (div_le_one hp).mpr (by linarith)
  have e0 : 0 ≤ (a₁ - r) / (L - r) := div_nonneg (by linarith) hp.le
  nlinarith

theorem fall_end {r L : ℝ} (hrL : r < L) : fall r L L = 0 := by
  unfold fall
  have hp : L - r ≠ 0 := by linarith
  rw [div_self hp]
  norm_num

end

end HitLook
