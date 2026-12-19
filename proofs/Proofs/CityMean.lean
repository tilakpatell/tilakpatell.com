module

public import Mathlib

/-!
# A far tower keeps its light, proved

`src/astra/city/lights.js`'s `filtered` blends a window pattern's value `p` towards the pattern's
mean `m` by a weight clamped to [0, 1]: `p + (m − p) · min(1, max(0, w))`. The weight does not
depend on the pattern. Over the reals:

* `mean_kept`: over any nonempty set of samples, the blend's mean is the pattern's own mean at
  every weight, so a tower fading into the distance neither brightens nor dims;
* `filtered_zero`, `filtered_one`: a weight of nought or less gives the pattern, sharp; one or
  more gives the mean;
* `filtered_between`: every blend lies between the pattern and its mean.
-/

namespace CityMean

public section

/-- `Math.min(1, Math.max(0, w))`. -/
noncomputable def clamp01 (w : ℝ) : ℝ := min 1 (max 0 w)

/-- `lights.js`'s `filtered`. -/
noncomputable def filtered (p m w : ℝ) : ℝ := p + (m - p) * clamp01 w

theorem clamp01_mem (w : ℝ) : 0 ≤ clamp01 w ∧ clamp01 w ≤ 1 :=
  ⟨le_min zero_le_one (le_max_left _ _), min_le_left _ _⟩

theorem mean_kept {ι : Type*} {s : Finset ι} (hs : s.Nonempty) (p : ι → ℝ) (w : ℝ) :
    (∑ i ∈ s, filtered (p i) ((∑ j ∈ s, p j) / s.card) w) / s.card =
      (∑ j ∈ s, p j) / s.card := by
  have hc : (s.card : ℝ) ≠ 0 := by exact_mod_cast hs.card_pos.ne'
  have hm : (s.card : ℝ) * ((∑ j ∈ s, p j) / s.card) = ∑ j ∈ s, p j := by field_simp
  unfold filtered
  rw [Finset.sum_add_distrib, ← Finset.sum_mul, Finset.sum_sub_distrib, Finset.sum_const,
    nsmul_eq_mul, hm, sub_self, zero_mul, add_zero]

theorem filtered_zero (p m : ℝ) {w : ℝ} (hw : w ≤ 0) : filtered p m w = p := by
  unfold filtered clamp01
  rw [max_eq_left hw, min_eq_right zero_le_one, mul_zero, add_zero]

theorem filtered_one (p m : ℝ) {w : ℝ} (hw : 1 ≤ w) : filtered p m w = m := by
  unfold filtered clamp01
  rw [max_eq_right (by linarith), min_eq_left hw]
  ring

theorem filtered_between (p m w : ℝ) :
    min p m ≤ filtered p m w ∧ filtered p m w ≤ max p m := by
  obtain ⟨h0, h1⟩ := clamp01_mem w
  unfold filtered
  rcases le_total p m with h | h
  · rw [min_eq_left h, max_eq_right h]
    constructor <;> nlinarith
  · rw [min_eq_right h, max_eq_left h]
    constructor <;> nlinarith

end

end CityMean
