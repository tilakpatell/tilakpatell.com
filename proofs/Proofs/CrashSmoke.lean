module

public import Mathlib

/-!
# A crash's smoke and its sparks, proved

`src/components/universe/crashSmoke.js`. A puff's alpha `t` of the way through its life, `age`
seconds old, is `m · min 1 (age / f) · left²`, `left = min 1 ((1 − t) / (2/3))` (`smokeAlpha`; `f`
is `SMOKE.fadeIn`, `m` the puff's most). A puff's light is wrapped round its far side,
`((1 + c) / 2)²` of the light at its side's cosine `c` (`wrapLight`). A spark or a plate that
meets the ground going into it at `u` (`u < 0`) with `w` along it comes back off at `−σ·u` and
`l·w` (`fallOn`: `σ` is `STREAK.skip`, `l` `STREAK.slide`). Over the reals:

* `alpha_nonneg` and `alpha_le`: a puff's alpha is never below nothing nor above its most;
* `left_anti`: past its middle it only thins;
* `wrap_nonneg`, `wrap_le_one` and `wrap_mono`: its light is a share, more toward the light;
* `skip_out`: off the ground it goes back up, never on into it;
* `skip_slower`: each skip leaves it slower than it met the ground (its speed's square no more).
-/

namespace CrashSmoke

public section

/-- How much of a puff's life is left to thin over, a share. -/
noncomputable def left (t : ℝ) : ℝ := min 1 ((1 - t) / (2 / 3))

/-- A puff's alpha `t` of the way through its life, `age` seconds old (`f` its fade in, `m` its
most). -/
noncomputable def alpha (t age f m : ℝ) : ℝ := m * min 1 (age / f) * left t ^ 2

/-- A puff's light at its side's cosine to the light. -/
noncomputable def wrap (c : ℝ) : ℝ := ((1 + c) / 2) ^ 2

theorem left_nonneg {t : ℝ} (ht : t ≤ 1) : 0 ≤ left t := by
  unfold left
  apply le_min zero_le_one
  apply div_nonneg <;> linarith

theorem left_le_one (t : ℝ) : left t ≤ 1 := min_le_left _ _

theorem left_anti {t₁ t₂ : ℝ} (h : t₁ ≤ t₂) : left t₂ ≤ left t₁ := by
  unfold left
  apply min_le_min_left
  apply div_le_div_of_nonneg_right _ (by norm_num)
  linarith

theorem alpha_nonneg {t age f m : ℝ} (ht : t ≤ 1) (ha : 0 ≤ age) (hf : 0 < f) (hm : 0 ≤ m) :
    0 ≤ alpha t age f m := by
  unfold alpha
  have : 0 ≤ min 1 (age / f) := le_min zero_le_one (div_nonneg ha hf.le)
  have := left_nonneg ht
  positivity

theorem alpha_le {t age f m : ℝ} (ht : t ≤ 1) (ha : 0 ≤ age) (hf : 0 < f) (hm : 0 ≤ m) :
    alpha t age f m ≤ m := by
  unfold alpha
  have i0 : 0 ≤ min 1 (age / f) := le_min zero_le_one (div_nonneg ha hf.le)
  have i1 : min 1 (age / f) ≤ 1 := min_le_left _ _
  have l0 := left_nonneg ht
  have l1 := left_le_one t
  have sq1 : left t ^ 2 ≤ 1 := by nlinarith
  have sq0 : 0 ≤ left t ^ 2 := sq_nonneg _
  have : min 1 (age / f) * left t ^ 2 ≤ 1 := by nlinarith
  calc m * min 1 (age / f) * left t ^ 2 = m * (min 1 (age / f) * left t ^ 2) := by ring
    _ ≤ m * 1 := mul_le_mul_of_nonneg_left this hm
    _ = m := mul_one m

theorem wrap_nonneg (c : ℝ) : 0 ≤ wrap c := sq_nonneg _

theorem wrap_le_one {c : ℝ} (h0 : -1 ≤ c) (h1 : c ≤ 1) : wrap c ≤ 1 := by
  unfold wrap
  have a : 0 ≤ (1 + c) / 2 := by linarith
  have b : (1 + c) / 2 ≤ 1 := by linarith
  nlinarith

theorem wrap_mono {c₁ c₂ : ℝ} (h0 : -1 ≤ c₁) (h : c₁ ≤ c₂) : wrap c₁ ≤ wrap c₂ := by
  unfold wrap
  have a : 0 ≤ (1 + c₁) / 2 := by linarith
  have b : (1 + c₁) / 2 ≤ (1 + c₂) / 2 := by linarith
  nlinarith

theorem skip_out {σ u : ℝ} (hσ : 0 ≤ σ) (hu : u < 0) : 0 ≤ -σ * u := by
  nlinarith

theorem skip_slower {σ l u w : ℝ} (hσ0 : 0 ≤ σ) (hσ : σ ≤ 1) (hl0 : 0 ≤ l) (hl : l ≤ 1) :
    (σ * u) ^ 2 + (l * w) ^ 2 ≤ u ^ 2 + w ^ 2 := by
  have a : σ ^ 2 ≤ 1 := by nlinarith
  have b : l ^ 2 ≤ 1 := by nlinarith
  have au := mul_le_mul_of_nonneg_right a (sq_nonneg u)
  have bw := mul_le_mul_of_nonneg_right b (sq_nonneg w)
  nlinarith

end

end CrashSmoke
