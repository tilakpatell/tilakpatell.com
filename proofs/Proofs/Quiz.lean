module

public import Mathlib

/-!
# The quiz's points, proved

The picture hall's quiz in Dickansh's world (`src/components/dickansh/quiz.js`'s `points`)
scores a right answer by how long it took: `top` at once, falling in a straight line to
`floor` at the question's `limit`, the time clamped to `[0, limit]`, and then rounded to a
whole number (`Math.round`, here `⌊x + 1/2⌋`). A wrong answer scores nought. What it keeps,
stated over the reals with its constants as variables and proved:

* `pts_zero`, `pts_limit`: `top` at once, `floor` on the bell;
* `pts_bounds`: a right answer is worth between `floor` and `top`, whenever it comes;
* `pts_anti`: a slower right answer never scores more than a faster one;
* `round_mono`, `round_bounds`: rounding keeps both, so the whole points a friend sees do
  too (with `floor` and `top` whole, as 500 and 1,000 are);
* `pts_beats_wrong`: every right answer outscores a wrong one when `floor` is above nought.
-/

namespace Quiz

public section

/-- The time an answer took, held to the question's clock. -/
noncomputable def held (limit ms : ℝ) : ℝ := max 0 (min limit ms)

/-- `points` for a right answer, before rounding. -/
noncomputable def pts (top floor limit ms : ℝ) : ℝ :=
  floor + (top - floor) * (1 - held limit ms / limit)

theorem held_mem {limit : ℝ} (hl : 0 ≤ limit) (ms : ℝ) :
    0 ≤ held limit ms ∧ held limit ms ≤ limit := by
  unfold held
  constructor
  · exact le_max_left _ _
  · exact max_le hl (min_le_left _ _)

theorem held_mono (limit : ℝ) {a b : ℝ} (h : a ≤ b) : held limit a ≤ held limit b := by
  unfold held
  exact max_le_max le_rfl (min_le_min le_rfl h)

theorem pts_zero (top floor : ℝ) {limit : ℝ} (hl : 0 < limit) :
    pts top floor limit 0 = top := by
  unfold pts held
  simp [min_eq_right hl.le]

theorem pts_limit (top floor : ℝ) {limit : ℝ} (hl : 0 < limit) :
    pts top floor limit limit = floor := by
  unfold pts held
  rw [min_self, max_eq_right hl.le, div_self hl.ne']
  ring

theorem pts_bounds {top floor limit : ℝ} (hf : floor ≤ top) (hl : 0 < limit) (ms : ℝ) :
    floor ≤ pts top floor limit ms ∧ pts top floor limit ms ≤ top := by
  obtain ⟨h0, h1⟩ := held_mem hl.le ms
  have u0 : 0 ≤ held limit ms / limit := div_nonneg h0 hl.le
  have u1 : held limit ms / limit ≤ 1 := (div_le_one hl).mpr h1
  have d : 0 ≤ top - floor := sub_nonneg.mpr hf
  unfold pts
  constructor
  · nlinarith
  · nlinarith

theorem pts_anti {top floor limit : ℝ} (hf : floor ≤ top) (hl : 0 < limit) {a b : ℝ}
    (h : a ≤ b) : pts top floor limit b ≤ pts top floor limit a := by
  have hm : held limit a / limit ≤ held limit b / limit :=
    div_le_div_of_nonneg_right (held_mono limit h) hl.le
  have d : 0 ≤ top - floor := sub_nonneg.mpr hf
  unfold pts
  nlinarith

/-- `Math.round` for the values here: the nearest whole number, a half going up. -/
noncomputable def round (x : ℝ) : ℤ := ⌊x + 1 / 2⌋

theorem round_mono {x y : ℝ} (h : x ≤ y) : round x ≤ round y := by
  unfold round
  exact Int.floor_le_floor (by linarith)

theorem round_int (n : ℤ) : round n = n := by
  unfold round
  rw [Int.floor_eq_iff]
  constructor <;> linarith

theorem round_bounds {lo hi : ℤ} {x : ℝ} (h0 : (lo : ℝ) ≤ x) (h1 : x ≤ hi) :
    lo ≤ round x ∧ round x ≤ hi := by
  constructor
  · simpa [round_int] using round_mono h0
  · simpa [round_int] using round_mono h1

theorem pts_beats_wrong {top floor limit : ℝ} (hf : floor ≤ top) (hl : 0 < limit)
    (hpos : 0 < floor) (ms : ℝ) : 0 < pts top floor limit ms :=
  lt_of_lt_of_le hpos (pts_bounds hf hl ms).1

end

end Quiz
