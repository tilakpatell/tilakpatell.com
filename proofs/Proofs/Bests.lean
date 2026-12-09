module

public import Mathlib

/-!
# The arcade's bests, proved

C-137's arcade board (`src/components/rickmorty/world/arcadeBests.js`) gives each kept best a
medal by its game's three marks, bronze, silver and gold. What `rankOf` keeps, stated over the
reals and proved:

* `rank_le_three`: a best meets at most three marks;
* `rank_mono`, `rankLow_anti`: a better best (more skips, more right; or a shorter time) never
  has a lesser medal;
* `rank_gold`, `rankLow_gold`: with the marks in order, gold is exactly meeting the last mark,
  so a gold best has met silver's and bronze's too;
* `sewer_gold`: the sewer's fastest run, unbitten, its speed ramping from `speed` to `top` over
  `goal` metres, takes `goal / (top - speed) * log (top / speed)` seconds; at 8, 14 and 420 that
  is under the sewer's gold of 42 s, so gold can be had.
-/

open Real

namespace Bests

public section

/-! ## The marks, the most wins -/

/-- `rankOf` where the most wins: the marks `a`, `b`, `c` a best `v` meets. -/
noncomputable def rank (a b c v : ℝ) : ℕ :=
  (if a ≤ v then 1 else 0) + (if b ≤ v then 1 else 0) + (if c ≤ v then 1 else 0)

theorem rank_le_three (a b c v : ℝ) : rank a b c v ≤ 3 := by
  unfold rank
  split_ifs <;> simp

theorem rank_mono (a b c : ℝ) {v w : ℝ} (h : v ≤ w) : rank a b c v ≤ rank a b c w := by
  unfold rank
  by_cases ha : a ≤ v <;> by_cases hb : b ≤ v <;> by_cases hc : c ≤ v <;>
    simp only [ha, hb, hc, ite_true, ite_false] <;>
    split_ifs <;> first | omega | (exfalso; linarith)

theorem rank_gold {a b c : ℝ} (hab : a ≤ b) (hbc : b ≤ c) (v : ℝ) : rank a b c v = 3 ↔ c ≤ v := by
  unfold rank
  constructor
  · intro h
    by_contra hc
    simp only [hc, ite_false] at h
    split_ifs at h <;> omega
  · intro hc
    have hb : b ≤ v := le_trans hbc hc
    have ha : a ≤ v := le_trans hab hb
    simp [ha, hb, hc]

/-! ## The marks, the least wins -/

/-- `rankOf` where the least wins (a time): the marks a best `v` comes in at or under. -/
noncomputable def rankLow (a b c v : ℝ) : ℕ :=
  (if v ≤ a then 1 else 0) + (if v ≤ b then 1 else 0) + (if v ≤ c then 1 else 0)

theorem rankLow_anti (a b c : ℝ) {v w : ℝ} (h : v ≤ w) : rankLow a b c w ≤ rankLow a b c v := by
  unfold rankLow
  by_cases ha : w ≤ a <;> by_cases hb : w ≤ b <;> by_cases hc : w ≤ c <;>
    simp only [ha, hb, hc, ite_true, ite_false] <;>
    split_ifs <;> first | omega | (exfalso; linarith)

theorem rankLow_gold {a b c : ℝ} (hba : b ≤ a) (hcb : c ≤ b) (v : ℝ) :
    rankLow a b c v = 3 ↔ v ≤ c := by
  unfold rankLow
  constructor
  · intro h
    by_contra hc
    simp only [hc, ite_false] at h
    split_ifs at h <;> omega
  · intro hc
    have hb : v ≤ b := le_trans hc hcb
    have ha : v ≤ a := le_trans hb hba
    simp [ha, hb, hc]

/-! ## The sewer's gold within reach -/

/-- `sewerFloor`: the fastest run down a drain whose speed ramps from `s` to `t` over `g`. -/
noncomputable def floor (s t g : ℝ) : ℝ := g / (t - s) * log (t / s)

theorem sewer_gold : floor 8 14 420 < 42 := by
  unfold floor
  have hexp : (7 / 4 : ℝ) < exp (3 / 5) := by
    have := Real.quadratic_le_exp_of_nonneg (x := (3 / 5 : ℝ)) (by norm_num)
    linarith [show (1 : ℝ) + 3 / 5 + (3 / 5) ^ 2 / 2 = 1.78 by norm_num]
  have hlog : log (7 / 4) < 3 / 5 := (Real.log_lt_iff_lt_exp (by norm_num)).2 hexp
  have h : (14 : ℝ) / 8 = 7 / 4 := by norm_num
  rw [h]
  norm_num
  linarith

end

end Bests
