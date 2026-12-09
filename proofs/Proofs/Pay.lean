module

public import Mathlib

/-!
# Schmeckles' pay, proved

What the Rick and Morty worlds pay (`src/components/rickmorty/adventure/pay.js`): a place's game
won the first time pays `first`, and won again `repeatPay`, the whole part of `first * share`,
at most `cap` times a visit. What its rules keep, stated over the reals and proved:

* `repeat_le`: a repeat pays no more than its share of a first win, and nothing below nought;
* `visit_le_cap`: however many repeats are won in a visit, they pay no more than `cap` of them;
* `visit_mono`: one more repeat never pays less in all;
* `visit_lt_first`: with `cap * share < 1` (three a visit at a tenth, in `PAY`), a visit's repeats
  together pay less than one first win, so a new place is always worth more than an old one again.
-/

namespace Pay

public section

/-- `repeatPay` in `pay.js`: the whole part of `first * share`. -/
noncomputable def repeatPay (first share : ℝ) : ℕ := ⌊first * share⌋₊

/-- What `k` repeats won in a visit pay in all: `win` pays the first `cap` of them. -/
noncomputable def visitPay (k cap : ℕ) (first share : ℝ) : ℝ :=
  (min k cap : ℕ) * (repeatPay first share : ℝ)

theorem repeat_le {first share : ℝ} (hf : 0 ≤ first) (hs : 0 ≤ share) :
    0 ≤ (repeatPay first share : ℝ) ∧ (repeatPay first share : ℝ) ≤ first * share := by
  unfold repeatPay
  exact ⟨Nat.cast_nonneg _, Nat.floor_le (mul_nonneg hf hs)⟩

theorem visit_le_cap (k cap : ℕ) (first share : ℝ) :
    visitPay k cap first share ≤ cap * (repeatPay first share : ℝ) := by
  unfold visitPay
  exact mul_le_mul_of_nonneg_right (by exact_mod_cast min_le_right k cap) (Nat.cast_nonneg _)

theorem visit_mono (k cap : ℕ) (first share : ℝ) :
    visitPay k cap first share ≤ visitPay (k + 1) cap first share := by
  unfold visitPay
  refine mul_le_mul_of_nonneg_right ?_ (Nat.cast_nonneg _)
  exact_mod_cast min_le_min_right cap (Nat.le_succ k)

theorem visit_lt_first {k cap : ℕ} {first share : ℝ} (hf : 0 < first) (hs : 0 ≤ share)
    (hcap : (cap : ℝ) * share < 1) : visitPay k cap first share < first := by
  have h1 := visit_le_cap k cap first share
  have h2 := (repeat_le hf.le hs).2
  have hc : (0 : ℝ) ≤ cap := Nat.cast_nonneg cap
  calc visitPay k cap first share ≤ cap * (repeatPay first share : ℝ) := h1
    _ ≤ cap * (first * share) := mul_le_mul_of_nonneg_left h2 hc
    _ = first * (cap * share) := by ring
    _ < first * 1 := mul_lt_mul_of_pos_left hcap hf
    _ = first := mul_one first

end

end Pay
