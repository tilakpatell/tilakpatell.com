module

public import Mathlib

/-!
# Bare rock's light, proved

How a rock on the map takes light (`src/lib/three/airless.js`, written into `rock.js`'s
shader): the Lunar-Lambert surface law and the opposition surge. Stated over the reals, the
constants as variables, the surge over `t = tan (α / 2)`, which only rises as the phase
angle opens from nought toward a half turn:

* `flat_disc`: with the sun behind the eye (`L = 1`, `μ₀ = μ`) the light sent back, the law
  times Lambert's `μ`, is the same at every `μ`: no limb darkening;
* `lambert_at_nought`: with `L = 0` the law is Lambert's own (a factor of 1);
* `law_pos`: the law is above nought for a lit face;
* `surge_zero`, `surge_mem`, `surge_anti`: the surge is `1 + B0` at opposition, lies between
  1 and `1 + B0`, and only falls as the phase opens;
* `normed_one`, `normed_anti`: over its value at a chosen phase it is 1 there, and still only
  falls.
-/

namespace Airless

public section

/-- The Lunar-Lambert law over Lambert's: `2 L / (μ₀ + μ) + (1 − L)`. -/
noncomputable def law (L mu0 mu : ℝ) : ℝ := 2 * L / (mu0 + mu) + (1 - L)

theorem flat_disc {mu : ℝ} (h : 0 < mu) : law 1 mu mu * mu = 1 := by
  unfold law
  field_simp
  ring

theorem lambert_at_nought (mu0 mu : ℝ) : law 0 mu0 mu = 1 := by
  simp [law]

theorem law_pos {L mu0 mu : ℝ} (hL0 : 0 < L) (hL1 : L ≤ 1) (h0 : 0 < mu0) (h : 0 ≤ mu) :
    0 < law L mu0 mu := by
  unfold law
  have : 0 < 2 * L / (mu0 + mu) := by positivity
  linarith

/-- The surge over `t = tan (α / 2)`: `1 + B0 / (1 + t / h)`. -/
noncomputable def surge (b0 h t : ℝ) : ℝ := 1 + b0 / (1 + t / h)

theorem surge_zero (b0 h : ℝ) : surge b0 h 0 = 1 + b0 := by
  simp [surge]

theorem surge_anti {b0 h s t : ℝ} (hb : 0 ≤ b0) (hh : 0 < h) (hs : 0 ≤ s) (hst : s ≤ t) :
    surge b0 h t ≤ surge b0 h s := by
  unfold surge
  have h1 : 0 < 1 + s / h := by positivity
  have h2 : 1 + s / h ≤ 1 + t / h := by
    have := div_le_div_of_nonneg_right hst hh.le
    linarith
  have := div_le_div_of_nonneg_left hb h1 h2
  linarith

theorem surge_mem {b0 h t : ℝ} (hb : 0 ≤ b0) (hh : 0 < h) (ht : 0 ≤ t) :
    surge b0 h t ∈ Set.Icc 1 (1 + b0) := by
  constructor
  · unfold surge
    have : 0 ≤ b0 / (1 + t / h) := by positivity
    linarith
  · have := surge_anti hb hh le_rfl ht
    rwa [surge_zero] at this

/-- The surge over its value at a chosen phase `n`. -/
noncomputable def normed (b0 h n t : ℝ) : ℝ := surge b0 h t / surge b0 h n

theorem normed_one {b0 h n : ℝ} (hb : 0 ≤ b0) (hh : 0 < h) (hn : 0 ≤ n) :
    normed b0 h n n = 1 := by
  have := (surge_mem hb hh hn).1
  unfold normed
  exact div_self (by linarith)

theorem normed_anti {b0 h n s t : ℝ} (hb : 0 ≤ b0) (hh : 0 < h) (hn : 0 ≤ n) (hs : 0 ≤ s)
    (hst : s ≤ t) : normed b0 h n t ≤ normed b0 h n s := by
  have hpos : 0 < surge b0 h n := by linarith [(surge_mem hb hh hn).1]
  unfold normed
  exact div_le_div_of_nonneg_right (surge_anti hb hh hs hst) hpos.le

end

end Airless
