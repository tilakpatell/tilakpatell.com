module

public import Mathlib

/-!
# The sun's shadow map snapped to its texels, proved

`src/components/albuquerque/world/sunlight.js` follows the view with one shadow map, a square of
half-width `span` drawn into `size` texels each way. Its centre, in the sun's own frame, is snapped
to a whole texel, `snapTo(v, texel) = round(v / texel) · texel`, with `texelOf(span, size) =
2 · span / size`, so the map's grid stays on the same lines in the world as the camera moves and
the shadows' edges stand still. Over the reals:

* `texel_pos`: a map of some size over some span has a texel of some width;
* `snap_close`: snapping moves the centre half a texel at most, so the map still covers what it
  was fitted round, less half a texel at its edge;
* `snap_grid`: the snapped centre is a whole number of texels from the origin, whatever the
  centre was: every frame's grid lies on the same lines;
* `snap_shift`: moved a whole texel, the snapped centre moves exactly one texel, never more.
-/

namespace SunShadow

public section

/-- `sunlight.js`'s `texelOf(span, size)`. -/
noncomputable def texelOf (span size : ℝ) : ℝ := 2 * span / size

/-- `sunlight.js`'s `snapTo(v, texel)`. -/
noncomputable def snapTo (v t : ℝ) : ℝ := (round (v / t) : ℝ) * t

theorem texel_pos {span size : ℝ} (hs : 0 < span) (hn : 0 < size) : 0 < texelOf span size := by
  unfold texelOf
  positivity

theorem snap_close {v t : ℝ} (ht : 0 < t) : |snapTo v t - v| ≤ t / 2 := by
  unfold snapTo
  have h := abs_sub_round (v / t)
  have e : (round (v / t) : ℝ) * t - v = -(t * (v / t - round (v / t))) := by
    field_simp
    ring
  rw [e, abs_neg, abs_mul, abs_of_pos ht]
  calc t * |v / t - round (v / t)| ≤ t * (1 / 2) := by gcongr
    _ = t / 2 := by ring

theorem snap_grid (v t : ℝ) : ∃ k : ℤ, snapTo v t = k * t :=
  ⟨round (v / t), rfl⟩

theorem snap_shift {v t : ℝ} (ht : 0 < t) : snapTo (v + t) t = snapTo v t + t := by
  unfold snapTo
  have : (v + t) / t = v / t + 1 := by
    field_simp
  rw [this, round_add_one]
  push_cast
  ring

end

end SunShadow
