module

public import Mathlib

/-!
# The traders' errands, their clock proved

A trader's parcel in the Citadel (`src/components/rickmorty/citadel/traders.js`) is on a clock of
`base + d / pace` seconds, rounded up, for a way of `d` metres to the lift and on from it: 15
seconds and 4.5 m/s. Rick runs at 6.2 m/s, and the clock stops in the lift. Stated and proved:

* `clock_covers_run`: the clock always allows the way at a run, with the whole `base` over;
* `clock_mono`: a longer way never gets a shorter clock.
-/

namespace Traders

public section

/-- `timeFor` in `traders.js`, before it's rounded up. -/
noncomputable def clock (d : ℝ) : ℝ := 15 + d / 4.5

theorem clock_covers_run {d : ℝ} (hd : 0 ≤ d) : d / 6.2 + 15 ≤ clock d := by
  unfold clock
  have : d / 6.2 ≤ d / 4.5 := div_le_div_of_nonneg_left hd (by norm_num) (by norm_num)
  linarith

theorem clock_mono {d e : ℝ} (h : d ≤ e) : clock d ≤ clock e := by
  unfold clock
  have : d / 4.5 ≤ e / 4.5 := div_le_div_of_nonneg_right h (by norm_num)
  linarith

end

end Traders
