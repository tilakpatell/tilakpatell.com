module

public import Mathlib

/-!
# The planet flight's day, proved

A generated planet turns under its sun as it is flown (`src/components/expanse/flight/skyLook.js`'s
`noonAt`), the exposure opens as its light falls (`lightRules.js`'s `adaptOf`, eased by `easeTo`),
and the land's shade is the sun's height against a horizon kept as an angle (`horizon.js`'s
`seenFrom`, the shader's line in `flightShade.js`). Stated over the reals and proved:

* `turn_norm`, `turn_zero`, `turn_add`: the spot under the sun, turned about the pole, stays as far
  from it (so a unit way stays one, at its own latitude), no turn leaves it where it was, and two
  turns are one of their sum (so a whole day brings it back);
* `adapt_bounds`, `adapt_noon`, `adapt_anti`: the exposure's opening lies in `[1, most]`, is none at
  noon's own light or brighter, and never falls as the light falls;
* `ease_between`, `ease_still`: the eased exposure lies between where it was and where it goes,
  and stays put when it is there;
* `mid_between`: the horizon shared between the sun's two ways lies between the two;
* `seen_anti`: a higher horizon never lets more of the sun through (for any soft edge that never
  falls, as `smoothstep` is).
-/

open Real

namespace FlightDay

public section

/-- `noonAt`'s turn about the pole by `a`: the east and south parts `(x, z)` of the way. -/
noncomputable def turn (a x z : ℝ) : ℝ × ℝ := (x * cos a + z * sin a, z * cos a - x * sin a)

theorem turn_norm (a x z : ℝ) : (turn a x z).1 ^ 2 + (turn a x z).2 ^ 2 = x ^ 2 + z ^ 2 := by
  unfold turn
  simp only
  nlinarith [sin_sq_add_cos_sq a]

theorem turn_zero (x z : ℝ) : turn 0 x z = (x, z) := by
  unfold turn
  simp

theorem turn_add (a b x z : ℝ) :
    turn b (turn a x z).1 (turn a x z).2 = turn (a + b) x z := by
  unfold turn
  simp only [cos_add, sin_add]
  ext <;> simp only <;> ring

/-- `adaptOf`: the meter's exposure times `(noon / now) ^ γ`, held to `[1, most]`; `r` is
`noon / now`. -/
noncomputable def adapt (most γ r : ℝ) : ℝ := min most (max 1 (r ^ γ))

theorem adapt_bounds {most : ℝ} (γ r : ℝ) (h : 1 ≤ most) :
    1 ≤ adapt most γ r ∧ adapt most γ r ≤ most := by
  unfold adapt
  exact ⟨le_min h (le_max_left _ _), min_le_left _ _⟩

theorem adapt_noon {most γ r : ℝ} (h : 1 ≤ most) (hγ : 0 ≤ γ) (hr0 : 0 ≤ r) (hr : r ≤ 1) :
    adapt most γ r = 1 := by
  unfold adapt
  have : r ^ γ ≤ 1 := rpow_le_one hr0 hr hγ
  rw [max_eq_left this, min_eq_right h]

theorem adapt_anti {most γ r₁ r₂ : ℝ} (hγ : 0 ≤ γ) (h0 : 0 ≤ r₁) (h : r₁ ≤ r₂) :
    adapt most γ r₁ ≤ adapt most γ r₂ := by
  unfold adapt
  exact min_le_min le_rfl (max_le_max le_rfl (rpow_le_rpow h0 h hγ))

/-- `easeTo(from, to, dt, seconds)`, by the share `s = 1 − e^(−dt / seconds)` it moves. -/
def ease (a b s : ℝ) : ℝ := a + (b - a) * s

theorem ease_between {a b s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    min a b ≤ ease a b s ∧ ease a b s ≤ max a b := by
  unfold ease
  rcases le_total a b with h | h
  · rw [min_eq_left h, max_eq_right h]
    constructor <;> nlinarith
  · rw [min_eq_right h, max_eq_left h]
    constructor <;> nlinarith

theorem ease_still (a s : ℝ) : ease a a s = a := by
  unfold ease
  ring

/-- The shader's horizon: the two ways' horizons mixed by the sun's share of the second. -/
def mid (p q w : ℝ) : ℝ := p + (q - p) * w

theorem mid_between {p q w : ℝ} (h0 : 0 ≤ w) (h1 : w ≤ 1) :
    min p q ≤ mid p q w ∧ mid p q w ≤ max p q := by
  unfold mid
  rcases le_total p q with h | h
  · rw [min_eq_left h, max_eq_right h]
    constructor <;> nlinarith
  · rw [min_eq_right h, max_eq_left h]
    constructor <;> nlinarith

/-- `seenFrom`: a soft edge `f` (never falling) of the sun's height `e` over the horizon `t`. -/
theorem seen_anti {f : ℝ → ℝ} (hf : Monotone f) {e t₁ t₂ : ℝ} (h : t₁ ≤ t₂) :
    f (e - t₂) ≤ f (e - t₁) := hf (by linarith)

end

end FlightDay
