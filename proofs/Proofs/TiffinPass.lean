module

public import Mathlib

/-!
# The Tiffin House's pass, proved

What the pass adds on top of a guest's verdict (`src/components/dickansh/tiffin/pass.js`): a
streak of `n` guests served well adds `streakShare n`, `step` of the tip for each in a row after
the first, `cap` steps at most; a regular served their usual adds `loyal` for each visit, `lcap`
visits at most; the day's special adds `share` of the points. The tip's part is rounded to the
nearest five, the points' to the nearest whole. What those rules keep, over the reals:

* `share_bounds`: a streak's share is never below nought nor above `step * cap` (a half, in
  `pass.js`);
* `share_mono`: one more in a row never adds less;
* `loyal_bounds`: a regular's loyalty pays at least one visit's worth and at most `lcap`'s;
* `tip_le`: whatever the streak and the visits, the pass adds no more to a tip `t` than
  `t * step * cap`, the loyalty's cap and half a five's rounding;
* `points_le`: the special adds no more than `share` of the points and half a point.
-/

namespace TiffinPass

public section

/-- `streakShare` in `pass.js`: `step` for each in a row after the first, `cap` steps at most. -/
noncomputable def streakShare (step : ℝ) (cap n : ℕ) : ℝ := step * (min cap (n - 1) : ℕ)

theorem share_bounds {step : ℝ} (hs : 0 ≤ step) (cap n : ℕ) :
    0 ≤ streakShare step cap n ∧ streakShare step cap n ≤ step * cap := by
  unfold streakShare
  refine ⟨mul_nonneg hs (Nat.cast_nonneg _), mul_le_mul_of_nonneg_left ?_ hs⟩
  exact_mod_cast min_le_left cap (n - 1)

theorem share_mono {step : ℝ} (hs : 0 ≤ step) (cap n : ℕ) :
    streakShare step cap n ≤ streakShare step cap (n + 1) := by
  unfold streakShare
  refine mul_le_mul_of_nonneg_left ?_ hs
  exact_mod_cast min_le_min_left cap (by omega)

/-- The loyalty in `bonus`: `loyal` for each visit, one at least and `lcap` at most. -/
def loyalty (loyal : ℝ) (lcap v : ℕ) : ℝ := loyal * (min lcap (max 1 v) : ℕ)

theorem loyal_bounds {loyal : ℝ} (hl : 0 ≤ loyal) {lcap : ℕ} (hc : 1 ≤ lcap) (v : ℕ) :
    loyal ≤ loyalty loyal lcap v ∧ loyalty loyal lcap v ≤ loyal * lcap := by
  unfold loyalty
  refine ⟨?_, mul_le_mul_of_nonneg_left (by exact_mod_cast min_le_left _ _) hl⟩
  have h1 : (1 : ℝ) ≤ (min lcap (max 1 v) : ℕ) := by exact_mod_cast le_min hc (le_max_left 1 v)
  calc loyal = loyal * 1 := (mul_one loyal).symm
    _ ≤ _ := mul_le_mul_of_nonneg_left h1 hl

/-- The tip the pass adds: `r`, the streak's share of `t` rounded to a five (within half of
one), and the loyalty, paid or not (`paid` 0 or 1; at most 1 is all it needs). -/
theorem tip_le {step t r loyal : ℝ} (hs : 0 ≤ step) (ht : 0 ≤ t) (hl : 0 ≤ loyal) {cap n lcap v : ℕ}
    (hc : 1 ≤ lcap) {paid : ℝ} (hp1 : paid ≤ 1)
    (hr : r ≤ t * streakShare step cap n + 5 / 2) :
    r + paid * loyalty loyal lcap v ≤ t * (step * cap) + 5 / 2 + loyal * lcap := by
  have hsh := (share_bounds hs cap n).2
  have hlo := loyal_bounds hl hc v
  have h1 : t * streakShare step cap n ≤ t * (step * cap) := mul_le_mul_of_nonneg_left hsh ht
  have h2 : paid * loyalty loyal lcap v ≤ loyalty loyal lcap v := by
    have : 0 ≤ loyalty loyal lcap v := le_trans hl hlo.1
    nlinarith
  linarith [hlo.2]

/-- The points the special adds: `q`, `share` of the points `p` rounded (within half of one). -/
theorem points_le {p share q : ℝ} (hq : q ≤ p * share + 1 / 2) (hs : share ≤ 1 / 4) (hp : 0 ≤ p) :
    q ≤ p / 4 + 1 / 2 := by
  nlinarith

end

end TiffinPass
