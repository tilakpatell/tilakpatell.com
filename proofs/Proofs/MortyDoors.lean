module

public import Mathlib

/-!
# Mortytown's two doors, their numbers proved

The two games behind Mortytown's lit doors (`src/components/rickmorty/citadel/restock.js` and
`cards.js`). Morty Mart's restock: 16 crates in 28 seconds, a wrong shelf 3 seconds, every 5 right
in a row 2 seconds back. The back table: 10 chips to start, 30 to clear it, 12 hands, stakes of 1
to 3, a right call paying its stake (double on a colour pair). Stated and proved:

* `careful_in_time`: a careful hand, a crate every 1.2 seconds, shelves all 16 with time over;
* `clock_bounded`: however it goes, runs give back at most 6 seconds, so a shift's clock never
  reads more than 34;
* `table_reachable`: staking three every hand can clear the table in time;
* `timid_short`: staking one a hand, with no colour pair, never can: 22 chips at most.
-/

namespace MortyDoors

public section

theorem careful_in_time : (16 : ℝ) * 1.2 < 28 := by norm_num

/-- Bonuses come every `run` right ones; `crates / run` of them at most, each `gain`. -/
theorem clock_bounded (k : ℕ) (hk : k ≤ 16 / 5) : (28 : ℝ) + k * 2 ≤ 34 := by
  have : k ≤ 3 := by omega
  have h : (k : ℝ) ≤ 3 := by exact_mod_cast this
  linarith

/-- The most `n` hands can win, staking `s` a hand with no pair. -/
def chipsAfter (start n s : ℕ) : ℕ := start + n * s

theorem table_reachable : 30 ≤ chipsAfter 10 12 3 := by decide

theorem timid_short : chipsAfter 10 12 1 < 30 := by decide

end

end MortyDoors
