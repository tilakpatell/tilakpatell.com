module

/-!
# Tactical plot fleet budget and scoring bounds

`src/runtime/imperial/capital/rtsWaves.js` and `rtsTables.js`: every enemy wave
holds at most `maxCapitals` (12) capital ships and `maxFighters` (64) fighters
(`FLEET_BUDGET`), so the total contact count never exceeds 76. Both the battle
and sortie share one `SCORE` table (`fighter = 25`, `metre = 1`, `wave = 500`,
`capital = 1000`), and every positive kill or wave bonus strictly increases the
cumulative score.
-/

namespace RtsBudget

public section

/-- `FLEET_BUDGET` in `src/runtime/imperial/capital/rtsWaves.js`. -/
def maxCapitals : Nat := 12
def maxFighters : Nat := 64
def maxContacts : Nat := maxCapitals + maxFighters

/-- A wave's enemy ship counts. -/
structure Wave where
  moncal   : Nat
  nebulon  : Nat
  corvette : Nat
  xwing    : Nat

def Wave.capitals (w : Wave) : Nat := w.moncal + w.nebulon + w.corvette
def Wave.total (w : Wave) : Nat := w.capitals + w.xwing

/-- Every row of `WAVES` in `rtsWaves.js`. -/
def waves : List Wave :=
  [ ⟨0, 0, 2, 4⟩
  , ⟨0, 1, 2, 8⟩
  , ⟨1, 1, 3, 8⟩
  , ⟨1, 1, 4, 12⟩
  , ⟨1, 2, 4, 16⟩
  , ⟨2, 2, 5, 20⟩
  , ⟨2, 3, 6, 28⟩
  , ⟨3, 3, 6, 36⟩ ]

/-- Every wave row fits within `FLEET_BUDGET`. -/
theorem waves_within_budget :
    ∀ w ∈ waves, w.capitals ≤ maxCapitals ∧ w.xwing ≤ maxFighters ∧ w.total ≤ maxContacts := by
  decide

/-- Any wave within the capital and fighter caps fits within `maxContacts`. -/
theorem total_le_maxContacts (w : Wave)
    (hc : w.capitals ≤ maxCapitals) (hf : w.xwing ≤ maxFighters) :
    w.total ≤ maxContacts :=
  Nat.add_le_add hc hf

/-- Shared `SCORE` table in `rtsTables.js`. -/
def scoreFighter : Nat := 25
def scoreMetre   : Nat := 1
def scoreWave    : Nat := 500
def scoreCapital : Nat := 1000

theorem score_monotone_fighter (s : Nat) : s < s + scoreFighter := by
  simp [scoreFighter]

theorem score_monotone_wave (s : Nat) : s < s + scoreWave := by
  simp [scoreWave]

theorem score_monotone_capital (s : Nat) : s < s + scoreCapital := by
  simp [scoreCapital]

theorem score_nonneg_metres (s m : Nat) : s ≤ s + m * scoreMetre :=
  Nat.le_add_right s (m * scoreMetre)

end

end RtsBudget
