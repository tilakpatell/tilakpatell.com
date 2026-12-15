module

public import Mathlib

/-!
# The way into a planet's air, its plasma and its cloud, proved

The curves the entry show is drawn by (`src/components/universe/entryShell.js`'s
`PLANCK_GLSL`, `src/components/universe/entryCloud.js`'s march and its `extinctionFor`), stated
over the reals, their constants as variables, and proved:

* `planck_pos`, `planck_mono`: Planck's law at a wavelength, `1 / (λ⁵ (e^(c / (λ T)) − 1))`,
  is positive and never falls as the heat rises: the plasma is brighter at every colour where it
  is hotter, so the nose outshines the wake;
* `stepLight_nonneg`, `stepLight_le`, `stepLight_le_source`: what one step of the cloud's march
  scatters toward the eye, its source `S` over its own extinction `σ` across the step `d`,
  `(S − S e^(−σ d)) / σ`, is never negative, never more than the source times the step (the
  thin-medium sum it replaces), and never more than the source over its extinction, however
  long the step: a coarse march on a cheaper level gives no more light than the medium can;
* `keep_pos`, `keep_le_one`: the light let through, a product of steps' `e^(−σ d)`, stays in
  (0, 1];
* `extinction_exact`: the extinction `−ln(1 − s) / L` lets through exactly `1 − s` over `L`:
  the murk's and the white-out's shares are what the march draws;
* `octave_le`, `octaves_le`, `octave_anti`: an octave of the light scattered many times
  (Wrenninge's: `a e^(−b τ)` times the phase mixed toward even by `c`) is at most `a` times the
  larger of the two phases, so the three the march sums (`a`, `b`, `c` halving from one) are at
  most 7/4 of it; and each never rises as the cloud toward the sun thickens.

Cornette–Shanks' phase and `e^(−τ)` alone are proved in `AirScatter.lean`.
-/

open Real

namespace EntryShow

public section

/-- Planck's law at wavelength `l` and heat `T`, the second radiation constant `c` (all in one
system of units), up to its first constant. -/
noncomputable def planck (c l T : ℝ) : ℝ := 1 / (l ^ 5 * (exp (c / (l * T)) - 1))

theorem exp_sub_one_pos {x : ℝ} (hx : 0 < x) : 0 < exp x - 1 := by
  have := Real.add_one_lt_exp (ne_of_gt hx)
  linarith

theorem planck_pos {c l T : ℝ} (hc : 0 < c) (hl : 0 < l) (hT : 0 < T) :
    0 < planck c l T := by
  unfold planck
  have hx : 0 < c / (l * T) := div_pos hc (mul_pos hl hT)
  have := exp_sub_one_pos hx
  positivity

theorem planck_mono {c l T₁ T₂ : ℝ} (hc : 0 < c) (hl : 0 < l) (h1 : 0 < T₁) (h : T₁ ≤ T₂) :
    planck c l T₁ ≤ planck c l T₂ := by
  unfold planck
  have h2 : 0 < T₂ := lt_of_lt_of_le h1 h
  have hx2 : 0 < c / (l * T₂) := div_pos hc (mul_pos hl h2)
  have hle : c / (l * T₂) ≤ c / (l * T₁) :=
    div_le_div_of_nonneg_left (le_of_lt hc) (mul_pos hl h1)
      (mul_le_mul_of_nonneg_left h (le_of_lt hl))
  have he : exp (c / (l * T₂)) ≤ exp (c / (l * T₁)) := Real.exp_le_exp.mpr hle
  have hd2 : 0 < l ^ 5 * (exp (c / (l * T₂)) - 1) := by
    have := exp_sub_one_pos hx2
    positivity
  apply one_div_le_one_div_of_le hd2
  have hl5 : 0 ≤ l ^ 5 := by positivity
  exact mul_le_mul_of_nonneg_left (by linarith) hl5

/-- What a step of the march scatters toward the eye: source `S`, extinction `s`, step `d`. -/
noncomputable def stepLight (S s d : ℝ) : ℝ := (S - S * exp (-(s * d))) / s

theorem stepLight_nonneg {S s d : ℝ} (hS : 0 ≤ S) (hs : 0 < s) (hd : 0 ≤ d) :
    0 ≤ stepLight S s d := by
  unfold stepLight
  have he : exp (-(s * d)) ≤ 1 := Real.exp_le_one_iff.mpr (by nlinarith)
  apply div_nonneg _ (le_of_lt hs)
  nlinarith

theorem stepLight_le {S s d : ℝ} (hS : 0 ≤ S) (hs : 0 < s) : stepLight S s d ≤ S * d := by
  unfold stepLight
  rw [div_le_iff₀ hs]
  -- 1 − e^(−x) ≤ x, from e^(−x) ≥ 1 − x
  have he : -(s * d) + 1 ≤ exp (-(s * d)) := Real.add_one_le_exp _
  nlinarith

theorem stepLight_le_source {S s d : ℝ} (hS : 0 ≤ S) (hs : 0 < s) :
    stepLight S s d ≤ S / s := by
  unfold stepLight
  apply div_le_div_of_nonneg_right _ (le_of_lt hs)
  have := Real.exp_pos (-(s * d))
  nlinarith

theorem keep_pos {a b : ℝ} (ha : 0 < a) (hb : 0 < b) : 0 < a * b := mul_pos ha hb

theorem keep_le_one {a b : ℝ} (ha0 : 0 ≤ a) (ha : a ≤ 1) (hb : b ≤ 1) : a * b ≤ 1 := by
  nlinarith

theorem extinction_exact {s L : ℝ} (h1 : s < 1) (hL : 0 < L) :
    exp (-(-log (1 - s) / L) * L) = 1 - s := by
  have hL' : L ≠ 0 := ne_of_gt hL
  have : -(-log (1 - s) / L) * L = log (1 - s) := by
    field_simp
  rw [this, Real.exp_log (by linarith)]

/-- An octave of the light scattered many times: its weight `a`, its path's extinction `b`
times `τ`, its phase `ph` mixed toward the even `iso` by `c`. -/
noncomputable def octave (a b c iso ph tau : ℝ) : ℝ :=
  a * exp (-(b * tau)) * (iso + c * (ph - iso))

theorem octave_le {a b c iso ph tau : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hc0 : 0 ≤ c)
    (hc1 : c ≤ 1) (hi : 0 ≤ iso) (hp : 0 ≤ ph) (ht : 0 ≤ tau) :
    octave a b c iso ph tau ≤ a * max iso ph := by
  unfold octave
  have he1 : exp (-(b * tau)) ≤ 1 := Real.exp_le_one_iff.mpr (by nlinarith)
  have hm0 : 0 ≤ iso + c * (ph - iso) := by nlinarith
  have hmi : iso ≤ max iso ph := le_max_left _ _
  have hmp : ph ≤ max iso ph := le_max_right _ _
  have hm : iso + c * (ph - iso) ≤ max iso ph := by nlinarith
  calc a * exp (-(b * tau)) * (iso + c * (ph - iso)) ≤ a * 1 * max iso ph := by
        apply mul_le_mul (mul_le_mul_of_nonneg_left he1 ha) hm hm0 (by positivity)
    _ = a * max iso ph := by ring

theorem octaves_le {iso ph tau : ℝ} (hi : 0 ≤ iso) (hp : 0 ≤ ph) (ht : 0 ≤ tau) :
    octave 1 1 1 iso ph tau + octave (1 / 2) (1 / 2) (1 / 2) iso ph tau +
      octave (1 / 4) (1 / 4) (1 / 4) iso ph tau ≤ 7 / 4 * max iso ph := by
  have h1 := octave_le (a := 1) (b := 1) (c := 1)
    (by norm_num) (by norm_num) (by norm_num) (by norm_num) hi hp ht
  have h2 := octave_le (a := 1 / 2) (b := 1 / 2) (c := 1 / 2)
    (by norm_num) (by norm_num) (by norm_num) (by norm_num) hi hp ht
  have h3 := octave_le (a := 1 / 4) (b := 1 / 4) (c := 1 / 4)
    (by norm_num) (by norm_num) (by norm_num) (by norm_num) hi hp ht
  linarith

theorem octave_anti {a b c iso ph t₁ t₂ : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hc0 : 0 ≤ c)
    (hc1 : c ≤ 1) (hi : 0 ≤ iso) (hp : 0 ≤ ph) (h : t₁ ≤ t₂) :
    octave a b c iso ph t₂ ≤ octave a b c iso ph t₁ := by
  unfold octave
  have hm0 : 0 ≤ iso + c * (ph - iso) := by nlinarith
  have he : exp (-(b * t₂)) ≤ exp (-(b * t₁)) := Real.exp_le_exp.mpr (by nlinarith)
  exact mul_le_mul_of_nonneg_right (mul_le_mul_of_nonneg_left he ha) hm0

end

end EntryShow
