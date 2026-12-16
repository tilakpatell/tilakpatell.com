module

public import Mathlib

/-!
# The sun's two shadow squares, proved

`src/components/expanse/flight/sunShadowRules.js` places the sun's shadow as two squares and gives
their edge one softness on every level. Stated over the reals and proved:

* `edge_eq`: where a square's texel `t` is finer than twice the penumbra `p`, the filter's disc
  `discOf` (`√(p² − t²/4) / t` texels) and the hardware's half-texel ramp together make an edge of
  exactly `p` metres (`edgeOf`), whatever the texel: the same edge on every level;
* `sphere_even`: the middle `sliceSphere` takes on the lens's axis, `(n + f) / 2 · (1 + k²)`, is as
  far from the slice's near corners as from its far ones, so the sphere through the far corners
  holds them all;
* `snap_near`: a square set on a whole texel (`flightSun.js`) is never more than half a texel from
  where it was asked for;
* `reach_bounds`: `reachOf` never ends the far square nearer than `far` nor past `top`.
-/

namespace SunShadow

public section

/-- `sunShadowRules.js`'s `discOf(p, t)` for a texel finer than twice the penumbra, in texels. -/
noncomputable def disc (p t : ℝ) : ℝ := Real.sqrt (p ^ 2 - t ^ 2 / 4) / t

theorem edge_eq {p t : ℝ} (ht : 0 < t) (hp : t / 2 < p) :
    (t / 2) ^ 2 + (disc p t * t) ^ 2 = p ^ 2 := by
  unfold disc
  have h : 0 ≤ p ^ 2 - t ^ 2 / 4 := by nlinarith
  rw [div_mul_cancel₀ _ ht.ne', Real.sq_sqrt h]
  ring

/-- `sliceSphere`'s middle on the lens's axis, a corner at depth `z` standing `z * k` off it. -/
noncomputable def mid (n f k : ℝ) : ℝ := (n + f) / 2 * (1 + k ^ 2)

theorem sphere_even (n f k : ℝ) :
    (f - mid n f k) ^ 2 + f ^ 2 * k ^ 2 = (mid n f k - n) ^ 2 + n ^ 2 * k ^ 2 := by
  unfold mid
  ring

/-- `flightSun.js`'s place of a square across the light: the whole texel nearest `x`. -/
noncomputable def snap (x t : ℝ) : ℝ := (round (x / t) : ℝ) * t

theorem snap_near {x t : ℝ} (ht : 0 < t) : |snap x t - x| ≤ t / 2 := by
  unfold snap
  have h := abs_sub_round (x / t)
  have e : (round (x / t) : ℝ) * t - x = -((x / t - round (x / t)) * t) := by
    field_simp
    ring
  rw [e, abs_neg, abs_mul, abs_of_pos ht]
  calc |x / t - round (x / t)| * t ≤ 1 / 2 * t := mul_le_mul_of_nonneg_right h ht.le
    _ = t / 2 := by ring

/-- `sunShadowRules.js`'s `reachOf(up)`: `min top (max far (a * up + b))`. -/
noncomputable def reach (top far a b up : ℝ) : ℝ := min top (max far (a * up + b))

theorem reach_bounds {top far : ℝ} (a b up : ℝ) (h : far ≤ top) :
    far ≤ reach top far a b up ∧ reach top far a b up ≤ top := by
  unfold reach
  exact ⟨le_min h (le_max_left _ _), min_le_left _ _⟩

end

end SunShadow
