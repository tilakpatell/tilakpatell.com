module

public import Mathlib

/-!
# The places a tablet keeps, proved

`src/components/rickmorty/world/boot.js`'s `toFree(seen, keep, { current, pinned })`: of `b`
places built besides the street, `f` may be freed (not the one Morty is in, nor the dial's), and
it frees `min f (b - keep)` of them, the least recently seen first (`b - keep` is truncated, as
`Math.max(0, …)` is). Over the naturals:

* `freed_le_free`: it never frees more than may be freed, so the current place and the dial's
  stay;
* `none_under`: with no more built than it keeps, it frees nothing;
* `kept_le`: when enough may be freed (`b - keep ≤ f`), no more than `keep` are left;
* `kept_held`: whatever it frees, the places it may not free are all still there.
-/

namespace Keep

public section

/-- How many `toFree` frees. -/
def freed (b f keep : ℕ) : ℕ := min f (b - keep)

theorem freed_le_free (b f keep : ℕ) : freed b f keep ≤ f := min_le_left _ _

theorem none_under {b f keep : ℕ} (h : b ≤ keep) : freed b f keep = 0 := by
  unfold freed
  rw [Nat.sub_eq_zero_of_le h]
  exact Nat.min_zero f

theorem kept_le {b f keep : ℕ} (h : b - keep ≤ f) : b - freed b f keep ≤ keep := by
  unfold freed
  rw [min_eq_right h]
  omega

theorem kept_held {b f keep : ℕ} (hf : f ≤ b) : b - f ≤ b - freed b f keep := by
  have := freed_le_free b f keep
  omega

end

end Keep
