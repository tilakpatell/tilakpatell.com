module

public import Mathlib

/-!
# The saber fight's meters stay in their bounds

`src/lib/combat/sevenForms.js` and `sevenFormsForce.js`: health, stamina, posture (the guard)
and the Force are each a meter between nought and its greatest `M`. A spend or a wear is
`max 0 (x - n)` (`wear`), a regeneration or a gain is `min M (x + n)` (`fill`), and a broken
guard comes back as `max x R` with `R` the refill (`restore`). From a meter in its bounds, each
step leaves it in them (`wear_mem`, `fill_mem`, `restore_mem`), and a guard restored is never
below the refill (`restore_ge`).
-/

namespace SaberMeters

public section

/-- A spend, a wear or a hit: never below nought. -/
def wear (x n : ℝ) : ℝ := max 0 (x - n)

/-- A regeneration or a gain: never past the greatest. -/
def fill (M x n : ℝ) : ℝ := min M (x + n)

/-- A broken guard back at the refill, or where it already was if higher. -/
def restore (x R : ℝ) : ℝ := max x R

theorem wear_mem {M x n : ℝ} (hx0 : 0 ≤ x) (hxM : x ≤ M) (hn : 0 ≤ n) :
    0 ≤ wear x n ∧ wear x n ≤ M := by
  unfold wear
  refine ⟨le_max_left _ _, max_le (hx0.trans hxM) ?_⟩
  linarith

theorem fill_mem {M x n : ℝ} (hx0 : 0 ≤ x) (hxM : x ≤ M) (hn : 0 ≤ n) :
    0 ≤ fill M x n ∧ fill M x n ≤ M := by
  unfold fill
  exact ⟨le_min (hx0.trans hxM) (by linarith), min_le_left _ _⟩

theorem restore_mem {M x R : ℝ} (hx0 : 0 ≤ x) (hxM : x ≤ M) (hR : R ≤ M) :
    0 ≤ restore x R ∧ restore x R ≤ M := by
  unfold restore
  exact ⟨hx0.trans (le_max_left _ _), max_le hxM hR⟩

theorem restore_ge (x R : ℝ) : R ≤ restore x R := le_max_right _ _

/-- The site's numbers: the guard (posture) of 100 comes back at 50, inside its bounds. -/
theorem refill_in_bounds : (0 : ℝ) ≤ 50 ∧ (50 : ℝ) ≤ 100 := by norm_num

end

end SaberMeters
