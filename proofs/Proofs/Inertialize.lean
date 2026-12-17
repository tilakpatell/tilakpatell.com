module

public import Mathlib

/-!
# A change of clip, inertialized, proved

`src/lib/three/inertialize.js`. At a change of clip each bone keeps its offset from the new clip
and lets it go along a critically damped spring at rate `y`. Only the spin that closes the offset is
carried, `c` times the offset with `0 ≤ c ≤ y`, so `t` seconds on the share of the offset left is
`e^(−yt) (1 + (y − c) t)` (`left`). Over the reals:

* `left_zero`: on the frame of the change the whole offset is shown, so nothing pops;
* `left_nonneg`: the share never goes below nothing, so no bone swings past the new clip;
* `left_anti`: it only ever shrinks, so no bone comes back.
-/

namespace Inertialize

public section

/-- The share of a bone's offset left `t` seconds after a change: the spring at rate `y`, the
offset closing at `c` times itself to begin with. -/
noncomputable def left (y c t : ℝ) : ℝ := Real.exp (-(y * t)) * (1 + (y - c) * t)

theorem left_zero (y c : ℝ) : left y c 0 = 1 := by
  unfold left
  simp

theorem left_nonneg {y c t : ℝ} (hc : c ≤ y) (ht : 0 ≤ t) : 0 ≤ left y c t := by
  unfold left
  have h : 0 ≤ (y - c) * t := mul_nonneg (by linarith) ht
  exact mul_nonneg (Real.exp_pos _).le (by linarith)

theorem left_anti {y c t₁ t₂ : ℝ} (hc0 : 0 ≤ c) (hc : c ≤ y) (h1 : 0 ≤ t₁) (h : t₁ ≤ t₂) :
    left y c t₂ ≤ left y c t₁ := by
  unfold left
  have hk0 : 0 ≤ y - c := by linarith
  have hky : y - c ≤ y := by linarith
  have hd0 : 0 ≤ t₂ - t₁ := by linarith
  have hA : 1 ≤ 1 + (y - c) * t₁ := by nlinarith [mul_nonneg hk0 h1]
  -- 1 + k t₂ ≤ (1 + k t₁)(1 + k d), d = t₂ − t₁
  have e1 : 1 + (y - c) * t₂ ≤ (1 + (y - c) * t₁) * (1 + (y - c) * (t₂ - t₁)) := by
    nlinarith [mul_nonneg (mul_nonneg hk0 h1) (mul_nonneg hk0 hd0)]
  -- 1 + k d ≤ e^(y d)
  have e2 : 1 + (y - c) * (t₂ - t₁) ≤ Real.exp (y * (t₂ - t₁)) := by
    have hx := Real.add_one_le_exp (y * (t₂ - t₁))
    have hm := mul_le_mul_of_nonneg_right hky hd0
    linarith
  have e3 : 1 + (y - c) * t₂ ≤ (1 + (y - c) * t₁) * Real.exp (y * (t₂ - t₁)) :=
    le_trans e1 (mul_le_mul_of_nonneg_left e2 (by linarith))
  have hexp : Real.exp (-(y * t₂)) * Real.exp (y * (t₂ - t₁)) = Real.exp (-(y * t₁)) := by
    rw [← Real.exp_add]
    congr 1
    ring
  calc Real.exp (-(y * t₂)) * (1 + (y - c) * t₂)
      ≤ Real.exp (-(y * t₂)) * ((1 + (y - c) * t₁) * Real.exp (y * (t₂ - t₁))) :=
        mul_le_mul_of_nonneg_left e3 (Real.exp_pos _).le
    _ = Real.exp (-(y * t₂)) * Real.exp (y * (t₂ - t₁)) * (1 + (y - c) * t₁) := by ring
    _ = Real.exp (-(y * t₁)) * (1 + (y - c) * t₁) := by rw [hexp]

end

end Inertialize
