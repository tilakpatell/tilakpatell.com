module

public import Mathlib

/-!
# The bake's erosion step, proved

`src/astra/bake/erode.js`'s `step` lifts and wears each texel against its receiver's new height,
from the sea up, by the implicit stream-power update (Braun and Willett 2013, n = 1):
`h' = (h + U·dt + F·b) / (1 + F)`, where `b` is the receiver's height (the sea's level at the
sea) and `F = K·dt·√A / d ≥ 0`. Then a slope steeper than the angle of repose falls to it:
`min h' (b + T·d)`. Over the reals, with the constants as variables:

* `update_between`: the new height lies between the lifted height `h + U·dt` and the receiver's,
  whatever the step's length: the update never overshoots, so no step makes a spike or a hole;
* `update_ge_base`: a texel lifted above its receiver stays above it, so it still drains there
  and the step makes no pit;
* `update_fixed_iff`: a texel keeps its height exactly when `F·(h − b) = U·dt`, that is when its
  slope `(h − b)/d` is `U / (K·√A)`: the stream-power law's steady state, which `erode.test.js`
  measures;
* `talus_le`, `talus_ge_base`: after the fall a slope is never steeper than the angle of repose,
  and a texel above its receiver is still at or above it.
-/

namespace StreamPower

public section

/-- `(h + U·dt + F·b) / (1 + F)`, the implicit step; `lift` is `h + U·dt`. -/
noncomputable def update (lift b F : ℝ) : ℝ := (lift + F * b) / (1 + F)

theorem update_between {lift b F : ℝ} (hF : 0 ≤ F) :
    min lift b ≤ update lift b F ∧ update lift b F ≤ max lift b := by
  unfold update
  have hpos : 0 < 1 + F := by linarith
  constructor
  · rw [le_div_iff₀ hpos]
    have h1 := min_le_left lift b
    have h2 := min_le_right lift b
    nlinarith
  · rw [div_le_iff₀ hpos]
    have h1 := le_max_left lift b
    have h2 := le_max_right lift b
    nlinarith

theorem update_ge_base {lift b F : ℝ} (hF : 0 ≤ F) (hl : b ≤ lift) : b ≤ update lift b F := by
  have h := (update_between (lift := lift) (b := b) hF).1
  rwa [min_eq_right hl] at h

theorem update_fixed_iff {h U dt b F : ℝ} (hF : 0 ≤ F) :
    update (h + U * dt) b F = h ↔ F * (h - b) = U * dt := by
  unfold update
  have hpos : (1 + F) ≠ 0 := by linarith
  rw [div_eq_iff hpos]
  constructor <;> intro e <;> linarith

/-- The fall to the angle of repose `T` over the distance `d` to the receiver. -/
noncomputable def talus (h b T d : ℝ) : ℝ := min h (b + T * d)

theorem talus_le (h b T d : ℝ) : talus h b T d - b ≤ T * d := by
  unfold talus
  have := min_le_right h (b + T * d)
  linarith

theorem talus_ge_base {h b T d : ℝ} (hT : 0 ≤ T) (hd : 0 ≤ d) (hb : b ≤ h) : b ≤ talus h b T d := by
  unfold talus
  exact le_min hb (by nlinarith)

end

end StreamPower
