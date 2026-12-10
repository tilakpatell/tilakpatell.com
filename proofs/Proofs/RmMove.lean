module

public import Mathlib

/-!
# Morty's feet, proved

`src/components/rickmorty/world/move.js`: each frame Morty's velocity `v` goes towards the one
asked for, `t`, by at most `most = rate · dt` (`approach`), so `v' = v + s • (t − v)` with
`s = min 1 (most / ‖t − v‖)`. The rate (`rateFor`) is his acceleration, his braking when he's
asked for less or turns on the spot, and either times the air share off the ground; his facing
turns a share `e ∈ [0, 1]` of the way round a frame (`lib/ease.js`’s `damp`). Stated in any
real normed space (the ground's plane is one) with `move.js`'s constants, and proved:

* `between`: the step lies between where he was and where he's asked to go, so he is never
  faster than the faster of the two (`never_faster`);
* `gap_shrinks`, `gap_step`: what's left to go is `(1 − s)` of it, so `gap − most` when that's
  more than nothing, and nothing once it's within `most`: he never goes past it;
* `gap_after`: frame on frame, `n` frames leave `max (gap − n · most) 0`, so he arrives within
  `⌈gap / most⌉` frames;
* `rate_bounds`: the rate lies between the air's acceleration and the ground's braking;
* `run_stops`: from a run (7 m/s) at `DECEL = 200` m/s² he stops within 0.04 s, and at
  `ACCEL = 40` m/s² he is at a run within 0.18 s (`run_starts`);
* `turn_never_past`: his facing never turns past where he's going, and never further from it;
* `curve_odd`, `curve_ends`, `curve_le`, `curve_mono`: the right stick bent by its square keeps
  its sign, is whole at either end, never more than the stick and only grows with it.
-/

namespace RmMove

public section

variable {E : Type*} [NormedAddCommGroup E] [NormedSpace ℝ E]

/-- `move.js`'s numbers. -/
noncomputable def ACCEL : ℝ := 40
noncomputable def DECEL : ℝ := 200
noncomputable def AIR : ℝ := 0.6

theorem step_eq (v t : E) (s : ℝ) : v + s • (t - v) = (1 - s) • v + s • t := by
  rw [smul_sub, sub_smul, one_smul]
  abel

theorem between (v t : E) {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    ‖v + s • (t - v)‖ ≤ (1 - s) * ‖v‖ + s * ‖t‖ := by
  rw [step_eq]
  calc ‖(1 - s) • v + s • t‖ ≤ ‖(1 - s) • v‖ + ‖s • t‖ := norm_add_le _ _
    _ = (1 - s) * ‖v‖ + s * ‖t‖ := by
      rw [norm_smul, norm_smul, Real.norm_of_nonneg (by linarith), Real.norm_of_nonneg h0]

theorem never_faster (v t : E) {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    ‖v + s • (t - v)‖ ≤ max ‖v‖ ‖t‖ := by
  refine (between v t h0 h1).trans ?_
  have hv := le_max_left ‖v‖ ‖t‖
  have ht := le_max_right ‖v‖ ‖t‖
  nlinarith

theorem gap_shrinks (v t : E) {s : ℝ} (h1 : s ≤ 1) :
    ‖t - (v + s • (t - v))‖ = (1 - s) * ‖t - v‖ := by
  have : t - (v + s • (t - v)) = (1 - s) • (t - v) := by
    rw [sub_smul, one_smul]
    abel
  rw [this, norm_smul, Real.norm_of_nonneg (by linarith)]

/-- What's left to go after a step of at most `most`: `approach`'s two cases. -/
theorem gap_step (v t : E) {most : ℝ} (hm : 0 < most) (hg : most < ‖t - v‖) :
    ‖t - (v + (most / ‖t - v‖) • (t - v))‖ = ‖t - v‖ - most := by
  have hpos : 0 < ‖t - v‖ := hm.trans hg
  rw [gap_shrinks v t (by rw [div_le_one hpos]; exact hg.le)]
  field_simp

/-- The gap frame on frame, at `most` a frame. -/
noncomputable def gapAfter (g most : ℝ) : ℕ → ℝ
  | 0 => g
  | n + 1 => max (gapAfter g most n - most) 0

theorem gap_after (g most : ℝ) (hg : 0 ≤ g) (hm : 0 ≤ most) (n : ℕ) :
    gapAfter g most n = max (g - n * most) 0 := by
  induction n with
  | zero => simp [gapAfter, hg]
  | succ n ih =>
    simp only [gapAfter, ih]
    push_cast
    rcases le_total 0 (g - n * most) with h | h
    · rw [max_eq_left h]
      ring_nf
    · rw [max_eq_right h]
      rw [max_eq_right (by linarith), max_eq_right (by nlinarith)]

/-- `rateFor`: braking or speeding up, times the air share off the ground. -/
noncomputable def rate (slowing air : Bool) : ℝ :=
  (if slowing then DECEL else ACCEL) * (if air then AIR else 1)

theorem rate_bounds (slowing air : Bool) :
    ACCEL * AIR ≤ rate slowing air ∧ rate slowing air ≤ DECEL := by
  unfold rate ACCEL DECEL AIR
  cases slowing <;> cases air <;> norm_num

theorem run_stops : (7 : ℝ) / DECEL ≤ 0.04 := by unfold DECEL; norm_num

theorem run_starts : (7 : ℝ) / ACCEL ≤ 0.18 := by unfold ACCEL; norm_num

/-- His facing: `d` left to turn, a share `e ∈ [0, 1]` of it turned. -/
theorem turn_never_past {d e : ℝ} (h0 : 0 ≤ e) (h1 : e ≤ 1) :
    |d - e * d| ≤ |d| ∧ 0 ≤ (d - e * d) * d := by
  have : d - e * d = (1 - e) * d := by ring
  rw [this, abs_mul, abs_of_nonneg (by linarith : (0 : ℝ) ≤ 1 - e)]
  constructor
  · nlinarith [abs_nonneg d]
  · nlinarith [mul_self_nonneg d]

/-! ## The right stick (`padActs.js`'s `stickCurve`) -/

/-- A stick's reading `v ∈ [−1, 1]` bent by its square, its sign kept: `v |v|`. -/
noncomputable def curve (v : ℝ) : ℝ := v * |v|

theorem curve_odd (v : ℝ) : curve (-v) = -curve v := by
  unfold curve
  rw [abs_neg]
  ring

theorem curve_ends : curve 1 = 1 ∧ curve (-1) = -1 := by
  unfold curve
  norm_num

theorem curve_le {v : ℝ} (h : |v| ≤ 1) : |curve v| ≤ |v| := by
  unfold curve
  rw [abs_mul, abs_abs]
  nlinarith [abs_nonneg v]

theorem curve_mono {u v : ℝ} (h0 : 0 ≤ u) (huv : u ≤ v) : curve u ≤ curve v := by
  unfold curve
  rw [abs_of_nonneg h0, abs_of_nonneg (h0.trans huv)]
  nlinarith

end

end RmMove
