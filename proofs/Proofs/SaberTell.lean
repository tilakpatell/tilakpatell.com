module

public import Mathlib

/-!
# No opponent's strike comes sooner than its tell's floor

`src/lib/combat/sevenFormsTell.js`: a strike's own wind-up is `nat` seconds (from its start to
its live edge, never negative); where that is under the floor `F` (by level, more for an
unblockable or a strike from behind), the clip is held at its first frame for `max 0 (F - nat)`,
and a delay `d` (never negative) only adds to the hold. The tell, `nat` plus the hold, is never
under the floor (`tell_ge_floor`), a longer delay never shortens it (`tell_mono`), and with no
delay a move long enough of itself is not held at all (`no_hold`).
-/

namespace SaberTell

public section

/-- `holdFor`. -/
def hold (F nat d : ℝ) : ℝ := max 0 (F - nat) + d

/-- `tellOf(...).in`. -/
def tell (F nat d : ℝ) : ℝ := nat + hold F nat d

theorem tell_ge_floor {F nat d : ℝ} (hd : 0 ≤ d) : F ≤ tell F nat d := by
  unfold tell hold
  have := le_max_right 0 (F - nat)
  linarith

theorem tell_mono {F nat d d' : ℝ} (h : d ≤ d') : tell F nat d ≤ tell F nat d' := by
  unfold tell hold
  linarith

theorem no_hold {F nat : ℝ} (h : F ≤ nat) : hold F nat 0 = 0 := by
  unfold hold
  rw [max_eq_left (by linarith), add_zero]

end

end SaberTell
