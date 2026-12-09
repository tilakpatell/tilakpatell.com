module

public import Mathlib

/-!
# The Citadel's shifts, worked again, proved

What a shift worked again keeps (`src/components/rickmorty/citadel/shifts.js`): each one worked
again pays `pay` (the wallet's `found`, 30), at most `cap` of them a visit (`SHIFT_PAY.repeats`,
three), and the best time kept is the least of the times. Stated and proved:

* `visit_le_cap`: however many shifts are worked again in a visit, they pay no more
  than `cap` of them;
* `visit_lt_quest`: with `cap * pay < quest` (three at 30 against a quest's 200), a visit's
  shifts together pay less than one quest, so the story is always worth more than going round again;
* `best_le_was` and `best_le_time`: the best kept is no slower than the one before it, nor than
  the time just run, so a best only ever comes down.
-/

namespace Shift

public section

/-- What `k` shifts worked again in a visit pay: `createShifts` pays the first `cap` of them. -/
def visitPay (k cap pay : ℕ) : ℕ := min k cap * pay

theorem visit_le_cap (k cap pay : ℕ) : visitPay k cap pay ≤ cap * pay := by
  unfold visitPay
  exact Nat.mul_le_mul_right pay (min_le_right k cap)

theorem visit_lt_quest {k cap pay quest : ℕ} (h : cap * pay < quest) : visitPay k cap pay < quest :=
  lt_of_le_of_lt (visit_le_cap k cap pay) h

/-- The rates in `shifts.js` and `economy.js`: three a visit at 30, against a quest's 200. -/
theorem rates : visitPay 3 3 30 < 200 := visit_lt_quest (by norm_num)

/-- `keepBest`: the time run is kept when it beats the one before, else the one before stays. -/
noncomputable def keep (was t : ℝ) : ℝ := if t < was then t else was

theorem best_le_was (was t : ℝ) : keep was t ≤ was := by
  unfold keep
  split_ifs with h
  · exact h.le
  · exact le_rfl

theorem best_le_time (was t : ℝ) : keep was t ≤ t := by
  unfold keep
  split_ifs with h
  · exact le_rfl
  · exact not_lt.mp h

end

end Shift
