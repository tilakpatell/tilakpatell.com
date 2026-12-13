module

public import Mathlib

/-!
# The living cast's bounds

The caps and the catch-up of `src/lib/npc/`, stated over the naturals and the reals.

`ledger.js` keeps a universe's people, the save's universes and a record's events by the
same loop: while there are more than the cap, one goes (`evictee`, `capEvents`, `flush`).
`evict` is that loop on the count; it ends at `min n cap`, so never over the cap and never
taking one more than it must (`evict_eq`, `evict_le_cap`, `evict_keeps`).

`offline.js`'s `stepsFor` is `min most ⌊elapsed / step⌋` for a positive gap and step, and
nothing otherwise: it is never more than `most` (six) however long the gap (`steps_le`), is
nothing for a clock gone backwards (`steps_backwards`), and a longer gap never runs fewer
steps (`steps_mono`).
-/

namespace Cast

public section

/-- The eviction loop on a count: while over `cap`, one goes. -/
def evict (cap : ℕ) : ℕ → ℕ
  | 0 => 0
  | n + 1 => if cap < n + 1 then evict cap n else n + 1

theorem evict_eq (cap n : ℕ) : evict cap n = min n cap := by
  induction n with
  | zero => simp [evict]
  | succ n ih =>
    unfold evict
    split_ifs with h
    · rw [ih]; omega
    · omega

theorem evict_le_cap (cap n : ℕ) : evict cap n ≤ cap := by
  rw [evict_eq]; exact min_le_right _ _

/-- Nobody goes while there is room. -/
theorem evict_keeps {cap n : ℕ} (h : n ≤ cap) : evict cap n = n := by
  rw [evict_eq]; exact min_eq_left h

/-- `stepsFor`: the steps a catch-up runs for a gap `e` with steps of length `s`. -/
noncomputable def steps (most : ℕ) (e s : ℝ) : ℕ :=
  if 0 < e ∧ 0 < s then min most ⌊e / s⌋₊ else 0

theorem steps_le (most : ℕ) (e s : ℝ) : steps most e s ≤ most := by
  unfold steps
  split_ifs
  · exact min_le_left _ _
  · exact Nat.zero_le _

theorem steps_backwards {most : ℕ} {e : ℝ} (s : ℝ) (h : e ≤ 0) : steps most e s = 0 := by
  unfold steps
  split_ifs with h'
  · linarith [h'.1]
  · rfl

theorem steps_mono {most : ℕ} {e e' s : ℝ} (hs : 0 < s) (h : e ≤ e') :
    steps most e s ≤ steps most e' s := by
  unfold steps
  split_ifs with h1 h2
  · exact min_le_min_left _ (Nat.floor_le_floor (div_le_div_of_nonneg_right h hs.le))
  · exact absurd ⟨lt_of_lt_of_le h1.1 h, hs⟩ h2
  · exact Nat.zero_le _
  · exact Nat.zero_le _

end

end Cast
