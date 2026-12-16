module

public import Mathlib

/-!
# Astra's fog on the ground: the layer's share of a step, and its light, proved

The fog of Astra's `clouds` switch (`src/astra/fog.js`: `fogMean` and `fogDiffuse`, and their
twins in `fogGLSL`), stated over the reals and proved:

* `whole_step`: the profile's integral `whole` (z below the base, `1 − e^(−z)` above) never
  falls, and over a step rises by no more than the profile at the step's lower end times the
  step;
* `mean_bounds`: so a step's share of the layer, `fogMean a b`, lies between 0 and the profile at
  the step's denser end, and so within `[0, 1]`: a layer thinner than a step is never more than
  whole and never negative;
* `sum_solves`, `net_solves`: the two-stream's closed forms for the flux net down `N` and the sum
  up and down `S` solve its equations, `N' = Q e^(−t/μ)` and
  `S' = −2γN + (γ₄ − γ₃) Q e^(−t/μ)`, for a layer that absorbs nothing;
* `ground_holds`: the flux up at the top that `fogDiffuse` solves for meets the ground's
  boundary: up = albedo × (diffuse down + the sun's beam) at the bottom;
* `white_returns_all`: over a white ground (albedo 1) all of the sky's flux and the sun's beam
  comes back up: the fog absorbs nothing;
* `clear_returns_ground`: with no fog it is the ground's own reflection;
* `den_pos`: the solution's denominator is positive for a ground no whiter than white.
-/

open Real

namespace AstraFog

public section

/-- The integral of the layer's profile from its base: `z` below it, `1 − e^(−z)` above. -/
noncomputable def whole (z : ℝ) : ℝ := if z < 0 then z else 1 - exp (-z)

/-- The profile: whole below the base, `e^(−z)` above. -/
noncomputable def profile (z : ℝ) : ℝ := if z < 0 then 1 else exp (-z)

/-- A step's share of the layer: the profile's mean between two heights. -/
noncomputable def fogMean (a b : ℝ) : ℝ := (whole b - whole a) / (b - a)

theorem profile_le_one (z : ℝ) : profile z ≤ 1 := by
  unfold profile
  split_ifs with h
  · exact le_refl 1
  · rw [exp_le_one_iff]; linarith

theorem profile_nonneg (z : ℝ) : 0 ≤ profile z := by
  unfold profile
  split_ifs
  · norm_num
  · exact (exp_pos _).le

/-- `1 − e^(−x) ≤ x`, from `x' + 1 ≤ e^x'`. -/
lemma one_sub_exp_le (x : ℝ) : 1 - exp (-x) ≤ x := by
  have := add_one_le_exp (-x)
  linarith

theorem whole_step {a b : ℝ} (hab : a ≤ b) :
    0 ≤ whole b - whole a ∧ whole b - whole a ≤ profile a * (b - a) := by
  unfold whole profile
  by_cases ha : a < 0
  · by_cases hb : b < 0
    · simp only [ha, hb, ↓reduceIte]
      constructor <;> linarith
    · simp only [ha, hb, ↓reduceIte]
      have h1 := one_sub_exp_le b
      have h2 : exp (-b) ≤ 1 := by rw [exp_le_one_iff]; linarith
      constructor <;> linarith
  · have hb : ¬ b < 0 := by linarith
    simp only [ha, hb, ↓reduceIte]
    have hab' : exp (-b) ≤ exp (-a) := exp_le_exp.mpr (by linarith)
    refine ⟨by linarith, ?_⟩
    -- e^(−a) − e^(−b) = e^(−a) (1 − e^(−(b − a))) ≤ e^(−a) (b − a)
    have hsplit : exp (-b) = exp (-a) * exp (-(b - a)) := by
      rw [← exp_add]; ring_nf
    have hk := one_sub_exp_le (b - a)
    have hpos := exp_pos (-a)
    nlinarith [hsplit, hk, hpos]

theorem mean_bounds {a b : ℝ} (hab : a ≠ b) :
    0 ≤ fogMean a b ∧ fogMean a b ≤ profile (min a b) ∧ fogMean a b ≤ 1 := by
  have key : 0 ≤ fogMean a b ∧ fogMean a b ≤ profile (min a b) := by
    unfold fogMean
    rcases lt_or_gt_of_ne hab with h | h
    · have hp : 0 < b - a := by linarith
      obtain ⟨h0, h1⟩ := whole_step h.le
      rw [min_eq_left h.le]
      exact ⟨div_nonneg h0 hp.le, (div_le_iff₀ hp).mpr h1⟩
    · have hp : 0 < a - b := by linarith
      obtain ⟨h0, h1⟩ := whole_step h.le
      rw [min_eq_right h.le]
      have hswap : (whole b - whole a) / (b - a) = (whole a - whole b) / (a - b) := by
        rw [← neg_sub (whole a), ← neg_sub a, neg_div_neg_eq]
      rw [hswap]
      exact ⟨div_nonneg h0 hp.le, (div_le_iff₀ hp).mpr h1⟩
  exact ⟨key.1, key.2, key.2.trans (profile_le_one _)⟩

/-! The two-stream. Fluxes are per unit of the sun's normal flux `Q` (or of the sky's `D`);
`γ = ¾ (1 − g')`, `γ₃ + γ₄ = 1`; `E = e^(−t/μ)` at the point, `ET` at the ground. -/

