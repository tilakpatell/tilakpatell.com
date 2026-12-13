module

public import Mathlib

/-!
# The stage's ladder, proved

`src/lib/three/stageLadder.js` steps a stage's sharpness down when its frames run long and back up
when they don't. A sharpness rung draws at `rungRatio full k = max (min full floor) (full * k)`:
`k` of the stage's ratio `full`, never under the floor, nor under the start where the start is
lower. A climb that was too much makes the next wait `nextWait w L = min (2 * w) L`. Stated over
the reals, its constants as variables, and proved:

* `rung_le_full`, `rung_ge_floor`: a rung never draws sharper than the stage's ratio, nor softer
  than the floor (or the start, if that is lower);
* `rung_mono`: the smaller the share, the softer, never the other way, so the rungs, taken in the
  order of their shares (0.85, 0.7, 0.5), never sharpen down the ladder;
* `rung_one`: a share of one is the stage's own ratio;
* `wait_ge`, `wait_le`: a wait that was within the longest only grows, never past the longest;
* `wait_fixed`: at the longest it stays there.
-/

namespace Ladder

public section

/-- `stageLadder.js`'s `rungRatio(full, k, floor)`. -/
noncomputable def rungRatio (full k floor : ℝ) : ℝ := max (min full floor) (full * k)

/-- `stageLadder.js`'s `nextWait(wait, longest)`. -/
noncomputable def nextWait (w L : ℝ) : ℝ := min (2 * w) L

theorem rung_le_full {full k floor : ℝ} (hf : 0 ≤ full) (hk : k ≤ 1) :
    rungRatio full k floor ≤ full := by
  unfold rungRatio
  refine max_le (min_le_left _ _) ?_
  calc full * k ≤ full * 1 := mul_le_mul_of_nonneg_left hk hf
    _ = full := mul_one full

theorem rung_ge_floor (full k floor : ℝ) : min full floor ≤ rungRatio full k floor :=
  le_max_left _ _

theorem rung_mono {full k₁ k₂ floor : ℝ} (hf : 0 ≤ full) (hk : k₁ ≤ k₂) :
    rungRatio full k₁ floor ≤ rungRatio full k₂ floor :=
  max_le_max (le_refl _) (mul_le_mul_of_nonneg_left hk hf)

theorem rung_one (full floor : ℝ) : rungRatio full 1 floor = full := by
  unfold rungRatio
  rw [mul_one]
  exact max_eq_right (min_le_left _ _)

theorem wait_ge {w L : ℝ} (hw : 0 ≤ w) (hL : w ≤ L) : w ≤ nextWait w L :=
  le_min (by linarith) hL

theorem wait_le (w L : ℝ) : nextWait w L ≤ L := min_le_right _ _

theorem wait_fixed {L : ℝ} (hL : 0 ≤ L) : nextWait L L = L :=
  min_eq_right (by linarith)

end

end Ladder
