module

public import Mathlib

/-!
# The perks' bounds, proved

What a perk bought at Rick's bench does to a game (`src/components/rickmorty/adventure/perks.js`):
a game's own number is scaled by the perk's factor, held first to [1, `c`] (`withClock`,
`withWindow`, `withLaser`), or given the hearts owned, held to [0, `h`] and floored (`withHits`).
What those rules keep, stated over the reals and proved:

* `held_mem`: whatever factor is handed in, the one used lies in [`lo`, `hi`];
* `scaled_bounds`: a clock, a timing window or a laser is never shorter with a perk, and never
  more than `c` times as long;
* `hits_bounds`: the hits a game allows are never fewer with the hearts, and at most `h` more.
-/

namespace Perks

public section

/-- `held` in `perks.js`, for a finite `v`: `v` held between `lo` and `hi`. -/
def held (v lo hi : ℝ) : ℝ := min hi (max lo v)

theorem held_mem {v lo hi : ℝ} (h : lo ≤ hi) : lo ≤ held v lo hi ∧ held v lo hi ≤ hi := by
  unfold held
  exact ⟨le_min h (le_max_left _ _), min_le_left _ _⟩

/-- `withClock`, `withWindow` and `withLaser`: `s` times the factor held to [1, `c`]. -/
def scaled (s v c : ℝ) : ℝ := s * held v 1 c

theorem scaled_bounds {s v c : ℝ} (hs : 0 ≤ s) (hc : 1 ≤ c) :
    s ≤ scaled s v c ∧ scaled s v c ≤ s * c := by
  unfold scaled
  obtain ⟨h1, h2⟩ := held_mem (v := v) hc
  refine ⟨?_, mul_le_mul_of_nonneg_left h2 hs⟩
  calc s = s * 1 := (mul_one s).symm
    _ ≤ s * held v 1 c := mul_le_mul_of_nonneg_left h1 hs

/-- `withHits`: `n` and the whole part of the hearts held to [0, `h`]. -/
noncomputable def hits (n v h : ℝ) : ℝ := n + ⌊held v 0 h⌋

theorem hits_bounds {n v h : ℝ} (hh : 0 ≤ h) : n ≤ hits n v h ∧ hits n v h ≤ n + h := by
  unfold hits
  obtain ⟨h1, h2⟩ := held_mem (v := v) hh
  refine ⟨?_, ?_⟩
  · have : (0 : ℝ) ≤ ⌊held v 0 h⌋ := by exact_mod_cast Int.floor_nonneg.mpr h1
    linarith
  · have := Int.floor_le (held v 0 h)
    linarith

end

end Perks
