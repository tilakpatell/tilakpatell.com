module

public import Mathlib

/-!
# A block's frontage is cut exactly, proved

`src/astra/city/lots.js`'s `frontage` cuts a frontage of length `L > 0` into `n ≥ 1` lots: lot `i`
weighs `wt i = 1 + J · (2u − 1)` for a hashed `u` in [0, 1], so `1 − J ≤ wt i ≤ 1 + J` with
`JITTER = J < 1`, and its width is `L · wt i / Σ wt`. Over the reals:

* `sum_width`: the widths sum to the frontage exactly, so no gap and no overlap;
* `width_pos`: every lot has a width;
* `width_least`: no lot is narrower than `frontage`'s `least`, `L (1 − J) / (n (1 + J))`;
* `width_most`: nor wider than `L (1 + J) / (n (1 − J))`.
-/

namespace CityLots

public section

variable {n : ℕ}

/-- `frontage`'s `width`: lot `i`'s share of the frontage. -/
noncomputable def width (L : ℝ) (wt : Fin n → ℝ) (i : Fin n) : ℝ := L * wt i / ∑ j, wt j

theorem sum_bounds {J : ℝ} {wt : Fin n → ℝ} (hwt : ∀ i, 1 - J ≤ wt i ∧ wt i ≤ 1 + J) :
    n * (1 - J) ≤ ∑ j, wt j ∧ ∑ j, wt j ≤ n * (1 + J) := by
  constructor
  · calc (n : ℝ) * (1 - J) = ∑ _j : Fin n, (1 - J) := by simp; ring
      _ ≤ ∑ j, wt j := Finset.sum_le_sum fun j _ ↦ (hwt j).1
  · calc ∑ j, wt j ≤ ∑ _j : Fin n, (1 + J) := Finset.sum_le_sum fun j _ ↦ (hwt j).2
      _ = n * (1 + J) := by simp; ring

theorem sum_pos (hn : 0 < n) {J : ℝ} (hJ : J < 1) {wt : Fin n → ℝ}
    (hwt : ∀ i, 1 - J ≤ wt i ∧ wt i ≤ 1 + J) : 0 < ∑ j, wt j := by
  have : (0 : ℝ) < n * (1 - J) := mul_pos (by exact_mod_cast hn) (by linarith)
  linarith [(sum_bounds hwt).1]

theorem sum_width (hn : 0 < n) {J : ℝ} (hJ : J < 1) {wt : Fin n → ℝ}
    (hwt : ∀ i, 1 - J ≤ wt i ∧ wt i ≤ 1 + J) (L : ℝ) : ∑ i, width L wt i = L := by
  have hS := (sum_pos hn hJ hwt).ne'
  unfold width
  rw [← Finset.sum_div, ← Finset.mul_sum, mul_div_assoc, div_self hS, mul_one]

theorem width_pos (hn : 0 < n) {J : ℝ} (hJ : J < 1) {wt : Fin n → ℝ}
    (hwt : ∀ i, 1 - J ≤ wt i ∧ wt i ≤ 1 + J) {L : ℝ} (hL : 0 < L) (i : Fin n) :
    0 < width L wt i :=
  div_pos (mul_pos hL (by linarith [(hwt i).1])) (sum_pos hn hJ hwt)

theorem width_least (hn : 0 < n) {J : ℝ} (hJ : J < 1) {wt : Fin n → ℝ}
    (hwt : ∀ i, 1 - J ≤ wt i ∧ wt i ≤ 1 + J) {L : ℝ} (hL : 0 < L) (i : Fin n) :
    L * (1 - J) / (n * (1 + J)) ≤ width L wt i := by
  have hS := sum_pos hn hJ hwt
  unfold width
  exact div_le_div₀ (by nlinarith [(hwt i).1]) (by nlinarith [(hwt i).1]) hS (sum_bounds hwt).2

theorem width_most (hn : 0 < n) {J : ℝ} (hJ : J < 1) {wt : Fin n → ℝ}
    (hwt : ∀ i, 1 - J ≤ wt i ∧ wt i ≤ 1 + J) {L : ℝ} (hL : 0 < L) (i : Fin n) :
    width L wt i ≤ L * (1 + J) / (n * (1 - J)) := by
  have hlo : (0 : ℝ) < n * (1 - J) := mul_pos (by exact_mod_cast hn) (by linarith)
  unfold width
  exact div_le_div₀ (by nlinarith [(hwt i).1, (hwt i).2]) (by nlinarith [(hwt i).2]) hlo
    (sum_bounds hwt).1

end

end CityLots
