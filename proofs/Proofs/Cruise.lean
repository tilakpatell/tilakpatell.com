module

public import Mathlib

/-!
# The intro's cruise while the universe is made, proved

The rules the cockpit flies on by while the map is made under it
(`src/components/cockpit/timeline.js`'s `cruiseCadence` and `cruiseLeft`, used by `scene.js`),
stated over the reals, their constants as variables, and proved:

* `cadence_le`, `cadence_ge`: from a cadence within `most` (`CRUISE_CADENCE`), the next one is
  never past `most` and never more often than it was;
* `cadence_step`: it slows by at most one beat a step;
* `cadence_on_time`: while the frames come on time (the gap no more than half a beat past what was
  asked), it stays as it is;
* `left_nonneg`, `left_le`, `left_anti`: how much longer a cruise goes on lies between nothing and
  `most` (`CRUISE_MOST`) and never grows as time goes on; `left_made`: none once the universe is
  made.
-/

namespace Cruise

public section

/-- `cruiseCadence(gap, beat, cadence)`, with `CRUISE_CADENCE` as `most`. -/
noncomputable def cadence (most gap beat c : ℝ) : ℝ :=
  if (c + 1 / 2) * beat < gap then min most (c + 1) else c

theorem cadence_le {most gap beat c : ℝ} (h : c ≤ most) : cadence most gap beat c ≤ most := by
  unfold cadence
  split_ifs
  · exact min_le_left _ _
  · exact h

theorem cadence_ge {most gap beat c : ℝ} (h : c ≤ most) : c ≤ cadence most gap beat c := by
  unfold cadence
  split_ifs
  · exact le_min h (by linarith)
  · exact le_refl c

theorem cadence_step (most gap beat c : ℝ) : cadence most gap beat c ≤ c + 1 := by
  unfold cadence
  split_ifs
  · exact min_le_right _ _
  · linarith

theorem cadence_on_time {most gap beat c : ℝ} (h : gap ≤ (c + 1 / 2) * beat) :
    cadence most gap beat c = c := by
  unfold cadence
  simp only [not_lt.mpr h, ite_false]

/-- `cruiseLeft({ since, now, made })`, with `CRUISE_MOST` as `most`. -/
noncomputable def left (most since now : ℝ) (made : Bool) : ℝ :=
  if made then 0 else max 0 (most - max 0 (now - since))

theorem left_nonneg (most since now : ℝ) (made : Bool) : 0 ≤ left most since now made := by
  unfold left
  split_ifs
  · exact le_refl 0
  · exact le_max_left _ _

theorem left_le {most : ℝ} (since now : ℝ) (made : Bool) (hm : 0 ≤ most) :
    left most since now made ≤ most := by
  unfold left
  split_ifs
  · exact hm
  · have h0 : 0 ≤ max 0 (now - since) := le_max_left _ _
    exact max_le hm (by linarith)

theorem left_anti {most since now now' : ℝ} (made : Bool) (h : now ≤ now') :
    left most since now' made ≤ left most since now made := by
  unfold left
  split_ifs
  · exact le_refl 0
  · have hw : max 0 (now - since) ≤ max 0 (now' - since) :=
      max_le_max (le_refl 0) (by linarith)
    exact max_le_max (le_refl 0) (by linarith)

theorem left_made (most since now : ℝ) : left most since now true = 0 := by
  simp [left]

end

end Cruise
