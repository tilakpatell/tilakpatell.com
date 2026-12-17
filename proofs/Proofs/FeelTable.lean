module

public import Mathlib

/-!
# What a fight feels like, proved

`src/lib/feel/events.js` and `src/lib/feel/kick.js`. Each channel of the feel table is a line in
the event's weight, `a + b·w` (`a`, `b` at least nought, `a + b` within the channel's cap `c`),
scaled by its setting `s`, and held under the cap by a `min` (`feelOf`'s `at`). Over the reals:

* `clamp_nonneg`, `clamp_le_one`: a weight or a setting is clamped to nought to one;
* `line_nonneg`, `line_le_cap`: for a weight and a setting in nought to one, a channel is at
  least nought and within its cap, so `min_never_bites`: the cap's `min` changes nothing;
* `held_le_cap`: whatever the line, the `min` keeps it within the cap;
* `reduced_still`: with motion reduced (the setting times nought) the shake and the kick are
  nought;
* `step_not_grow`: a kick's step (both offsets times `e^(−dt/τ)`, `dt ≥ 0`, `τ > 0`) never
  grows its size;
* `capped_size`: a kick past its cap, scaled by `c / m` along its own way, is at its cap.
-/

namespace FeelTable

public section

/-- `clamp01`: what is not above nought is nought, what is not below one is one. -/
noncomputable def clamp (v : ℝ) : ℝ := if 0 < v then (if v < 1 then v else 1) else 0

theorem clamp_nonneg (v : ℝ) : 0 ≤ clamp v := by
  unfold clamp
  split_ifs <;> linarith

theorem clamp_le_one (v : ℝ) : clamp v ≤ 1 := by
  unfold clamp
  split_ifs <;> linarith

/-- A channel's line at weight `w`, scaled by its setting `s` (`feelOf`'s `at`, before its cap). -/
def line (a b w s : ℝ) : ℝ := (a + b * w) * s

theorem line_nonneg {a b w s : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hw : 0 ≤ w) (hs : 0 ≤ s) :
    0 ≤ line a b w s := by
  unfold line
  have : 0 ≤ b * w := mul_nonneg hb hw
  exact mul_nonneg (by linarith) hs

theorem line_le_cap {a b c w s : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hc : a + b ≤ c)
    (hw0 : 0 ≤ w) (hw1 : w ≤ 1) (hs1 : s ≤ 1) : line a b w s ≤ c := by
  unfold line
  have h1 : b * w ≤ b := by nlinarith
  have h2 : 0 ≤ a + b * w := by nlinarith
  have h3 : (a + b * w) * s ≤ a + b * w := by nlinarith
  linarith

theorem min_never_bites {a b c w s : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hc : a + b ≤ c)
    (hw0 : 0 ≤ w) (hw1 : w ≤ 1) (hs1 : s ≤ 1) :
    min c (line a b w s) = line a b w s :=
  min_eq_right (line_le_cap ha hb hc hw0 hw1 hs1)

theorem held_le_cap (c x : ℝ) : min c x ≤ c := min_le_left c x

/-- With motion reduced the shake's and the kick's setting is times nought. -/
theorem reduced_still (a b w s : ℝ) : line a b w (s * 0) = 0 := by
  unfold line
  ring

/-- A kick's step: both offsets times `k = e^(−dt/τ)`; its size (squared) never grows. -/
theorem step_not_grow {x y dt τ : ℝ} (hdt : 0 ≤ dt) (hτ : 0 < τ) :
    (Real.exp (-dt / τ) * x) ^ 2 + (Real.exp (-dt / τ) * y) ^ 2 ≤ x ^ 2 + y ^ 2 := by
  have hk0 : 0 ≤ Real.exp (-dt / τ) := (Real.exp_pos _).le
  have hk1 : Real.exp (-dt / τ) ≤ 1 := by
    apply Real.exp_le_one_iff.mpr
    exact div_nonpos_of_nonpos_of_nonneg (by linarith) hτ.le
  have hk : Real.exp (-dt / τ) ^ 2 ≤ 1 := by nlinarith
  have hs : 0 ≤ x ^ 2 + y ^ 2 := by positivity
  calc (Real.exp (-dt / τ) * x) ^ 2 + (Real.exp (-dt / τ) * y) ^ 2
      = Real.exp (-dt / τ) ^ 2 * (x ^ 2 + y ^ 2) := by ring
    _ ≤ 1 * (x ^ 2 + y ^ 2) := mul_le_mul_of_nonneg_right hk hs
    _ = x ^ 2 + y ^ 2 := one_mul _

/-- A kick past its cap `c`, its size `m = √(x² + y²) > c ≥ 0`, scaled by `c / m`, is at its cap. -/
theorem capped_size {x y c : ℝ} (hc : 0 ≤ c) (hm : c < Real.sqrt (x ^ 2 + y ^ 2)) :
    (x * (c / Real.sqrt (x ^ 2 + y ^ 2))) ^ 2 + (y * (c / Real.sqrt (x ^ 2 + y ^ 2))) ^ 2
      = c ^ 2 := by
  have hpos : 0 < Real.sqrt (x ^ 2 + y ^ 2) := lt_of_le_of_lt hc hm
  have hsq : Real.sqrt (x ^ 2 + y ^ 2) ^ 2 = x ^ 2 + y ^ 2 :=
    Real.sq_sqrt (by positivity)
  have hne : Real.sqrt (x ^ 2 + y ^ 2) ≠ 0 := hpos.ne'
  field_simp
  rw [hsq]

end

end FeelTable
