module

public import Mathlib

/-! # The light's reference: the star's disc, a dielectric's reflectance, Schlick's
Fresnel, a planet's fill and the bench's measure of how far off a ratio is -/

namespace LightReference
public section

/-- `physics.js`'s `discOf`: a disc of radiance `E / (π s²)` puts `E` on a face square
    to it, its solid angle's cosine-weighted measure being `π s²` (s = sin of its radius). -/
theorem disc {E s : ℝ} (hs : s ≠ 0) : E / (Real.pi * s ^ 2) * (Real.pi * s ^ 2) = E := by
  have : Real.pi * s ^ 2 ≠ 0 := mul_ne_zero Real.pi_ne_zero (pow_ne_zero 2 hs)
  field_simp

/-- `physics.js`'s `f0OfIor`: a dielectric of index at least one reflects a share in
    [0, 1) at normal incidence. -/
theorem f0_of_ior {n : ℝ} (hn : 1 ≤ n) :
    0 ≤ ((n - 1) / (n + 1)) ^ 2 ∧ ((n - 1) / (n + 1)) ^ 2 < 1 := by
  refine ⟨sq_nonneg _, ?_⟩
  have hp : 0 < n + 1 := by linarith
  have h0 : 0 ≤ (n - 1) / (n + 1) := div_nonneg (by linarith) hp.le
  have h1 : (n - 1) / (n + 1) < 1 := (div_lt_one hp).mpr (by linarith)
  nlinarith

/-- `bsdf.js`'s `schlick`: between `f0` and one, for a cosine in [0, 1]. -/
theorem schlick {f0 c : ℝ} (h1 : f0 ≤ 1) (hc0 : 0 ≤ c) (hc1 : c ≤ 1) :
    f0 ≤ f0 + (1 - f0) * (1 - c) ^ 5 ∧ f0 + (1 - f0) * (1 - c) ^ 5 ≤ 1 := by
  have a : 0 ≤ (1 - c) ^ 5 := pow_nonneg (by linarith) 5
  have b : (1 - c) ^ 5 ≤ 1 := pow_le_one₀ (by linarith) (by linarith)
  constructor <;> nlinarith

/-- `physics.js`'s `planetIrradiance`: a lit planet farther than its radius gives a face
    no more than its albedo's share of the sun. -/
theorem planet {sun albedo phase r d : ℝ} (hs : 0 ≤ sun) (ha : 0 ≤ albedo)
    (hp1 : phase ≤ 1) (hr : 0 ≤ r) (hd : r < d) :
    sun * albedo * phase * (r / d) ^ 2 ≤ sun * albedo := by
  have hd0 : 0 < d := lt_of_le_of_lt hr hd
  have q : (r / d) ^ 2 ≤ 1 := pow_le_one₀ (div_nonneg hr hd0.le) ((div_le_one hd0).mpr hd.le)
  have q0 : 0 ≤ (r / d) ^ 2 := sq_nonneg _
  have sa : 0 ≤ sun * albedo := mul_nonneg hs ha
  calc sun * albedo * phase * (r / d) ^ 2 ≤ sun * albedo * 1 * 1 := by
        apply mul_le_mul (mul_le_mul_of_nonneg_left hp1 sa) q q0 (by nlinarith)
    _ = sun * albedo := by ring

/-- `physics.js`'s `discAlpha`: the α a point light is drawn with for the disc's glint,
    `√(α² + t²)` (t half the sine of the disc's radius), is never under the surface's own. -/
theorem disc_alpha {a t : ℝ} (ha : 0 ≤ a) : a ≤ Real.sqrt (a ^ 2 + t ^ 2) := by
  calc a = Real.sqrt (a ^ 2) := (Real.sqrt_sq ha).symm
    _ ≤ Real.sqrt (a ^ 2 + t ^ 2) := Real.sqrt_le_sqrt (by nlinarith [sq_nonneg t])

/-- `physics.js`'s `glintPeak`: `F0 · E / (4π (α² + t²))` never passes F0 times the disc's
    own radiance, `E / (π (2t)²)` (`discOf` with sin θ = 2t), however polished the face. -/
theorem glint_cap {f E a t : ℝ} (hf : 0 ≤ f) (hE : 0 ≤ E) (ht : 0 < t) :
    f * E / (4 * Real.pi * (a ^ 2 + t ^ 2)) ≤ f * (E / (Real.pi * (2 * t) ^ 2)) := by
  have hpi := Real.pi_pos
  have h1 : 0 < 4 * Real.pi * t ^ 2 := by positivity
  have h2 : 4 * Real.pi * t ^ 2 ≤ 4 * Real.pi * (a ^ 2 + t ^ 2) := by nlinarith [sq_nonneg a]
  have e : f * (E / (Real.pi * (2 * t) ^ 2)) = f * E / (4 * Real.pi * t ^ 2) := by
    field_simp
    ring
  rw [e]
  exact div_le_div_of_nonneg_left (mul_nonneg hf hE) h1 h2

/-- `physics.js`'s `glintPeak` on a mirror (α = 0): F0 times the disc's own radiance. -/
theorem glint_mirror {f E t : ℝ} (ht : t ≠ 0) :
    f * E / (4 * Real.pi * (0 ^ 2 + t ^ 2)) = f * (E / (Real.pi * (2 * t) ^ 2)) := by
  have hpi := Real.pi_ne_zero
  field_simp
  ring

/-- `physics.js`'s `penumbraWidth`: the soft edge grows with the gap, from nothing. -/
theorem penumbra {g₁ g₂ t : ℝ} (ht : 0 ≤ t) (hg : g₁ ≤ g₂) : 2 * g₁ * t ≤ 2 * g₂ * t := by
  nlinarith

/-- `tolerance.js`'s `offBy`: twice and half are as far from right. -/
theorem off_by {x : ℝ} : |Real.logb 2 x⁻¹| = |Real.logb 2 x| := by
  rw [Real.logb_inv, abs_neg]

end
end LightReference
