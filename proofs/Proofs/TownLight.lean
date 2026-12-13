module

public import Mathlib

/-!
# A Middle-earth town's sun and sky as light, proved

`src/components/middleearth/towns/sunlight.js` lights a town by its sun and its sky. Its shadow
map's snap is Albuquerque's rule, proved in `SunShadow.lean`. Over the reals:

* `share_conserves`: the environment takes over the sky light's share matched on a face turned
  up (`envShare`): three lights it by albedo · E / π from a sky light and albedo · L · k from an
  environment, so what the sky light keeps plus what the environment gives is what the sky light
  gave alone (`hL` the sky light's luma, `h` its strength, `s` the share it keeps, `dL` the dome's
  luma overhead);
* `share_nonneg`: the environment's strength is never below nought;
* `due_waits`: under a cut (`big`), the sky is not baked again sooner than its wait (`minMs`).
-/

namespace TownLight

public section

/-- `envShare`'s environment strength, under its cap. -/
noncomputable def envOf (s hL h dL : ℝ) : ℝ := (1 - s) * hL * h / (Real.pi * dL)

theorem share_conserves {s hL h dL : ℝ} (hd : 0 < dL) :
    s * h * hL / Real.pi + envOf s hL h dL * dL = h * hL / Real.pi := by
  unfold envOf
  have hp : 0 < Real.pi := Real.pi_pos
  field_simp
  ring

theorem share_nonneg {s hL h dL : ℝ} (hs : s ≤ 1) (hl : 0 ≤ hL) (hh : 0 ≤ h) (hd : 0 < dL) :
    0 ≤ envOf s hL h dL := by
  unfold envOf
  have hp : 0 < Real.pi := Real.pi_pos
  have : 0 ≤ 1 - s := by linarith
  positivity

/-- `skyDue`, once baked: a cut, or a step after the wait. -/
def due (d step big now t₀ minMs : ℝ) : Prop := big ≤ d ∨ (step ≤ d ∧ minMs ≤ now - t₀)

theorem due_waits {d step big now t₀ minMs : ℝ} (hc : d < big) (hw : now - t₀ < minMs) :
    ¬ due d step big now t₀ minMs := by
  unfold due
  rintro (h | ⟨_, h⟩) <;> linarith

end

end TownLight
