module

public import Mathlib

/-!
# The Tiffin House's people turning, proved

`src/components/dickansh/tiffin/staffmove.js`'s `turnToward`: a frame turns a share
`k = 1 − e^(−rate·dt)` of what is left to the goal, `δ` (the heading's difference, wrapped the
short way). Proved, for `rate > 0` and `dt > 0`:

* `share_bounds`: the share is in `(0, 1)`: every frame turns some of the way, never all of it;
* `left_after`, `left_less`, `never_past`: what is left after the frame is `(1 − k) δ`, less than
  before, and on the same side as before: it never overshoots the goal;
* `left_steps`: after `n` frames of the same length, `(1 − k)ⁿ δ` is left: it eases out
  geometrically and never turns back.
-/

namespace StaffTurn

public section

open Real

/-- The share of what's left turned in a frame. -/
noncomputable def share (rate dt : ℝ) : ℝ := 1 - exp (-(rate * dt))

theorem share_bounds {rate dt : ℝ} (hr : 0 < rate) (hd : 0 < dt) :
    0 < share rate dt ∧ share rate dt < 1 := by
  have hp : 0 < rate * dt := mul_pos hr hd
  unfold share
  constructor
  · have : exp (-(rate * dt)) < 1 := Real.exp_lt_one_iff.mpr (by linarith)
    linarith
  · have := exp_pos (-(rate * dt)); linarith

/-- What's left to turn after a frame that turns `k δ` of `δ`. -/
theorem left_after (k δ : ℝ) : δ - k * δ = (1 - k) * δ := by ring

theorem left_less {k δ : ℝ} (h0 : 0 < k) (h1 : k < 1) (hδ : δ ≠ 0) :
    |(1 - k) * δ| < |δ| := by
  rw [abs_mul, abs_of_pos (by linarith : (0 : ℝ) < 1 - k)]
  have := abs_pos.mpr hδ
  nlinarith

theorem never_past {k δ : ℝ} (h1 : k < 1) : 0 ≤ ((1 - k) * δ) * δ := by
  have : 0 ≤ 1 - k := by linarith
  nlinarith [sq_nonneg δ, mul_nonneg this (sq_nonneg δ)]

theorem left_steps (k δ : ℝ) (n : ℕ) :
    Nat.iterate (fun x => x - k * x) n δ = (1 - k) ^ n * δ := by
  induction n generalizing δ with
  | zero => simp
  | succ n ih =>
    rw [Function.iterate_succ_apply, ih]
    ring

end

end StaffTurn
