module

public import Mathlib

/-!
# A hurt ship's smoke, proved

`src/lib/three/fx/hurtLook.js`. How far a system's health `h` is under a threshold `b` (`b > 0`)
is `clamp01 ((b − h) / b)` (`share`); its smoke's rate, density, darkness, size and life are each
`lo + (hi − lo) · share` with `lo ≤ hi` (`smokeOf`). A puff `t` of the way through its life
(`0 ≤ t ≤ 1`) is `1 + (g − 1)(1 − (1 − t)²)` times its first radius (`grow`, `g ≥ 1` is
`PUFF.grow`) and `min 1 (age / f) · (1 − t)` of its most density (`thin`, `f` `PUFF.fadeIn`). Over
the reals:

* `share_nonneg`, `share_le_one`, `share_anti`: a share, only growing as health falls;
* `lerp_mono`: so every one of the smoke's numbers only grows as health falls, from `lo` to `hi`;
* `grow_ge_one`, `grow_mono`: a puff is never smaller than it was born, and only widens;
* `thin_nonneg`, `thin_le_one`: its density is a share of its most.
-/

namespace HurtLook

public section

/-- `x` held inside `[0, 1]`. -/
noncomputable def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

/-- How far health `h` is under the threshold `b`. -/
noncomputable def share (h b : ℝ) : ℝ := clamp01 ((b - h) / b)

/-- One of the smoke's numbers at share `k`. -/
def lerp (lo hi k : ℝ) : ℝ := lo + (hi - lo) * k

/-- A puff's radius against its first, `t` of the way through its life. -/
def grow (g t : ℝ) : ℝ := 1 + (g - 1) * (1 - (1 - t) ^ 2)

/-- A puff's density against its most. -/
noncomputable def thin (t age f : ℝ) : ℝ := min 1 (age / f) * (1 - t)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max le_rfl (min_le_min_left _ h)

theorem share_nonneg (h b : ℝ) : 0 ≤ share h b := clamp01_nonneg _

theorem share_le_one (h b : ℝ) : share h b ≤ 1 := clamp01_le_one _

theorem share_anti {h₁ h₂ b : ℝ} (hb : 0 < b) (h : h₁ ≤ h₂) : share h₂ b ≤ share h₁ b := by
  unfold share
  apply clamp01_mono
  apply div_le_div_of_nonneg_right _ hb.le
  linarith

theorem lerp_mono {lo hi k₁ k₂ : ℝ} (hl : lo ≤ hi) (hk : k₁ ≤ k₂) :
    lerp lo hi k₁ ≤ lerp lo hi k₂ := by
  unfold lerp
  have : 0 ≤ hi - lo := by linarith
  nlinarith

theorem grow_ge_one {g t : ℝ} (hg : 1 ≤ g) (h0 : 0 ≤ t) (h1 : t ≤ 1) : 1 ≤ grow g t := by
  unfold grow
  have a : 0 ≤ g - 1 := by linarith
  have b : 0 ≤ 1 - (1 - t) ^ 2 := by nlinarith
  nlinarith

theorem grow_mono {g t₁ t₂ : ℝ} (hg : 1 ≤ g) (h : t₁ ≤ t₂) (h1 : t₂ ≤ 1) :
    grow g t₁ ≤ grow g t₂ := by
  unfold grow
  have a : 0 ≤ g - 1 := by linarith
  have b : (1 - t₂) ^ 2 ≤ (1 - t₁) ^ 2 := by nlinarith
  nlinarith

theorem thin_nonneg {t age f : ℝ} (ht : t ≤ 1) (ha : 0 ≤ age) (hf : 0 < f) : 0 ≤ thin t age f := by
  unfold thin
  have : 0 ≤ min 1 (age / f) := le_min zero_le_one (div_nonneg ha hf.le)
  have : 0 ≤ 1 - t := by linarith
  positivity

theorem thin_le_one {t age f : ℝ} (h0 : 0 ≤ t) (ht : t ≤ 1) (ha : 0 ≤ age) (hf : 0 < f) :
    thin t age f ≤ 1 := by
  unfold thin
  have i0 : 0 ≤ min 1 (age / f) := le_min zero_le_one (div_nonneg ha hf.le)
  have i1 : min 1 (age / f) ≤ 1 := min_le_left _ _
  have : 0 ≤ 1 - t := by linarith
  have : 1 - t ≤ 1 := by linarith
  nlinarith

end

end HurtLook
