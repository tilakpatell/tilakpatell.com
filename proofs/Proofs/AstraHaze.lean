module

public import Mathlib

/-!
# Astra's haze: the measured column where the eye is, its colour, and what it lets one see

The haze of Astra's `air` switch (`src/astra/aerosol.js`: `aerosolHere`, `visibilityKm`, and the
shader's `airHazeTint` in `src/astra/air.js`), stated over the reals and proved, its constants as
variables:

* `here_bounds`: over snow the column is cleaner by at most the share `s ≤ 1`, in damp air it
  grows by at most `1 + h`: for snow and damp each in `[0, 1]` the column where the eye is lies
  between `(1 − s) c` and `(1 + h) c`, and is never negative;
* `tint_between`: the haze's tint, `1 + (k − 1) w` for the background's share `w ∈ [0, 1]` of the
  column, lies between grey (1) and the spectrum's own factor `k` for its channel;
* `visibility_antitone`: Koschmieder's visibility, `3.912 / ((g + 6.25 c) / H)`, falls as the
  column `c` rises: more haze never lets one see further.
-/

namespace AstraHaze

public section

/-- The column where the eye is: cleaner over snow `σ`, swollen in damp air `δ`. -/
def here (c s h σ δ : ℝ) : ℝ := c * (1 - s * σ) * (1 + h * δ)

theorem here_bounds {c s h σ δ : ℝ} (hc : 0 ≤ c) (hs0 : 0 ≤ s) (hs1 : s ≤ 1) (hh : 0 ≤ h)
    (hσ0 : 0 ≤ σ) (hσ1 : σ ≤ 1) (hδ0 : 0 ≤ δ) (hδ1 : δ ≤ 1) :
    0 ≤ here c s h σ δ ∧ (1 - s) * c ≤ here c s h σ δ ∧ here c s h σ δ ≤ (1 + h) * c := by
  unfold here
  have a0 : 0 ≤ 1 - s * σ := by nlinarith
  have a1 : 1 - s ≤ 1 - s * σ := by nlinarith
  have a2 : 1 - s * σ ≤ 1 := by nlinarith
  have b0 : 1 ≤ 1 + h * δ := by nlinarith
  have b1 : 1 + h * δ ≤ 1 + h := by nlinarith
  refine ⟨?_, ?_, ?_⟩
  · have := mul_nonneg hc a0
    nlinarith
  · have hca : c * (1 - s) ≤ c * (1 - s * σ) := mul_le_mul_of_nonneg_left a1 hc
    have hcb : 0 ≤ c * (1 - s * σ) := mul_nonneg hc a0
    nlinarith
  · have hcb : 0 ≤ c * (1 - s * σ) := mul_nonneg hc a0
    have hcc : c * (1 - s * σ) ≤ c := by nlinarith
    nlinarith

/-- The haze's tint on one channel: grey blended toward the spectrum's factor `k`
by the share `w`. -/
def tint (k w : ℝ) : ℝ := 1 + (k - 1) * w

theorem tint_between {k w : ℝ} (hw0 : 0 ≤ w) (hw1 : w ≤ 1) :
    min 1 k ≤ tint k w ∧ tint k w ≤ max 1 k := by
  unfold tint
  constructor
  · rcases le_total 1 k with h | h
    · rw [min_eq_left h]; nlinarith
    · rw [min_eq_right h]; nlinarith
  · rcases le_total 1 k with h | h
    · rw [max_eq_right h]; nlinarith
    · rw [max_eq_left h]; nlinarith

/-- Koschmieder's visibility at the ground for a gas `g` and a column `c`, scale height `H`. -/
noncomputable def visibility (g c H : ℝ) : ℝ := 3.912 / ((g + 6.25 * c) / H)

theorem visibility_antitone {g H c₁ c₂ : ℝ} (hg : 0 < g) (hH : 0 < H) (h1 : 0 ≤ c₁)
    (h12 : c₁ ≤ c₂) : visibility g c₂ H ≤ visibility g c₁ H := by
  unfold visibility
  have p1 : 0 < (g + 6.25 * c₁) / H := div_pos (by linarith) hH
  have le : (g + 6.25 * c₁) / H ≤ (g + 6.25 * c₂) / H :=
    div_le_div_of_nonneg_right (by linarith) hH.le
  exact div_le_div_of_nonneg_left (by norm_num) p1 le

end

end AstraHaze
