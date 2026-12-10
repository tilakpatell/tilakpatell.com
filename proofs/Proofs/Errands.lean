module

public import Mathlib

/-!
# The town's errands, proved

A courier's parcel (`src/components/rickmorty/world/town/errands.js`) comes with a clock: `base`
seconds and the streets' way to the doorstep, the two legs' sum `m`, at `pace` (`timeFor`, rounded
up). What it keeps, stated over the reals and proved:

* `errand_reachable`: Morty, running at `run`, faster than `pace`, straight at the doorstep
  (`e`, never longer than the streets' way), gets there with `base` seconds or more to spare;
* `legs_ge_line`: the two legs' sum is never shorter than the straight line, so `e ≤ m` holds.
-/

namespace Errands

public section

/-- `timeFor` before it's rounded up. -/
noncomputable def clock (base pace m : ℝ) : ℝ := base + m / pace

theorem legs_ge_line (dx dz : ℝ) : Real.sqrt (dx ^ 2 + dz ^ 2) ≤ |dx| + |dz| := by
  rw [Real.sqrt_le_left (by positivity)]
  nlinarith [abs_nonneg dx, abs_nonneg dz, sq_abs dx, sq_abs dz,
    mul_nonneg (abs_nonneg dx) (abs_nonneg dz)]

theorem errand_reachable {base pace run e m : ℝ} (hp : 0 < pace) (hr : pace < run) (he : 0 ≤ e)
    (hem : e ≤ m) : e / run + base ≤ clock base pace m := by
  unfold clock
  have h1 : e / run ≤ e / pace := div_le_div_of_nonneg_left he hp hr.le
  have h2 : e / pace ≤ m / pace := div_le_div_of_nonneg_right hem hp.le
  linarith

end

end Errands
