module

public import Mathlib

/-!
# The listening post’s dial: how clear a signal comes in, proved

Contact’s dial (`src/components/universe/places/home/contactDial.js`) hears a world’s signal
at `f` with the dial at `d` as `clarity w d f = (max 0 (1 - |d - f| / w))²`, `w` (`WIDTH`) how
far off it is still heard. Over the reals, with `w > 0`:

* it is a share (`clarity_bounds`), all of it on the signal (`clarity_on`), none from `w` off
  (`clarity_far`), the same either side (`clarity_symm`), and never less nearer the signal
  (`clarity_mono`);
* the fine knob turns the dial a step `s` at a time, and a signal is locked within `lock` of it
  (`LOCK`); with `lock ≥ s / 2` some whole number of steps is always within `lock` of any signal
  (`steps_reach`), so the knob can always land on one.
-/

namespace ContactDial

public section

/-- How clear a signal at `f` comes in with the dial at `d`. -/
noncomputable def clarity (w d f : ℝ) : ℝ := (max 0 (1 - |d - f| / w)) ^ 2

theorem clarity_bounds {w : ℝ} (hw : 0 < w) (d f : ℝ) :
    0 ≤ clarity w d f ∧ clarity w d f ≤ 1 := by
  unfold clarity
  have h0 : 0 ≤ max 0 (1 - |d - f| / w) := le_max_left _ _
  have h1 : max 0 (1 - |d - f| / w) ≤ 1 :=
    max_le (by norm_num) (by have := div_nonneg (abs_nonneg (d - f)) hw.le; linarith)
  exact ⟨pow_nonneg h0 2, pow_le_one₀ h0 h1⟩

theorem clarity_on (w f : ℝ) : clarity w f f = 1 := by
  unfold clarity
  simp

theorem clarity_far {w d f : ℝ} (hw : 0 < w) (h : w ≤ |d - f|) : clarity w d f = 0 := by
  unfold clarity
  have : 1 ≤ |d - f| / w := (one_le_div hw).mpr h
  rw [max_eq_left (by linarith)]
  norm_num

theorem clarity_symm (w d f : ℝ) : clarity w d f = clarity w f d := by
  unfold clarity
  rw [abs_sub_comm]

theorem clarity_mono {w d e f : ℝ} (hw : 0 < w) (h : |d - f| ≤ |e - f|) :
    clarity w e f ≤ clarity w d f := by
  unfold clarity
  have he : 0 ≤ max 0 (1 - |e - f| / w) := le_max_left _ _
  have hde : max 0 (1 - |e - f| / w) ≤ max 0 (1 - |d - f| / w) :=
    max_le_max le_rfl (by have := div_le_div_of_nonneg_right h hw.le; linarith)
  exact pow_le_pow_left₀ he hde 2

/-- Some whole number of steps `s` is within `lock` of any signal, `lock` at least half a step. -/
theorem steps_reach {s lock : ℝ} (hs : 0 < s) (hl : s / 2 ≤ lock) (f : ℝ) :
    ∃ n : ℤ, |n * s - f| ≤ lock := by
  refine ⟨round (f / s), ?_⟩
  have hr : |f / s - round (f / s)| ≤ 1 / 2 := abs_sub_round (f / s)
  have e : (round (f / s) : ℝ) * s - f = -((f / s - round (f / s)) * s) := by
    field_simp
    ring
  rw [e, abs_neg, abs_mul, abs_of_pos hs]
  calc |f / s - round (f / s)| * s ≤ 1 / 2 * s := mul_le_mul_of_nonneg_right hr hs.le
    _ = s / 2 := by ring
    _ ≤ lock := hl

end

end ContactDial
