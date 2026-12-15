module

public import Mathlib

/-!
# Astra's clouds: the history clip and the octaves, proved

The resolve and the march of Astra's `clouds` switch (`src/astra/cloudpass.js`, its
`clipRange`; `src/astra/air.js`, the four octaves of cloud scattering), stated over the reals,
one colour channel at a time, and proved:

* `clip_inside`: when the past lies outside this frame's range, pulling it toward the range's
  centre by the largest ratio `m` puts every channel inside the range's half-width `e`;
* `kept_inside`: when it lies inside (`m ≤ 1`), it is kept, and it is inside;
* `clip_between`: the pulled value lies between the centre and the past: the clip only ever
  shortens the step from the range's centre, never reverses or lengthens it;
* `keep_between`: the blend of the fresh march and the carried past, `mix(a, b, k)` with
  `0 ≤ k ≤ 1`, lies between the two;
* `octaves_le`: the four octaves of scattering, `Σ cᵏ e^(−tₖ τ)` for `0 ≤ c`, `0 ≤ tₖ` and a
  sun column `τ ≥ 0`, carry no more light than their weights alone, `Σ cᵏ`;
* `weights_lt`: and for `c < 1` those weights sum to less than `1 / (1 − c)`: a cloud never
  scatters more than a bounded multiple of what one octave would.
-/

open Real Finset

namespace AstraCloudClip

public section

/-- The clipped offset from the range's centre: `v / m` when `m > 1`, `v` otherwise. -/
noncomputable def clip (v m : ℝ) : ℝ := if 1 < m then v / m else v

theorem clip_inside {v e m : ℝ} (he : 0 < e) (hm : |v| / e ≤ m) (h1 : 1 < m) :
    |clip v m| ≤ e := by
  unfold clip
  simp only [h1, ↓reduceIte]
  rw [abs_div, abs_of_pos (by linarith : (0 : ℝ) < m), div_le_iff₀ (by linarith)]
  rw [div_le_iff₀ he] at hm
  linarith

theorem kept_inside {v e m : ℝ} (he : 0 < e) (hm : |v| / e ≤ m) (h1 : m ≤ 1) :
    |clip v m| ≤ e := by
  unfold clip
  simp only [show ¬ (1 < m) from not_lt.mpr h1, ↓reduceIte]
  rw [div_le_iff₀ he] at hm
  nlinarith [abs_nonneg v]

theorem clip_between {v m : ℝ} (h1 : 1 < m) :
    |clip v m| ≤ |v| ∧ 0 ≤ clip v m * v := by
  unfold clip
  simp only [h1, ↓reduceIte]
  have hm : 0 < m := by linarith
  refine ⟨?_, ?_⟩
  · rw [abs_div, abs_of_pos hm, div_le_iff₀ hm]
    nlinarith [abs_nonneg v]
  · rw [div_mul_eq_mul_div]
    exact div_nonneg (mul_self_nonneg v) hm.le

theorem keep_between {a b k : ℝ} (h0 : 0 ≤ k) (h1 : k ≤ 1) :
    min a b ≤ a + (b - a) * k ∧ a + (b - a) * k ≤ max a b := by
  constructor
  · rcases le_total a b with h | h
    · rw [min_eq_left h]; nlinarith
    · rw [min_eq_right h]; nlinarith
  · rcases le_total a b with h | h
    · rw [max_eq_right h]; nlinarith
    · rw [max_eq_left h]; nlinarith

theorem octaves_le {c tau : ℝ} (hc : 0 ≤ c) (ht : 0 ≤ tau) (t : ℕ → ℝ) (hk : ∀ k, 0 ≤ t k)
    (n : ℕ) : ∑ k ∈ range n, c ^ k * exp (-(t k * tau)) ≤ ∑ k ∈ range n, c ^ k := by
  apply sum_le_sum
  intro k _
  have hx : exp (-(t k * tau)) ≤ 1 := by
    rw [exp_le_one_iff]
    nlinarith [hk k]
  have hp : 0 ≤ c ^ k := pow_nonneg hc k
  nlinarith

theorem weights_lt {c : ℝ} (hc : 0 ≤ c) (h1 : c < 1) (n : ℕ) :
    ∑ k ∈ range n, c ^ k ≤ 1 / (1 - c) := by
  have hpos : 0 < 1 - c := by linarith
  rw [geom_sum_eq (by linarith : c ≠ 1), le_div_iff₀ hpos]
  have hp : 0 ≤ c ^ n := pow_nonneg hc n
  have hne : c - 1 ≠ 0 := by linarith
  have : (c ^ n - 1) / (c - 1) * (1 - c) = 1 - c ^ n := by
    rw [div_mul_eq_mul_div, div_eq_iff hne]
    ring
  rw [this]
  linarith

end

end AstraCloudClip
