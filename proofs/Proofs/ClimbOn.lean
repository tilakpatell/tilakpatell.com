module

public import Mathlib

/-!
# A ship leaving a planet's air, its climb proved

The way up out of a generated planet (`src/lib/land/flight/touchdown.js`'s `climbOn`), a step of
`dt` seconds, stated over the reals with its constants as variables (`CLIMB_PITCH`, `CLIMB_TURN`,
the climb's top speed and `CLIMB_PUSH`), and proved. The pitch is brought up toward the climb's
by `turn · dt` a step and never past it (`step`); the speed the same toward the top
(`top · push · dt`); the roll is let go by `max 0 (1 − 2 dt)` of it a step. So, whatever the
frame's length:

* `step_ge`: the nose and the speed never fall: the ship climbs on, never dips back;
* `step_le_goal`: below the climb's pitch (or speed), a step never passes it;
* `step_keeps`: at or past it, a step leaves it as it is (a faster ship is kept as it is);
* `step_reaches`: a step long enough reaches it;
* `roll_abs_le`: the wings are only ever levelled, never banked further.
-/

namespace ClimbOn

public section

/-- One step of `climbOn`'s pitch (or its speed): toward `goal` by `rate · dt`, never past it. -/
noncomputable def step (goal rate dt was : ℝ) : ℝ :=
  if was < goal then min goal (was + rate * dt) else was

/-- One step of the roll, let go. -/
noncomputable def roll (dt r : ℝ) : ℝ := r * max 0 (1 - 2 * dt)

theorem step_ge {goal rate dt was : ℝ} (hr : 0 ≤ rate) (hd : 0 ≤ dt) :
    was ≤ step goal rate dt was := by
  unfold step
  split_ifs with h
  · exact le_min h.le (by nlinarith [mul_nonneg hr hd])
  · exact le_rfl

theorem step_le_goal {goal rate dt was : ℝ} (h : was ≤ goal) : step goal rate dt was ≤ goal := by
  unfold step
  split_ifs with hw
  · exact min_le_left _ _
  · exact h

theorem step_keeps {goal rate dt was : ℝ} (h : goal ≤ was) : step goal rate dt was = was := by
  unfold step
  simp [not_lt.mpr h]

theorem step_reaches {goal rate dt was : ℝ} (hw : was < goal) (hlong : goal ≤ was + rate * dt) :
    step goal rate dt was = goal := by
  unfold step
  simp [hw, min_eq_left hlong]

theorem roll_abs_le {dt r : ℝ} (hd : 0 ≤ dt) : |roll dt r| ≤ |r| := by
  unfold roll
  rw [abs_mul, abs_of_nonneg (le_max_left 0 (1 - 2 * dt))]
  have h1 : max 0 (1 - 2 * dt) ≤ 1 := max_le zero_le_one (by linarith)
  calc |r| * max 0 (1 - 2 * dt) ≤ |r| * 1 := mul_le_mul_of_nonneg_left h1 (abs_nonneg r)
    _ = |r| := mul_one _

end

end ClimbOn
