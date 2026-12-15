module

public import Mathlib

/-! # The Imperial II's second shadow map, lamps and baked contact light -/

namespace HullLight
public section

/-- The darker cascade wins once. It cannot lift the shade or darken it twice. -/
theorem visibility {hull deck : ℝ} (hh : 0 ≤ hull) (hd : 0 ≤ deck)
    (hu : hull ≤ 1) (hv : deck ≤ 1) :
    0 ≤ min hull deck ∧ min hull deck ≤ 1 ∧
      min hull deck ≤ hull ∧ min hull deck ≤ deck ∧ hull * deck ≤ min hull deck :=
  ⟨le_min hh hd, (min_le_left _ _).trans hu, min_le_left _ _, min_le_right _ _,
    le_min (mul_le_of_le_one_right hh hv) (mul_le_of_le_one_left hd hu)⟩

/-- Outside the deck map its visibility is one, so the main cascade stands alone. -/
theorem outside {hull : ℝ} (h : hull ≤ 1) : min hull 1 = hull :=
  min_eq_left h

/-- Changing world units preserves the inverse-square term and the cutoff ratio. -/
theorem lamp (power distance reach : ℝ) {metre : ℝ} (hm : 0 < metre) :
    power * metre * metre / (distance * metre) ^ 2 = power / distance ^ 2 ∧
      distance * metre / (reach * metre) = distance / reach := by
  refine ⟨?_, mul_div_mul_right _ _ hm.ne'⟩
  rw [mul_assoc, ← sq, mul_pow, mul_div_mul_right _ _ (pow_ne_zero 2 hm.ne')]

/-- A gallery row is kept exactly when its source index exists. The same index
    addresses its transform, tint and occlusion, even in the last partial group. -/
theorem sample {count stride i : ℕ} (hs : 0 < stride) :
    i < ⌈(count : ℝ) / stride⌉₊ ↔ i * stride < count := by
  have h : (0 : ℝ) < stride := Nat.cast_pos.mpr hs
  rw [Nat.lt_ceil, lt_div_iff₀ h, ← Nat.cast_mul, Nat.cast_lt]

/-- Each corner's share of open sky lies in the unit interval. -/
theorem contact_sum (xs : List ℝ) (h : ∀ x ∈ xs, 0 ≤ x ∧ x ≤ 1) :
    0 ≤ xs.sum ∧ xs.sum ≤ (xs.length : ℝ) := by
  induction xs with
  | nil => simp
  | cons x xs ih =>
    obtain ⟨hx, hu⟩ := h x (List.mem_cons_self ..)
    obtain ⟨hs, ht⟩ := ih (fun v hv => h v (List.mem_cons_of_mem _ hv))
    rw [List.sum_cons, List.length_cons, Nat.cast_succ, add_comm (xs.length : ℝ)]
    exact ⟨add_nonneg hx hs, add_le_add hu ht⟩

/-- In the bake, one sample per corner or a whole part's samples per instance.
    Averaging and rounding to the nearest byte cannot overflow its range. -/
theorem contact_byte (xs : List ℝ) (h : ∀ x ∈ xs, 0 ≤ x ∧ x ≤ 1)
    (hn : 0 < xs.length) (limit : ℕ) :
    ⌊(limit : ℝ) * xs.sum / xs.length + 1 / 2⌋₊ ≤ limit := by
  obtain ⟨hs, ht⟩ := contact_sum xs h
  have n : (0 : ℝ) < xs.length := Nat.cast_pos.mpr hn
  have l : (0 : ℝ) ≤ limit := Nat.cast_nonneg _
  have hi := (div_le_iff₀ n).mpr (mul_le_mul_of_nonneg_left ht l)
  have lo := div_nonneg (mul_nonneg l hs) n.le
  rw [← Nat.lt_succ_iff, Nat.floor_lt (add_nonneg lo (half_pos zero_lt_one).le),
    Nat.cast_succ]
  exact add_lt_add_of_le_of_lt hi one_half_lt_one

end
end HullLight
