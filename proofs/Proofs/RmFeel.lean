module

public import Mathlib

/-!
# C-137's feedback, proved

`src/components/rickmorty/world/feedback.js`: footsteps fall one a stride (`stepsOver`: the
distance carried from the last plus this frame's, `n = ⌊total / stride⌋` steps, the rest carried
on), at `STRIDE` 1.15 m walking and 1.7 m running; a patrol's fall slows the sim for its hitstop
through `lib/three/feel.js`'s `scale`. Stated over the reals, and proved:

* `steps_split`, `carried_bounds`: the steps and what's carried make up the whole distance, and
  what's carried lies in `[0, stride)`, so no step is lost or counted twice frame on frame;
* `cadence_walk`, `cadence_run`: at Morty's walk (3.6 m/s) and run (7 m/s) that's under 4 and
  under 5 steps a second;
* `slowed_le`: frames slowed by a hitstop of `h` seconds, each of `dt > 0`, number no more than
  `h / dt` rounded up: the sim is slowed for the hitstop and no longer.
-/

namespace RmFeel

public section

/-- `feedback.js`'s `stepsOver`, its count and its rest. -/
noncomputable def steps (total stride : ℝ) : ℤ := ⌊total / stride⌋
noncomputable def carried (total stride : ℝ) : ℝ := total - steps total stride * stride

theorem steps_split (total stride : ℝ) :
    (steps total stride : ℝ) * stride + carried total stride = total := by
  unfold carried
  ring

theorem carried_bounds {total stride : ℝ} (hs : 0 < stride) :
    0 ≤ carried total stride ∧ carried total stride < stride := by
  unfold carried steps
  have h1 := Int.floor_le (total / stride)
  have h2 := Int.lt_floor_add_one (total / stride)
  have e : total / stride * stride = total := div_mul_cancel₀ total hs.ne'
  constructor
  · have := mul_le_mul_of_nonneg_right h1 hs.le
    linarith
  · have := mul_lt_mul_of_pos_right h2 hs
    nlinarith

theorem cadence_walk : (3.6 : ℝ) / 1.15 < 4 := by norm_num

theorem cadence_run : (7 : ℝ) / 1.7 < 5 := by norm_num

/-- `n` frames of `dt` each, all inside a hitstop of `h`, fit in it: `n · dt ≤ h + dt`. -/
theorem slowed_le {n : ℕ} {h dt : ℝ} (hdt : 0 < dt) (hin : ((n : ℝ) - 1) * dt < h) :
    (n : ℝ) ≤ h / dt + 1 := by
  rw [div_add_one hdt.ne', le_div_iff₀ hdt]
  nlinarith

end

end RmFeel
