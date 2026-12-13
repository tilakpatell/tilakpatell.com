module

public import Mathlib

/-!
# A world lit by its own star, proved

The rules `src/lib/three/bodyLight.js` lights the universe map's hand-made worlds by (its JS and
the GLSL in the same file; their dusk is the air's, `AirScatter.lean`'s), stated over the reals
with their constants as variables, and proved:

* the star as a sphere of light (`sunWrap`, Frostbite's fit, `w = max(c⁺, a·c·(p − pᵇ) + pᵇ)`,
  `p = (c + 1)/2`): `wrap_ge`, never under the plain cosine; `wrap_le_one`, never over the sun
  overhead while `|a| ≤ 1` and `b ≥ 1`; `wrap_top`, the sun overhead is the sun overhead;
  `wrapA_bounds` and `wrapB_ge_one`, the fit's own `a` and `b` are such for every star's size
  `s²` in [0, 1];
* the ground's light (`irradiance`): `relief_night`, no relief where the ground's own sun is down;
  `relief_day`, the relief's own light where the whole star is up;
* `hue_luma`, a star's colour at a luminance of one (`lighting.js`'s `hueOf`).
-/

open Real

namespace BodyLight

public section

/-! ## The star as a sphere of light -/

/-- Frostbite's `irradianceSphereOrDiskApprox` over the sun overhead: `c` the cosine from the
ground's overhead to the star's centre, `a` and `b` the fit's, from the star's size. -/
noncomputable def wrap (a b c : ℝ) : ℝ :=
  max (max c 0) (a * c * ((c + 1) / 2 - ((c + 1) / 2) ^ b) + ((c + 1) / 2) ^ b)

theorem wrap_ge (a b c : ℝ) : max c 0 ≤ wrap a b c := le_max_left _ _

theorem wrap_top (a b : ℝ) : wrap a b 1 = 1 := by
  unfold wrap
  norm_num

/-- A share raised to a power of at least one is no more than itself. -/
theorem rpow_le_self {p b : ℝ} (h0 : 0 ≤ p) (h1 : p ≤ 1) (hb : 1 ≤ b) : p ^ b ≤ p := by
  rcases h0.lt_or_eq with hp | hp
  · calc p ^ b ≤ p ^ (1 : ℝ) := Real.rpow_le_rpow_of_exponent_ge hp h1 hb
      _ = p := Real.rpow_one p
  · subst hp
    rw [Real.zero_rpow (by linarith)]

theorem wrap_le_one {a b c : ℝ} (hc0 : -1 ≤ c) (hc1 : c ≤ 1) (ha : |a| ≤ 1) (hb : 1 ≤ b) :
    wrap a b c ≤ 1 := by
  unfold wrap
  set p := (c + 1) / 2 with hp
  have hp0 : 0 ≤ p := by rw [hp]; linarith
  have hp1 : p ≤ 1 := by rw [hp]; linarith
  have hpb : p ^ b ≤ p := rpow_le_self hp0 hp1 hb
  have hpb0 : 0 ≤ p ^ b := Real.rpow_nonneg hp0 b
  have hd : 0 ≤ p - p ^ b := by linarith
  have hac : a * c ≤ 1 := by
    calc a * c ≤ |a * c| := le_abs_self _
      _ = |a| * |c| := abs_mul a c
      _ ≤ 1 * 1 := mul_le_mul ha (abs_le.2 ⟨hc0, hc1⟩) (abs_nonneg c) zero_le_one
      _ = 1 := one_mul 1
  have hmix : a * c * (p - p ^ b) + p ^ b ≤ 1 := by nlinarith
  exact max_le (max_le hc1 zero_le_one) hmix

/-- The fit's `a` for a star whose radius's sine squared is `s`. -/
def wrapA (s : ℝ) : ℝ := -0.6905764279078392 * s + 0.5596360872817733

/-- The fit's `b`. -/
def wrapB (s : ℝ) : ℝ :=
  ((-10.482754040641785 * s + 18.258890855931938) * s - 11.710918966746307) * s +
    4.997864091319427

theorem wrapA_bounds {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) : |wrapA s| ≤ 1 := by
  unfold wrapA
  rw [abs_le]
  norm_num
  constructor <;> linarith

/-- `b` falls as the star grows, to a little over one at a star filling half the sky: so it is
at least one, `b − 1 = b(1) − 1 + (1 − s)·(10.48…·(s − 0.371)² + …)`, each part never negative. -/
theorem wrapB_ge_one {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) : 1 ≤ wrapB s := by
  unfold wrapB
  norm_num
  nlinarith [mul_nonneg (sub_nonneg.2 h1) (sq_nonneg (s - 371 / 1000)),
    mul_nonneg (sub_nonneg.2 h1) h0, sub_nonneg.2 h1]

/-! ## The ground's light -/

/-- `irradiance(g, d)` before its clamp: the star's light on the sphere, `w`, and the relief's
`d` in place of the sphere's `g` as far as `fade` brings it in (`fade = clamp(relief·g)`). -/
def ground (w g d fade : ℝ) : ℝ := w + (d - max g 0) * fade

theorem relief_night {w g d : ℝ} : ground w g d 0 = w := by
  unfold ground
  ring

/-- In full sun (the whole star up, so the light on the sphere is its cosine, and the relief
wholly in), the ground's light is the relief's own. -/
theorem relief_day {g d : ℝ} (hg : 0 ≤ g) : ground g g d 1 = d := by
  unfold ground
  rw [max_eq_left hg]
  ring

/-! ## A star's colour -/

/-- Rec. 709's luminance, on linear light. -/
def luma (r g b : ℝ) : ℝ := 0.2126 * r + 0.7152 * g + 0.0722 * b

theorem hue_luma {r g b : ℝ} (h : 0 < luma r g b) :
    luma (r / luma r g b) (g / luma r g b) (b / luma r g b) = 1 := by
  have hL : luma (r / luma r g b) (g / luma r g b) (b / luma r g b) = luma r g b / luma r g b := by
    unfold luma
    ring
  rw [hL, div_self h.ne']

end

end BodyLight