/-- The flux net down at depth `t`: what the beam has given the diffuse field by then. -/
noncomputable def net (N0 Q μ t : ℝ) : ℝ := N0 + Q * μ * (1 - exp (-t / μ))

/-- The sum of the fluxes up and down at depth `t`. -/
noncomputable def sum (S0 N0 Q μ γ g3 g4 t : ℝ) : ℝ :=
  S0 - 2 * γ * (N0 * t + Q * μ * (t - μ * (1 - exp (-t / μ)))) +
    (g4 - g3) * Q * μ * (1 - exp (-t / μ))

theorem net_solves {N0 Q μ : ℝ} (hμ : μ ≠ 0) (t : ℝ) :
    HasDerivAt (net N0 Q μ) (Q * exp (-t / μ)) t := by
  unfold net
  have he : HasDerivAt (fun s => exp (-s / μ)) (exp (-t / μ) * (-1 / μ)) t := by
    have hl : HasDerivAt (fun s : ℝ => -s / μ) (-1 / μ) t := by
      simpa using ((hasDerivAt_id t).neg.div_const μ)
    exact hl.exp
  have := ((he.const_sub 1).const_mul (Q * μ)).const_add N0
  convert this using 1
  field_simp

theorem sum_solves {S0 N0 Q μ γ g3 g4 : ℝ} (hμ : μ ≠ 0) (t : ℝ) :
    HasDerivAt (sum S0 N0 Q μ γ g3 g4)
      (-2 * γ * net N0 Q μ t + (g4 - g3) * Q * exp (-t / μ)) t := by
  unfold sum net
  have he : HasDerivAt (fun s => exp (-s / μ)) (exp (-t / μ) * (-1 / μ)) t := by
    have hl : HasDerivAt (fun s : ℝ => -s / μ) (-1 / μ) t := by
      simpa using ((hasDerivAt_id t).neg.div_const μ)
    exact hl.exp
  have hin := ((hasDerivAt_id t).const_mul N0).add
    (((hasDerivAt_id t).sub ((he.const_sub 1).const_mul μ)).const_mul (Q * μ))
  have hout := (he.const_sub 1).const_mul ((g4 - g3) * Q * μ)
  have := ((hin.const_mul (2 * γ)).const_sub S0).add hout
  convert this using 1
  · funext s; simp only [Pi.add_apply, Pi.sub_apply, id]
  · field_simp

/-- The flux up at the top that `fogDiffuse` solves for (`Uq · Q + Ud · D` there). -/
noncomputable def up0 (A D Q μ γ g3 g4 T ET : ℝ) : ℝ :=
  let K := Q * μ * (1 - ET)
  let M := -2 * γ * Q * μ * (T - μ * (1 - ET)) + (g4 - g3) * K
  (A * (D * (2 - 2 * γ * T) + M + K + 2 * μ * Q * ET) + 2 * γ * T * D - M + K) /
    (2 + 2 * γ * T * (1 - A))

theorem den_pos {A γ T : ℝ} (hA : A ≤ 1) (hγ : 0 ≤ γ) (hT : 0 ≤ T) :
    0 < 2 + 2 * γ * T * (1 - A) := by
  have : 0 ≤ γ * T * (1 - A) := mul_nonneg (mul_nonneg hγ hT) (by linarith)
  linarith

theorem ground_holds {A D Q μ γ g3 g4 T ET : ℝ} (hden : 2 + 2 * γ * T * (1 - A) ≠ 0) :
    let U := up0 A D Q μ γ g3 g4 T ET
    let N := D - U + Q * μ * (1 - ET)
    let S := D + U - 2 * γ * ((D - U) * T + Q * μ * (T - μ * (1 - ET))) +
      (g4 - g3) * Q * μ * (1 - ET)
    (S - N) / 2 = A * ((S + N) / 2 + μ * Q * ET) := by
  intro U N S
  have hU : U * (2 + 2 * γ * T * (1 - A)) =
      A * (D * (2 - 2 * γ * T) + (-2 * γ * Q * μ * (T - μ * (1 - ET)) +
        (g4 - g3) * (Q * μ * (1 - ET))) + Q * μ * (1 - ET) + 2 * μ * Q * ET) +
      2 * γ * T * D - (-2 * γ * Q * μ * (T - μ * (1 - ET)) + (g4 - g3) * (Q * μ * (1 - ET))) +
      Q * μ * (1 - ET) := by
    simp only [U, up0]
    rw [div_mul_cancel₀ _ hden]
  simp only [S, N]
  linear_combination (1 / 2 : ℝ) * hU

theorem white_returns_all {D Q μ γ g3 g4 T ET : ℝ} :
    up0 1 D Q μ γ g3 g4 T ET = D + μ * Q := by
  unfold up0
  simp only [sub_self, mul_zero, add_zero]
  field_simp
  ring

theorem clear_returns_ground {A D Q μ γ g3 g4 : ℝ} :
    up0 A D Q μ γ g3 g4 0 1 = A * (D + μ * Q) := by
  unfold up0
  simp only [sub_self, mul_zero, zero_mul, add_zero, sub_zero, mul_one]
  field_simp

end

end AstraFog
