module

public import Mathlib

/-!
# The one picture's numbers, proved

`src/lib/three/pictureRules.js` holds what every world that joins the picture is lit and exposed
by (`src/lib/three/picture.js`, `pictureNodes.js`). Stated over the reals, its constants as
variables, and proved:

* the sun (`sunThrough`, `keyLevel`): through `m ≥ 1` airs the beam keeps `exp (−τ (m − 1))` of
  what it has overhead, a share (`through_pos`, `through_le_one`), all of it overhead
  (`through_overhead`) and less the more air it crosses (`through_anti`); the key's level lies
  between nothing and the full sun (`key_nonneg`, `key_le_sun`) and more cover never brightens it
  (`key_anti_cover`);
* the sky (`skyLight`): whatever the film, the light its inverse gives for a picture, over the
  exposure, photographs at that exposure as that picture (`sky_photographs`);
* the ground (`groundLight`): it sends back nothing below black, never more than it takes
  (`ground_nonneg`, `ground_le_taken`), and no less for being paler (`ground_mono_albedo`);
* the air (`airThrough`, `airSigma`, the shader's mix): the share kept over a distance is a share
  (`air_pos`, `air_le_one`), all of it at no distance (`air_zero`), less the further
  (`air_anti`), and two stretches keep the product of what each keeps (`air_add`: Beer and
  Lambert); at the visibility it is `exp (−K)` whatever the visibility (`air_at_visibility`); and
  what is seen through it lies between the thing and the horizon's light (`aired_mem`);
* the shadow square (`snapTo`): held on a whole texel, it is never more than half a texel from
  where it was asked for (`snap_near`), and is a whole number of texels (`snap_whole`);
* the sky's measure (`skyMeasure`): a mean of the sky's cells by weights none below nought lies
  between the darkest and the brightest cell (`measure_mem`).
-/

namespace Picture

public section

open Real

/-- `sunThrough`: the direct beam kept through `m` airs, of what it has through one. -/
noncomputable def through (τ m : ℝ) : ℝ := exp (-τ * (m - 1))

theorem through_pos (τ m : ℝ) : 0 < through τ m := exp_pos _

theorem through_le_one {τ m : ℝ} (hτ : 0 ≤ τ) (hm : 1 ≤ m) : through τ m ≤ 1 := by
  unfold through
  apply exp_le_one_iff.mpr
  nlinarith

theorem through_overhead (τ : ℝ) : through τ 1 = 1 := by
  unfold through
  simp

theorem through_anti {τ m₁ m₂ : ℝ} (hτ : 0 ≤ τ) (h : m₁ ≤ m₂) : through τ m₂ ≤ through τ m₁ := by
  unfold through
  apply exp_le_exp.mpr
  nlinarith

/-- `keyLevel`: the full sun `S`, the share `t` the air keeps, the share `c` the cloud holds
back. -/
def key (S t c : ℝ) : ℝ := S * t * (1 - c)

theorem key_nonneg {S t c : ℝ} (hS : 0 ≤ S) (ht : 0 ≤ t) (hc : c ≤ 1) : 0 ≤ key S t c := by
  unfold key
  exact mul_nonneg (mul_nonneg hS ht) (by linarith)

theorem key_le_sun {S t c : ℝ} (hS : 0 ≤ S) (ht : 0 ≤ t) (ht1 : t ≤ 1) (hc : 0 ≤ c) :
    key S t c ≤ S := by
  unfold key
  have h1 : S * t ≤ S := by nlinarith
  have h2 : 0 ≤ S * t := mul_nonneg hS ht
  nlinarith

theorem key_anti_cover {S t c₁ c₂ : ℝ} (hS : 0 ≤ S) (ht : 0 ≤ t) (h : c₁ ≤ c₂) :
    key S t c₂ ≤ key S t c₁ := by
  unfold key
  have h2 : 0 ≤ S * t := mul_nonneg hS ht
  nlinarith

/-- `skyLight`: a film `f` with an inverse `g` on the pictures it can hold; the light for a
picture `c` is `g c / E`, and at the exposure `E` the film gives `c` back. -/
theorem sky_photographs {f g : ℝ → ℝ} {c E : ℝ} (hE : E ≠ 0) (hfg : f (g c) = c) :
    f (g c / E * E) = c := by
  rw [div_mul_cancel₀ _ hE]
  exact hfg

/-- `groundLight`: the albedo `a`, the key `k` on a level face at the sine `s`, the sky `u`. -/
noncomputable def ground (a k s u : ℝ) : ℝ := a * (k * s / π + u)

theorem ground_nonneg {a k s u : ℝ} (ha : 0 ≤ a) (hk : 0 ≤ k) (hs : 0 ≤ s) (hu : 0 ≤ u) :
    0 ≤ ground a k s u := by
  unfold ground
  exact mul_nonneg ha (add_nonneg (div_nonneg (mul_nonneg hk hs) pi_pos.le) hu)

theorem ground_le_taken {a k s u : ℝ} (ha1 : a ≤ 1) (hk : 0 ≤ k) (hs : 0 ≤ s) (hu : 0 ≤ u) :
    ground a k s u ≤ k * s / π + u := by
  unfold ground
  have h : 0 ≤ k * s / π + u := add_nonneg (div_nonneg (mul_nonneg hk hs) pi_pos.le) hu
  nlinarith

theorem ground_mono_albedo {a₁ a₂ k s u : ℝ} (h : a₁ ≤ a₂) (hk : 0 ≤ k) (hs : 0 ≤ s) (hu : 0 ≤ u) :
    ground a₁ k s u ≤ ground a₂ k s u := by
  unfold ground
  have h' : 0 ≤ k * s / π + u := add_nonneg (div_nonneg (mul_nonneg hk hs) pi_pos.le) hu
  nlinarith

/-- `airThrough`: the share kept over `d` metres of air of extinction `σ`. -/
noncomputable def air (σ d : ℝ) : ℝ := exp (-σ * d)

theorem air_pos (σ d : ℝ) : 0 < air σ d := exp_pos _

theorem air_le_one {σ d : ℝ} (hσ : 0 ≤ σ) (hd : 0 ≤ d) : air σ d ≤ 1 := by
  unfold air
  apply exp_le_one_iff.mpr
  nlinarith [mul_nonneg hσ hd]

theorem air_zero (σ : ℝ) : air σ 0 = 1 := by
  unfold air
  simp

theorem air_anti {σ d₁ d₂ : ℝ} (hσ : 0 ≤ σ) (h : d₁ ≤ d₂) : air σ d₂ ≤ air σ d₁ := by
  unfold air
  apply exp_le_exp.mpr
  nlinarith

theorem air_add (σ d₁ d₂ : ℝ) : air σ (d₁ + d₂) = air σ d₁ * air σ d₂ := by
  unfold air
  rw [← exp_add]
  ring_nf

/-- `airSigma`: `K / V`, so that at the visibility `V` the air keeps `exp (−K)`, whatever `V`. -/
theorem air_at_visibility {K V : ℝ} (hV : V ≠ 0) : air (K / V) V = exp (-K) := by
  unfold air
  congr 1
  field_simp

/-- The shader's mix: `c` kept by the share `t`, the horizon's light `h` in the rest. -/
def aired (c h t : ℝ) : ℝ := c * t + h * (1 - t)

theorem aired_mem {c h t : ℝ} (ht : 0 ≤ t) (ht1 : t ≤ 1) :
    min c h ≤ aired c h t ∧ aired c h t ≤ max c h := by
  unfold aired
  constructor
  · rcases le_total c h with hch | hch
    · rw [min_eq_left hch]; nlinarith
    · rw [min_eq_right hch]; nlinarith
  · rcases le_total c h with hch | hch
    · rw [max_eq_right hch]; nlinarith
    · rw [max_eq_left hch]; nlinarith

/-- `snapTo`: `v` held on a whole number of texels `t`. -/
noncomputable def snap (v t : ℝ) : ℝ := round (v / t) * t

theorem snap_whole (v t : ℝ) : ∃ n : ℤ, snap v t = n * t := ⟨round (v / t), rfl⟩

theorem snap_near {v t : ℝ} (ht : 0 < t) : |snap v t - v| ≤ t / 2 := by
  unfold snap
  have hv : v = v / t * t := (div_mul_cancel₀ v ht.ne').symm
  generalize v / t = x at hv ⊢
  subst hv
  have h := abs_sub_round x
  have e : (round x : ℝ) * t - x * t = -((x - round x) * t) := by ring
  rw [e, abs_neg, abs_mul, abs_of_pos ht]
  calc |x - round x| * t ≤ 1 / 2 * t := mul_le_mul_of_nonneg_right h ht.le
    _ = t / 2 := by ring

/-- `skyMeasure`: the mean of the cells' light `c` by the weights `w`. -/
noncomputable def mean {n : ℕ} (w c : Fin n → ℝ) : ℝ := (∑ i, w i * c i) / ∑ i, w i

theorem measure_mem {n : ℕ} {w c : Fin n → ℝ} {lo hi : ℝ} (hw : ∀ i, 0 ≤ w i) (hsum : 0 < ∑ i, w i)
    (hc : ∀ i, lo ≤ c i ∧ c i ≤ hi) : lo ≤ mean w c ∧ mean w c ≤ hi := by
  unfold mean
  constructor
  · rw [le_div_iff₀ hsum, Finset.mul_sum]
    apply Finset.sum_le_sum
    intro i _
    nlinarith [hw i, (hc i).1]
  · rw [div_le_iff₀ hsum, Finset.mul_sum]
    apply Finset.sum_le_sum
    intro i _
    nlinarith [hw i, (hc i).2]

end

end Picture
