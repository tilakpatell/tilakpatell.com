module

public import Mathlib

/-!
# A district seen from afar is no taller than its buildings, proved

`src/astra/city/massing.js`'s `meanRoof` averages a lot's stepped mass over the lot, `w` by `d`:
tier `k` (of `n`) is inset `a k` from every edge and rises from the tier below's top to its own,
so it adds its footprint `(w − 2 a k)(d − 2 a k)` times `t (k + 1) − t k`, with `t 0 = 0` the
ground (the loop's `below`). The sum is divided by `w · d`. Over the reals, for tops that never
fall and insets with `0 ≤ 2 a k ≤ min w d`:

* `meanRoof_nonneg`: the mean is never below the ground;
* `meanRoof_le`: it is never above the top tier, so the far view never shows a district taller
  than its buildings (the sum telescopes);
* `meanRoof_flat`: with no insets, a full-lot box averages to its own height.

That `meanRoof` is `roofAt`'s mean over the lot is taken from the code, not proved here.
-/

namespace CityMass

public section

/-- Tier `k`'s footprint on a lot `w` by `d`. -/
def footprint (w d : ℝ) (a : ℕ → ℝ) (k : ℕ) : ℝ := (w - 2 * a k) * (d - 2 * a k)

/-- `massing.js`'s `meanRoof`: tier `k` has inset `a k` and top `t (k + 1)`; `t 0` is the ground. -/
noncomputable def meanRoof (w d : ℝ) (n : ℕ) (a t : ℕ → ℝ) : ℝ :=
  (∑ k ∈ Finset.range n, footprint w d a k * (t (k + 1) - t k)) / (w * d)

theorem footprint_mem {w d : ℝ} {a : ℕ → ℝ} {k : ℕ} (ha : 0 ≤ a k) (hw : 2 * a k ≤ w)
    (hd : 2 * a k ≤ d) : 0 ≤ footprint w d a k ∧ footprint w d a k ≤ w * d := by
  unfold footprint
  exact ⟨mul_nonneg (by linarith) (by linarith),
    mul_le_mul (by linarith) (by linarith) (by linarith) (by linarith)⟩

theorem meanRoof_nonneg {w d : ℝ} (hw : 0 < w) (hd : 0 < d) {n : ℕ} {a t : ℕ → ℝ}
    (ha : ∀ k < n, 0 ≤ a k ∧ 2 * a k ≤ w ∧ 2 * a k ≤ d) (ht : ∀ k < n, t k ≤ t (k + 1)) :
    0 ≤ meanRoof w d n a t := by
  unfold meanRoof
  refine div_nonneg (Finset.sum_nonneg fun k hk ↦ ?_) (mul_pos hw hd).le
  have hk := Finset.mem_range.1 hk
  obtain ⟨h0, h1, h2⟩ := ha k hk
  exact mul_nonneg (footprint_mem h0 h1 h2).1 (by linarith [ht k hk])

theorem meanRoof_le {w d : ℝ} (hw : 0 < w) (hd : 0 < d) {n : ℕ} {a t : ℕ → ℝ} (h0 : t 0 = 0)
    (ha : ∀ k < n, 0 ≤ a k ∧ 2 * a k ≤ w ∧ 2 * a k ≤ d) (ht : ∀ k < n, t k ≤ t (k + 1)) :
    meanRoof w d n a t ≤ t n := by
  have hwd := mul_pos hw hd
  unfold meanRoof
  rw [div_le_iff₀ hwd]
  calc ∑ k ∈ Finset.range n, footprint w d a k * (t (k + 1) - t k)
      ≤ ∑ k ∈ Finset.range n, w * d * (t (k + 1) - t k) := by
        refine Finset.sum_le_sum fun k hk ↦ ?_
        have hk := Finset.mem_range.1 hk
        obtain ⟨g0, g1, g2⟩ := ha k hk
        exact mul_le_mul_of_nonneg_right (footprint_mem g0 g1 g2).2 (by linarith [ht k hk])
    _ = t n * (w * d) := by
        rw [← Finset.mul_sum, Finset.sum_range_sub, h0]
        ring

theorem meanRoof_flat {w d : ℝ} (hw : 0 < w) (hd : 0 < d) (n : ℕ) {a t : ℕ → ℝ}
    (h0 : t 0 = 0) (ha : ∀ k, a k = 0) : meanRoof w d n a t = t n := by
  have hwd := (mul_pos hw hd).ne'
  unfold meanRoof footprint
  simp only [ha, mul_zero, sub_zero]
  rw [← Finset.mul_sum, Finset.sum_range_sub, h0, sub_zero]
  field_simp

end

end CityMass
