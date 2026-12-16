module

public import Mathlib
public import Proofs.Sky

/-!
# A bed of layered rock steps up by its height and no more, proved

`src/astra/strata.js`'s `bedStep` (and the shader's `trBedStep`) is one bed's step at `d` metres
past its contour: a cliff, the share `c` of the bed's height `H`, over a width `2w`, on an apron of
the bed's own waste, the rest of the height, over a length `l` below the cliff:
`H · (c · smoothstep(−w, w, d) + (1 − c) · smoothstep(−w − l, −w, d))`.
The ground is the plain less the canyons' depth, plus every bed's step. Over the reals, with the
constants as variables:

* `step_mem`: a step lies between nothing and the bed's height, for a share `c` in [0, 1];
* `step_mono`: it never falls as the ground passes the contour, so a bed is never undercut;
* `two_le`, `stack_le`: steps stacked stand no higher than their heights together: the bound a ray's
  march is given (`strataBound`) and the depth a canyon reaches (`strataDepth`).
-/

namespace StrataStep

public section

/-- `bedStep(d, H)`, its cliff share `c`, half-width `w` and apron `l` as variables. -/
noncomputable def step (c w l H d : ℝ) : ℝ :=
  H * (c * Sky.smooth (-w) w d + (1 - c) * Sky.smooth (-w - l) (-w) d)

theorem step_mem {c w l H d : ℝ} (hc0 : 0 ≤ c) (hc1 : c ≤ 1) (hH : 0 ≤ H) :
    0 ≤ step c w l H d ∧ step c w l H d ≤ H := by
  unfold step
  have ha := Sky.smooth_bounds (-w) w d
  have hb := Sky.smooth_bounds (-w - l) (-w) d
  have h1c : 0 ≤ 1 - c := by linarith
  have hlo : 0 ≤ c * Sky.smooth (-w) w d + (1 - c) * Sky.smooth (-w - l) (-w) d :=
    add_nonneg (mul_nonneg hc0 ha.1) (mul_nonneg h1c hb.1)
  have hhi : c * Sky.smooth (-w) w d + (1 - c) * Sky.smooth (-w - l) (-w) d ≤ 1 := by
    nlinarith [mul_le_mul_of_nonneg_left ha.2 hc0, mul_le_mul_of_nonneg_left hb.2 h1c]
  exact ⟨mul_nonneg hH hlo, by nlinarith⟩

theorem step_mono {c w l H x y : ℝ} (hc0 : 0 ≤ c) (hc1 : c ≤ 1) (hH : 0 ≤ H) (hw : 0 < w)
    (hl : 0 < l) (hxy : x ≤ y) : step c w l H x ≤ step c w l H y := by
  unfold step
  have ha : Sky.smooth (-w) w x ≤ Sky.smooth (-w) w y := Sky.smooth_mono (by linarith) hxy
  have hb : Sky.smooth (-w - l) (-w) x ≤ Sky.smooth (-w - l) (-w) y :=
    Sky.smooth_mono (by linarith) hxy
  have h1c : 0 ≤ 1 - c := by linarith
  apply mul_le_mul_of_nonneg_left _ hH
  nlinarith [mul_le_mul_of_nonneg_left ha hc0, mul_le_mul_of_nonneg_left hb h1c]

theorem two_le {a b A B : ℝ} (ha : a ≤ A) (hb : b ≤ B) : a + b ≤ A + B := add_le_add ha hb

theorem stack_le {ι : Type*} (s : Finset ι) (f H : ι → ℝ) (h : ∀ i ∈ s, f i ≤ H i) :
    ∑ i ∈ s, f i ≤ ∑ i ∈ s, H i := Finset.sum_le_sum h

end

end StrataStep
