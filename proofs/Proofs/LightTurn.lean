module

public import Mathlib

/-! # A light's direction turned toward its star on the sphere -/

namespace LightTurn
public section

/-- `turnToward`'s turned direction, `c • v + s • p` with `v` and `p` unit and square to each
    other (`vv = pp = 1`, `vp = 0`) and `c² + s² = 1`, is a unit still. -/
theorem turned_unit {c s vv vp pp : ℝ} (hvv : vv = 1) (hpp : pp = 1) (hvp : vp = 0)
    (h : c ^ 2 + s ^ 2 = 1) : c ^ 2 * vv + 2 * (c * s) * vp + s ^ 2 * pp = 1 := by
  rw [hvv, hpp, hvp]
  linarith

/-- It has turned from `v` by the step: its cosine with `v` is the step's. -/
theorem turned_by {c s vv vp : ℝ} (hvv : vv = 1) (hvp : vp = 0) : c * vv + s * vp = c := by
  rw [hvv, hvp]
  ring

/-- With the star at the angle `g` from `v` (`to = cos g • v + sin g • p`), the turned
    direction's cosine with it is that of `g - k`: the angle left is less by the step. -/
theorem angle_left (g k : ℝ) :
    Real.cos k * Real.cos g + Real.sin k * Real.sin g = Real.cos (g - k) := by
  rw [Real.cos_sub]
  ring

/-- The angle left after a turn, `max 0 (g - k)`, never grows and is never under nought. -/
theorem left_bounds {g k : ℝ} (hg : 0 ≤ g) (hk : 0 ≤ k) :
    0 ≤ max 0 (g - k) ∧ max 0 (g - k) ≤ g :=
  ⟨le_max_left _ _, max_le hg (by linarith)⟩

/-- It falls whenever there is a way left to go and the step is more than nought:
    no direction holds the light where it is, the old easing's mirror image least of all. -/
theorem left_falls {g k : ℝ} (hg : 0 < g) (hk : 0 < k) : max 0 (g - k) < g :=
  max_lt hg (by linarith)

/-- The light is on its star exactly when the step covers what was left. -/
theorem arrives_iff {g k : ℝ} : max 0 (g - k) = 0 ↔ g ≤ k := by
  rw [max_eq_left_iff]
  constructor <;> intro h <;> linarith

/-- After `n` turns the angle left is `max 0 (g - n k)`. -/
theorem after {g k : ℝ} (hg : 0 ≤ g) (hk : 0 ≤ k) (n : ℕ) :
    (fun x => max 0 (x - k))^[n] g = max 0 (g - n * k) := by
  induction n with
  | zero => simp [hg]
  | succ n ih =>
    rw [Function.iterate_succ_apply', ih]
    push_cast
    rcases le_total (g - n * k) 0 with h | h
    · rw [max_eq_left h, max_eq_left (by linarith), max_eq_left (by nlinarith)]
    · rw [max_eq_right h]
      congr 1
      ring

/-- So it is there in `n` turns once `n k` covers the angle it began at: at most `⌈g / k⌉`. -/
theorem there {g k : ℝ} {n : ℕ} (h : g ≤ n * k) : max 0 (g - n * k) = 0 :=
  max_eq_left (by linarith)

end
end LightTurn
