module

public import Mathlib

/-!
# The Citadel's day, its events proved

The Citadel's clock (`src/components/rickmorty/citadel/ambient.js`): eight in the morning as a
visit starts, an hour every thirty seconds, so a day in twelve minutes. Two events move the crowd
that's there: the lunch rush from 12 to 13.5 and the shift change from 18 to 18.75. Stated and
proved:

* `hour_at`: the hour `h` comes `(h - 8) * 30` seconds into a visit (lunch at 120,
  the shift at 300);
* `events_apart`: the two never overlap, and both fall inside the day;
* `hurry_lt_walk`: hurried to an event, the quickest of the crowd (1.45 m/s, times 1.3 or 1.25)
  stays slower than Rick's walk (3.4 m/s), so he can always walk past a rush.
-/

namespace DayEvents

public section

/-- `citadelHour` in `ambient.js`, on a visit's first day: eight, then an hour each
30 seconds. -/
noncomputable def hourOf (t : ℝ) : ℝ := 8 + t / 30

theorem hour_at (h : ℝ) : hourOf ((h - 8) * 30) = h := by
  unfold hourOf
  ring

theorem lunch_at : hourOf 120 = 12 := by
  unfold hourOf
  norm_num

theorem shift_at : hourOf 300 = 18 := by
  unfold hourOf
  norm_num

/-- `DAY_EVENTS`: lunch from 12 to 13.5, the shift change from 18 to 18.75. -/
theorem events_apart : (0 : ℝ) ≤ 12 ∧ (12 : ℝ) < 13.5 ∧ (13.5 : ℝ) ≤ 18 ∧ (18 : ℝ) < 18.75 ∧
    (18.75 : ℝ) ≤ 24 := by
  norm_num

/-- The quickest pace (`PACE`'s top) hurried by either event's `hurry`, against `HOBBIT.walk`. -/
theorem hurry_lt_walk : (1.45 : ℝ) * 1.3 < 3.4 ∧ (1.45 : ℝ) * 1.25 < 3.4 := by
  norm_num

end

end DayEvents
