module

public import Mathlib

/-!
# Hogwarts' walls near you, kept a few metres, proved

`src/components/hogwarts/play/solids.js`'s `near` picks, of the castle's circles, the ones the
walk could meet: a circle at `(ax, az)` of radius `r` is taken when it is within `reach` of the
walker `(x, z)` on both axes, its radius allowed for. `keptNear` does not look every frame: it
looks from `(x0, z0)` with `reach + keep`, and keeps that list while the walker is within `keep`
metres of where it looked (`KEEP`, 4 m). Over the reals:

* `kept_holds`: a circle a fresh look from where the walker stands would take is in the kept
  list, wherever within `keep` metres the walker has gone: the walk misses no wall;
* `fresh_of_kept`: so the circles of the kept list within `reach` of the walker are exactly the
  fresh look's, which is what the test beside the file checks along a walk.
-/

namespace WallsNear

public section

/-- A circle is taken when it is within `reach` of the point on both axes, its radius allowed
for (`near`). -/
def within (reach ax az r x z : ℝ) : Prop := |ax - x| < reach + r ∧ |az - z| < reach + r

theorem kept_holds {reach keep ax az r x z x0 z0 : ℝ}
    (hmove : Real.sqrt ((x - x0) ^ 2 + (z - z0) ^ 2) ≤ keep)
    (h : within reach ax az r x z) : within (reach + keep) ax az r x0 z0 := by
  have hx : |x - x0| ≤ keep := by
    refine le_trans (Real.abs_le_sqrt ?_) hmove
    nlinarith [sq_nonneg (z - z0)]
  have hz : |z - z0| ≤ keep := by
    refine le_trans (Real.abs_le_sqrt ?_) hmove
    nlinarith [sq_nonneg (x - x0)]
  obtain ⟨h1, h2⟩ := h
  have tx : |ax - x0| ≤ |ax - x| + |x - x0| := abs_sub_le ax x x0
  have tz : |az - z0| ≤ |az - z| + |z - z0| := abs_sub_le az z z0
  exact ⟨by linarith, by linarith⟩

theorem fresh_of_kept {reach keep ax az r x z x0 z0 : ℝ}
    (hmove : Real.sqrt ((x - x0) ^ 2 + (z - z0) ^ 2) ≤ keep) :
    (within (reach + keep) ax az r x0 z0 ∧ within reach ax az r x z) ↔ within reach ax az r x z :=
  ⟨fun h => h.2, fun h => ⟨kept_holds hmove h, h⟩⟩

end

end WallsNear
