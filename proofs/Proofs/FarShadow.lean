module

public import Mathlib

/-!
# Hogwarts' far shadow map covers its box, proved

`src/components/hogwarts/world/farShadow.js` draws a second shadow map past the sun's cascades,
over a fixed box round the castle and the grounds (`FAR_BOX`). `fitFar(box, dir)` fits it in the
light's own frame: along each of its axes `u` (the light's right, its up, and the light itself) it
takes the largest of the box's eight corners' projections about the box's centre as the map's
half-width there. Over the reals, with `e k ≥ 0` the box's half-widths along the world's axes and
`d` any point's offset from the centre:

* `box_within`: every point of the box projects within `∑ e k · |u k|` of the centre along `u`,
  whatever `u` is: nothing in the box falls outside the map;
* `corner_attains`: the corner whose signs follow `u`'s projects to exactly that much, so the
  largest corner's projection, which is what `fitFar` takes, is that bound: the fit is the tightest
  that covers the box, and no texel is spent outside it;
* `texel_pos`: a map of a positive side over a positive half-width has a positive texel.
-/

namespace FarShadow

public section

theorem box_within (d e u : Fin 3 → ℝ) (hd : ∀ k, |d k| ≤ e k) :
    |∑ k, d k * u k| ≤ ∑ k, e k * |u k| := by
  calc |∑ k, d k * u k| ≤ ∑ k, |d k * u k| := Finset.abs_sum_le_sum_abs _ _
    _ = ∑ k, |d k| * |u k| := by simp [abs_mul]
    _ ≤ ∑ k, e k * |u k| := by
      apply Finset.sum_le_sum
      intro k _
      exact mul_le_mul_of_nonneg_right (hd k) (abs_nonneg _)

/-- The corner of the box on `u`'s side along every axis. -/
noncomputable def corner (e u : Fin 3 → ℝ) (k : Fin 3) : ℝ := if 0 ≤ u k then e k else -e k

theorem corner_in_box (e u : Fin 3 → ℝ) (he : ∀ k, 0 ≤ e k) (k : Fin 3) : |corner e u k| ≤ e k := by
  unfold corner
  split_ifs <;> simp [abs_of_nonneg (he k)]

theorem corner_attains (e u : Fin 3 → ℝ) :
    ∑ k, corner e u k * u k = ∑ k, e k * |u k| := by
  apply Finset.sum_congr rfl
  intro k _
  unfold corner
  split_ifs with h
  · rw [abs_of_nonneg h]
  · rw [abs_of_neg (lt_of_not_ge h)]
    ring

theorem texel_pos {half size : ℝ} (hh : 0 < half) (hn : 0 < size) : 0 < 2 * half / size := by
  positivity

end

end FarShadow
