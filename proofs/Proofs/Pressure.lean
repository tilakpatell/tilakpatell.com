module

public import Mathlib

/-!
# The hit budget's bounds

`src/lib/npc/pressure.js`'s `waitFor`: the wait before the next hit may land is the base
wait times four factors, each either 1 or its own: flying straight (`sf`, a half), jinking
(`J`, two), boosting (`B`, two) and being close (`cf`, a half). Each factor lies between 1 and
its own, so for a base of nought or more the wait is never negative (`wait_nonneg`) and lies
between `base · sf · cf` and `base · J · B` (`wait_lower`, `wait_upper`), which are
`FACTORS.least` and `FACTORS.most` times the base. However few tokens a level asks for, one
shooter is always live (`tokens_pos`).
-/

namespace Pressure

public section

/-- `waitFor`, with each factor as it was chosen. -/
def wait (base s j b c : ℝ) : ℝ := base * s * j * b * c

theorem wait_nonneg {base s j b c : ℝ} (h0 : 0 ≤ base) (hs : 0 ≤ s) (hj : 0 ≤ j)
    (hb : 0 ≤ b) (hc : 0 ≤ c) : 0 ≤ wait base s j b c := by
  unfold wait
  exact mul_nonneg (mul_nonneg (mul_nonneg (mul_nonneg h0 hs) hj) hb) hc

/-- The wait is no less than the base times the two halving factors. -/
theorem wait_lower {base s j b c sf cf : ℝ} (h0 : 0 ≤ base) (hsf : 0 ≤ sf) (hcf : 0 ≤ cf)
    (hs : sf ≤ s) (hj : 1 ≤ j) (hb : 1 ≤ b) (hc : cf ≤ c) :
    base * sf * cf ≤ wait base s j b c := by
  unfold wait
  have h1 : base * sf ≤ base * s := mul_le_mul_of_nonneg_left hs h0
  have h2 : base * s ≤ base * s * j :=
    le_mul_of_one_le_right (mul_nonneg h0 (hsf.trans hs)) hj
  have h3 : base * s * j ≤ base * s * j * b :=
    le_mul_of_one_le_right (mul_nonneg h0 (hsf.trans hs) |>.trans h2) hb
  have h4 : 0 ≤ base * s * j * b := (mul_nonneg h0 (hsf.trans hs)).trans (h2.trans h3)
  calc base * sf * cf ≤ base * s * j * b * cf :=
        mul_le_mul_of_nonneg_right (h1.trans (h2.trans h3)) hcf
    _ ≤ base * s * j * b * c := mul_le_mul_of_nonneg_left hc h4

/-- The wait is no more than the base times the two doubling factors. -/
theorem wait_upper {base s j b c J B : ℝ} (h0 : 0 ≤ base) (hs0 : 0 ≤ s) (hs : s ≤ 1)
    (hj0 : 0 ≤ j) (hj : j ≤ J) (hb0 : 0 ≤ b) (hb : b ≤ B) (hc : c ≤ 1) :
    wait base s j b c ≤ base * J * B := by
  unfold wait
  have hJ : 0 ≤ J := hj0.trans hj
  have h1 : base * s ≤ base := mul_le_of_le_one_right h0 hs
  have h2 : base * s * j ≤ base * J := mul_le_mul h1 hj hj0 h0
  have h3 : base * s * j * b ≤ base * J * B := mul_le_mul h2 hb hb0 (mul_nonneg h0 hJ)
  have h4 : 0 ≤ base * s * j * b := mul_nonneg (mul_nonneg (mul_nonneg h0 hs0) hj0) hb0
  exact (mul_le_of_le_one_right h4 hc).trans h3

/-- `createPressure`'s tokens: at least one, whatever was asked. -/
theorem tokens_pos (n : ℕ) : 1 ≤ max 1 n := le_max_left _ _

end

end Pressure
