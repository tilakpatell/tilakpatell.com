module

public import Mathlib

/-!
# The baked world's reader, proved

`src/astra/bake/baked.js`'s `sampler` reads a baked field at a point as the cubic B-spline
over the 4 × 4 texels round it: along each axis the weights `w₀ = (1−t)³/6`,
`w₁ = (3t³ − 6t² + 4)/6`, `w₂ = (−3t³ + 3t² + 3t + 1)/6` and `w₃ = t³/6`, for the point's place
`t ∈ [0, 1]` between texel centres. Over the reals:

* `weights_sum`: the four weights sum to one, for any `t`: a flat ground reads flat;
* `weights_nonneg`: on `[0, 1]` each weight is at least zero, so a read is a weighted mean of its
  sixteen taps and lies between the lowest and the highest of them: the reader never overshoots
  (no spike past a peak, no hole under a valley floor), as a Catmull-Rom reader would;
* `read_between`: along one axis, the read lies between the least and the greatest of its taps.
-/

namespace BakedSpline

public section

noncomputable def w0 (t : ℝ) : ℝ := (1 - t) ^ 3 / 6
noncomputable def w1 (t : ℝ) : ℝ := (3 * t ^ 3 - 6 * t ^ 2 + 4) / 6
noncomputable def w2 (t : ℝ) : ℝ := (-3 * t ^ 3 + 3 * t ^ 2 + 3 * t + 1) / 6
noncomputable def w3 (t : ℝ) : ℝ := t ^ 3 / 6

theorem weights_sum (t : ℝ) : w0 t + w1 t + w2 t + w3 t = 1 := by
  unfold w0 w1 w2 w3; ring

theorem weights_nonneg {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) :
    0 ≤ w0 t ∧ 0 ≤ w1 t ∧ 0 ≤ w2 t ∧ 0 ≤ w3 t := by
  unfold w0 w1 w2 w3
  have hs : 0 ≤ 1 - t := by linarith
  refine ⟨by positivity, ?_, ?_, by positivity⟩
  · have : 0 ≤ 3 * t ^ 3 - 6 * t ^ 2 + 4 := by
      nlinarith [mul_nonneg h0 h0, mul_nonneg (mul_nonneg h0 h0) h0]
    linarith
  · have : 0 ≤ -3 * t ^ 3 + 3 * t ^ 2 + 3 * t + 1 := by
      nlinarith [mul_nonneg h0 h0, mul_nonneg (mul_nonneg h0 h0) hs]
    linarith

/-- The read along one axis from taps `a b c d`. -/
noncomputable def read (t a b c d : ℝ) : ℝ := w0 t * a + w1 t * b + w2 t * c + w3 t * d

theorem read_between {t a b c d lo hi : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1)
    (ha : lo ≤ a ∧ a ≤ hi) (hb : lo ≤ b ∧ b ≤ hi) (hc : lo ≤ c ∧ c ≤ hi) (hd : lo ≤ d ∧ d ≤ hi) :
    lo ≤ read t a b c d ∧ read t a b c d ≤ hi := by
  obtain ⟨n0, n1, n2, n3⟩ := weights_nonneg h0 h1
  have hs := weights_sum t
  have elo : w0 t * lo + w1 t * lo + w2 t * lo + w3 t * lo = lo := by
    rw [← add_mul, ← add_mul, ← add_mul, hs, one_mul]
  have ehi : w0 t * hi + w1 t * hi + w2 t * hi + w3 t * hi = hi := by
    rw [← add_mul, ← add_mul, ← add_mul, hs, one_mul]
  unfold read
  constructor
  · linarith [mul_le_mul_of_nonneg_left ha.1 n0, mul_le_mul_of_nonneg_left hb.1 n1,
      mul_le_mul_of_nonneg_left hc.1 n2, mul_le_mul_of_nonneg_left hd.1 n3]
  · linarith [mul_le_mul_of_nonneg_left ha.2 n0, mul_le_mul_of_nonneg_left hb.2 n1,
      mul_le_mul_of_nonneg_left hc.2 n2, mul_le_mul_of_nonneg_left hd.2 n3]

end

end BakedSpline
