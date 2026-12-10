module

public import Mathlib

/-!
# The ink line hidden past a pixel, proved

`src/lib/three/ink.js`'s `inkReach(width, fov, heightPx, minPx)`: a line `w` wide at a distance
`d` through a lens whose half-angle has tangent `t` covers `w H / (2 d t)` pixels of a picture `H`
pixels high, and `inkReach` is `w H / (2 t m)`. C-137's scene (`world/scene.js`'s `hideFarInk`)
leaves out a hull farther than that. Over the reals, every quantity positive:

* `px_le_of_reach`: past the reach, the line is at most `m` pixels wide, so what is left out is
  under the pixel asked for;
* `px_at_reach`: at the reach it is exactly `m`;
* `px_anti`: it only narrows with distance, so nothing nearer than a hidden line would be thinner.
-/

namespace Ink

public section

/-- The line's width on the picture, in pixels. -/
noncomputable def px (w H t d : ℝ) : ℝ := w * H / (2 * d * t)

/-- `inkReach`. -/
noncomputable def reach (w H t m : ℝ) : ℝ := w * H / (2 * t * m)

theorem px_at_reach {w H t m : ℝ} (hw : 0 < w) (hH : 0 < H) (ht : 0 < t) (hm : 0 < m) :
    px w H t (reach w H t m) = m := by
  unfold px reach
  field_simp

theorem px_anti {w H t d e : ℝ} (hw : 0 < w) (hH : 0 < H) (ht : 0 < t) (hd : 0 < d)
    (hde : d ≤ e) : px w H t e ≤ px w H t d := by
  unfold px
  apply div_le_div_of_nonneg_left (by positivity) (by positivity)
  nlinarith

theorem px_le_of_reach {w H t m d : ℝ} (hw : 0 < w) (hH : 0 < H) (ht : 0 < t) (hm : 0 < m)
    (hd : reach w H t m ≤ d) : px w H t d ≤ m := by
  have hr : 0 < reach w H t m := by unfold reach; positivity
  calc px w H t d ≤ px w H t (reach w H t m) := px_anti hw hH ht hr hd
    _ = m := px_at_reach hw hH ht hm

end

end Ink
