module

public import Mathlib

/-!
# The space light's rules, proved

The design: `docs/superpowers/specs/2026-12-11-space-light-design.md`. Over the reals, each
constant a variable where the rule is about any value of it.

**The window** (`src/lib/three/light/spaceSH.js`'s `shWindow`, `WINDOW = [1, 0.85, 0.8]`). Light
from one way only, through bands 0, 1 and 2 of the spherical harmonics with bands 1 and 2 scaled by
`w₁` and `w₂`, gives a face turned `γ` from it `1/4 + (w₁/2) c + (5 w₂/32)(3c² − 1)` of it, with
`c = cos γ`. That is a quadratic in `c`:

* `window_nonneg`: it is at or above zero for every `c` (so on every face) whenever
  `w₁² ≤ (15 w₂ / 2)(1/4 − 5 w₂/32)` and `w₂ > 0`;
* `window_holds`: `0.85` and `0.8` are such a pair (`0.7225 ≤ 0.75`);
* `sky_nonneg`: any sky is a sum of such lights with weights at or above zero, so every face of
  any sky is at or above black.

**The lift** (`aoBake.js`'s `liftFor`): a model of mean seen openness `m` has its ambient raised by
`min(cap, 1 / max(m, 1/cap))`:

* `lift_keeps_mean`: where `m ≥ 1/cap`, the lift times the mean is one: the picture's average is
  where it was, and only its creases go dark;
* `lift_never_brightens`: for any `m` the lift times the mean is at most one: a lift never makes
  a model brighter on average than it was before the bake;
* `lift_between`: for `0 < m ≤ 1` and `cap ≥ 1` the lift is between one and `cap`.

**The fill in the shade** (`finish.js`'s `slFill` and `slShade`, `shadeLight` in the JS): a material
that asks for it (`userData.fill`, a gain `k`) has the house look's shade `s` (a channel) raised by
`k` times the probe's irradiance `e` taken `c` of the way from its grey `g` to its colour
(`FILL.colour`), then scaled by `q` so the shade's luma stays within `cap` of the full light's
(`FILL.cap`, the house look's `uLookRef`):

* `fill_none`: a material that asks for none (`k = 0`) has the shade exactly as it was: ships,
  stations and worlds are unchanged;
* `mix_nonneg`: for `e`, `g` at or above zero and `c` in `[0, 1]` the mix is at or above zero (it is
  `(1 − c) g + c e`), so no channel of the fill is below black;
* `scale_mem`: the cap's scale `q` lies in `[0, 1]`: it only ever takes from the fill;
* `dark_probe`: under a dark probe (a fill of luma nought) the scale is one, never nought over
  nought, and the shade is exactly as it was;
* `fill_never_darkens`: a fill at or above zero never makes a shade darker;
* `capped_le`: the shade's luma with its fill is at most the larger of the shade's own and
  `cap · luma(ref)`: past the cap the house look's soft edge never dips into a ring.

**The multi-bounce fit** (`aoBake.js`'s `multiBounce`, Jimenez et al.'s, in `finish.js`'s GLSL):
`o ((o A + B) o + C)` with `A = 2.0404 a − 0.3324`, `B = −4.7951 a + 0.6417`,
`C = 2.7552 a + 0.6903`, for openness `o` and albedo `a`, clamped to `[0, 1]`:

* `fit_between`: the fit is linear in `a`, the first `a` of the way from `fit0` to `fit1`;
* `fit_nonneg`: for `o` and `a` in `[0, 1]` the fit is at or above zero, so the clamp's floor
  never bites;
* `fit_le`: it is at most `1.0001` there (reached at `o = a = 1`), so its top changes it by at
  most a ten-thousandth;
* `clamp_mem`: the clamped value is in `[0, 1]`.

**The light pool's fade** (`lightPool.js`'s `sizeFade`): smoothstep over `[s, l]` pixels:

* `fade_mem`: it is in `[0, 1]`;
* `fade_mono`: it never falls as a light grows on screen, so a nearer light never loses its
  light to a farther one of the same strength.

**The box** (`boxReflect.js`'s `boxReflectAt` and `boxRay`): a ray from `p`, inside the box of
half-sizes `h`, at rate `d` (no axis nought), goes `far` along each axis to that slab's far wall,
and `t`, the least of the three, to the box's:

* `far_nonneg`, `far_within`, `far_wall`: along one axis the far wall is ahead, the ray is inside
  the slab all the way to it, and there it is on the wall;
* `ray_ahead`, `ray_inside`, `ray_meets_wall`: so `t` is ahead, the ray never leaves the box
  before it, and at `t` it is on one of the box's walls: what the cube is read toward is a point of
  the box's wall;
* `held_mem`, `held_deep`, `outside_none`: the share kept for the box's walls lies in [0, 1], is
  all of it deep inside and none on a wall or past one;
* `rough_mem`, `rough_mirror`, `rough_full`: the share kept for roughness lies in [0, 1], all of
  it on a mirror and none at full roughness;
* `weight_mem`: the share of the boxed way taken, their product with the step on `t`, lies in
  [0, 1], so the way read is always between the plain one and the boxed one.
-/

namespace SpaceLight

public section

/-! ## The window -/

/-- What a face turned `γ` from a light takes, `c = cos γ`, bands 1 and 2 scaled by `w₁`, `w₂`. -/
noncomputable def windowed (w₁ w₂ c : ℝ) : ℝ := 1 / 4 + w₁ / 2 * c + 5 * w₂ / 32 * (3 * c ^ 2 - 1)

theorem window_nonneg {w₁ w₂ : ℝ} (h₂ : 0 < w₂) (h : w₁ ^ 2 ≤ 15 * w₂ / 2 * (1 / 4 - 5 * w₂ / 32))
    (c : ℝ) : 0 ≤ windowed w₁ w₂ c := by
  unfold windowed
  -- (4a times the quadratic is a square plus 4ac − b², which the condition makes at or above zero)
  have ha : 0 < 15 * w₂ / 32 := by positivity
  have key : 4 * (15 * w₂ / 32) * (1 / 4 + w₁ / 2 * c + 5 * w₂ / 32 * (3 * c ^ 2 - 1)) =
      (2 * (15 * w₂ / 32) * c + w₁ / 2) ^ 2 +
        (15 * w₂ / 8 * (1 / 4 - 5 * w₂ / 32) - w₁ ^ 2 / 4) := by
    ring
  have hsq : 0 ≤ (2 * (15 * w₂ / 32) * c + w₁ / 2) ^ 2 := sq_nonneg _
  have hrest : 0 ≤ 15 * w₂ / 8 * (1 / 4 - 5 * w₂ / 32) - w₁ ^ 2 / 4 := by nlinarith
  have hprod : 0 ≤ 4 * (15 * w₂ / 32) * (1 / 4 + w₁ / 2 * c + 5 * w₂ / 32 * (3 * c ^ 2 - 1)) := by
    rw [key]; exact add_nonneg hsq hrest
  have h4a : 0 < 4 * (15 * w₂ / 32) := by positivity
  by_contra hneg
  have := mul_neg_of_pos_of_neg h4a (lt_of_not_ge hneg)
  linarith

theorem window_holds : (0.85 : ℝ) ^ 2 ≤ 15 * 0.8 / 2 * (1 / 4 - 5 * 0.8 / 32) := by norm_num

/-- Every face of a sky made of lights from many ways, each at or above zero, through the window. -/
theorem sky_nonneg {ι : Type*} (s : Finset ι) (k c : ι → ℝ) (hk : ∀ i ∈ s, 0 ≤ k i) :
    0 ≤ ∑ i ∈ s, k i * windowed 0.85 0.8 (c i) := by
  apply Finset.sum_nonneg
  intro i hi
  exact mul_nonneg (hk i hi) (window_nonneg (by norm_num) window_holds (c i))

/-! ## The lift -/

/-- `liftFor`: the ambient raised by the inverse of the model's mean openness, at most `cap`. -/
noncomputable def lift (cap m : ℝ) : ℝ := min cap (1 / max m (1 / cap))

theorem lift_keeps_mean {cap m : ℝ} (hcap : 0 < cap) (hm : 1 / cap ≤ m) : lift cap m * m = 1 := by
  unfold lift
  have hm0 : 0 < m := lt_of_lt_of_le (by positivity) hm
  rw [max_eq_left hm]
  have : 1 / m ≤ cap := by
    rw [div_le_iff₀ hm0]
    rw [div_le_iff₀ hcap] at hm
    linarith
  rw [min_eq_right this]
  field_simp

theorem lift_never_brightens {cap m : ℝ} (hcap : 0 < cap) : lift cap m * m ≤ 1 := by
  rcases le_total (1 / cap) m with h | h
  · exact (lift_keeps_mean hcap h).le
  · unfold lift
    rw [max_eq_right h]
    have : min cap (1 / (1 / cap)) = cap := by rw [one_div_one_div]; exact min_self cap
    rw [this]
    rw [le_div_iff₀ hcap] at h
    linarith

theorem lift_between {cap m : ℝ} (hcap : 1 ≤ cap) (hm : 0 < m) (hm1 : m ≤ 1) :
    1 ≤ lift cap m ∧ lift cap m ≤ cap := by
  have hcap0 : 0 < cap := by linarith
  refine ⟨?_, min_le_left _ _⟩
  unfold lift
  apply le_min hcap
  have hmax : max m (1 / cap) ≤ 1 := max_le hm1 (by rw [div_le_one hcap0]; exact hcap)
  have hpos : 0 < max m (1 / cap) := lt_of_lt_of_le hm (le_max_left _ _)
  rw [le_div_iff₀ hpos]
  linarith

/-! ## The fill in the shade -/

/-- The probe's irradiance `e` taken `c` of the way from its grey `g` to its colour. -/
noncomputable def fillMix (g e c : ℝ) : ℝ := g + (e - g) * c

/-- The cap's scale on a fill of luma `lf`, given the `room` left under the cap. -/
noncomputable def capScale (room lf : ℝ) : ℝ := if room < lf then room / lf else 1

/-- A channel of the shade: `s` raised by the fill `f` (its gain in it) scaled by `q`. -/
noncomputable def shaded (s q f : ℝ) : ℝ := s + q * f

theorem fill_none (s q g e c : ℝ) : shaded s q (fillMix g e c * 0) = s := by
  unfold shaded; ring

theorem mix_nonneg {g e c : ℝ} (hg : 0 ≤ g) (he : 0 ≤ e) (hc : 0 ≤ c) (hc1 : c ≤ 1) :
    0 ≤ fillMix g e c := by
  have h : fillMix g e c = (1 - c) * g + c * e := by unfold fillMix; ring
  rw [h]
  exact add_nonneg (mul_nonneg (sub_nonneg.2 hc1) hg) (mul_nonneg hc he)

theorem scale_mem {room lf : ℝ} (hroom : 0 ≤ room) :
    0 ≤ capScale room lf ∧ capScale room lf ≤ 1 := by
  unfold capScale
  split_ifs with h
  · have hlf : 0 < lf := lt_of_le_of_lt hroom h
    exact ⟨div_nonneg hroom hlf.le, (div_le_one hlf).2 h.le⟩
  · exact ⟨zero_le_one, le_rfl⟩

/-- A dark probe (a fill of luma nought): the cap's scale is one, never nought over nought, and the
shade is exactly as it was, whether or not it was over the cap. -/
theorem dark_probe {room : ℝ} (hroom : 0 ≤ room) (s : ℝ) :
    capScale room 0 = 1 ∧ shaded s (capScale room 0) 0 = s := by
  have h : capScale room 0 = 1 := by
    simp [capScale, not_lt.mpr hroom]
  exact ⟨h, by unfold shaded; ring⟩

theorem fill_never_darkens {s q f : ℝ} (hq : 0 ≤ q) (hf : 0 ≤ f) : s ≤ shaded s q f := by
  unfold shaded
  have := mul_nonneg hq hf
  linarith

/-- Luma is linear, so the shade's is its own `lb` plus the scale times the fill's `lf`; with the
room `max 0 (cap · luma(ref) − lb)`, written `C` for `cap · luma(ref)`, it is within `max lb C`. -/
theorem capped_le (lb lf C : ℝ) :
    lb + capScale (max 0 (C - lb)) lf * lf ≤ max lb C := by
  unfold capScale
  split_ifs with h
  · have hpos : 0 < lf := lt_of_le_of_lt (le_max_left _ _) h
    rw [div_mul_cancel₀ _ hpos.ne']
    rcases le_total (C - lb) 0 with h0 | h0
    · rw [max_eq_left h0]
      linarith [le_max_left lb C]
    · rw [max_eq_right h0]
      linarith [le_max_right lb C]
  · replace h := not_lt.mp h
    rcases le_total (C - lb) 0 with h0 | h0
    · rw [max_eq_left h0] at h
      linarith [le_max_left lb C]
    · rw [max_eq_right h0] at h
      linarith [le_max_right lb C]

/-! ## The multi-bounce fit -/

/-- Jimenez et al.'s fit, unclamped: openness `o`, albedo `a`. -/
noncomputable def fit (o a : ℝ) : ℝ :=
  o * ((o * (2.0404 * a - 0.3324) + (-4.7951 * a + 0.6417)) * o + (2.7552 * a + 0.6903))

/-- The fit at albedo one, and at albedo nought: `fit o a` is the first `a` of the way between. -/
noncomputable def fit1 (o : ℝ) : ℝ := o * (1.708 * o ^ 2 - 4.1534 * o + 3.4455)
noncomputable def fit0 (o : ℝ) : ℝ := o * (-0.3324 * o ^ 2 + 0.6417 * o + 0.6903)

theorem fit_between (o a : ℝ) : fit o a = a * fit1 o + (1 - a) * fit0 o := by
  unfold fit fit1 fit0; ring

theorem fit1_mem {o : ℝ} (ho : 0 ≤ o) (ho1 : o ≤ 1) : 0 ≤ fit1 o ∧ fit1 o ≤ 1.0001 := by
  unfold fit1
  have h1 := sub_nonneg.2 ho1
  constructor
  · apply mul_nonneg ho
    nlinarith [sq_nonneg (o - 1.2159)]
  · -- (1.0001 less it is (1 − o)(1.708 (o − 0.716)² + 0.000456 o + 0.12448))
    nlinarith [mul_nonneg h1 (sq_nonneg (o - 0.716)), mul_nonneg h1 ho]

theorem fit0_mem {o : ℝ} (ho : 0 ≤ o) (ho1 : o ≤ 1) : 0 ≤ fit0 o ∧ fit0 o ≤ 1.0001 := by
  unfold fit0
  have h1 := sub_nonneg.2 ho1
  constructor
  · apply mul_nonneg ho
    nlinarith [mul_nonneg ho h1]
  · -- (1.0001 less it is (1 − o)(0.9996 + 0.3093 o − 0.3324 o²) + 0.0005)
    nlinarith [mul_nonneg (mul_nonneg ho h1) h1, mul_nonneg h1 h1, mul_nonneg ho h1]

theorem fit_nonneg {o a : ℝ} (ho : 0 ≤ o) (ho1 : o ≤ 1) (ha : 0 ≤ a) (ha1 : a ≤ 1) :
    0 ≤ fit o a := by
  rw [fit_between]
  have := (fit1_mem ho ho1).1
  have := (fit0_mem ho ho1).1
  have := sub_nonneg.2 ha1
  positivity

theorem fit_le {o a : ℝ} (ho : 0 ≤ o) (ho1 : o ≤ 1) (ha : 0 ≤ a) (ha1 : a ≤ 1) :
    fit o a ≤ 1.0001 := by
  rw [fit_between]
  nlinarith [mul_le_mul_of_nonneg_left (fit1_mem ho ho1).2 ha,
    mul_le_mul_of_nonneg_left (fit0_mem ho ho1).2 (sub_nonneg.2 ha1)]

theorem clamp_mem (x : ℝ) : 0 ≤ max 0 (min 1 x) ∧ max 0 (min 1 x) ≤ 1 :=
  ⟨le_max_left _ _, max_le zero_le_one (min_le_left _ _)⟩

/-! ## The light pool's fade -/

/-- `sizeFade`: smoothstep of how far `p` is from `s` toward `l` pixels, clamped to `[0, 1]`. -/
noncomputable def fade (s l p : ℝ) : ℝ :=
  let t := max 0 (min 1 ((p - s) / (l - s)))
  t * t * (3 - 2 * t)

/-- Smoothstep's polynomial on `[0, 1]`. -/
noncomputable def step3 (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem step3_mem {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ step3 t ∧ step3 t ≤ 1 := by
  unfold step3
  constructor
  · have : 0 ≤ 3 - 2 * t := by linarith
    positivity
  · nlinarith [sq_nonneg (1 - t), mul_nonneg h0 (sub_nonneg.2 h1),
      mul_nonneg (mul_nonneg h0 h0) (sub_nonneg.2 h1)]

theorem step3_mono {t u : ℝ} (ht : 0 ≤ t) (htu : t ≤ u) (hu : u ≤ 1) : step3 t ≤ step3 u := by
  unfold step3
  -- (u²(3 − 2u) − t²(3 − 2t) = (u − t)(3(u + t) − 2(u² + ut + t²)), the second at or above
  -- zero on [0, 1])
  have hd : 0 ≤ u - t := by linarith
  have hq : 0 ≤ 3 * (u + t) - 2 * (u ^ 2 + u * t + t ^ 2) := by nlinarith
  nlinarith [mul_nonneg hd hq]

theorem fade_mem {s l : ℝ} (p : ℝ) : 0 ≤ fade s l p ∧ fade s l p ≤ 1 := by
  have h := clamp_mem ((p - s) / (l - s))
  exact step3_mem h.1 h.2

theorem fade_mono {s l p q : ℝ} (hsl : s < l) (hpq : p ≤ q) : fade s l p ≤ fade s l q := by
  have hls : 0 < l - s := by linarith
  have hdiv : (p - s) / (l - s) ≤ (q - s) / (l - s) := by
    apply div_le_div_of_nonneg_right _ hls.le; linarith
  have hc : max 0 (min 1 ((p - s) / (l - s))) ≤ max 0 (min 1 ((q - s) / (l - s))) :=
    max_le_max le_rfl (min_le_min le_rfl hdiv)
  exact step3_mono (clamp_mem _).1 hc (clamp_mem _).2

/-! ## The box -/

/-- How far a ray from `p` at rate `d` goes to the far wall of the slab `[-h, h]`: `far`. -/
noncomputable def far (h p d : ℝ) : ℝ := max ((h - p) / d) ((-h - p) / d)

theorem far_nonneg {h p d : ℝ} (hp : |p| ≤ h) (hd : d ≠ 0) : 0 ≤ far h p d := by
  obtain ⟨h1, h2⟩ := abs_le.mp hp
  unfold far
  rcases lt_or_gt_of_ne hd with hd | hd
  · exact le_max_of_le_right (div_nonneg_of_nonpos (by linarith) hd.le)
  · exact le_max_of_le_left (div_nonneg (by linarith) hd.le)

/-- `far` on each side of nought: the wall ahead of the ray. -/
theorem far_pos {h p d : ℝ} (hp : |p| ≤ h) (hd : 0 < d) : far h p d = (h - p) / d := by
  obtain ⟨h1, h2⟩ := abs_le.mp hp
  exact max_eq_left (div_le_div_of_nonneg_right (by linarith) hd.le)

theorem far_neg {h p d : ℝ} (hp : |p| ≤ h) (hd : d < 0) : far h p d = (-h - p) / d := by
  obtain ⟨h1, h2⟩ := abs_le.mp hp
  exact max_eq_right (div_le_div_of_nonpos_of_le hd.le (by linarith))

theorem far_within {h p d s : ℝ} (hp : |p| ≤ h) (hd : d ≠ 0) (hs : 0 ≤ s)
    (hsf : s ≤ far h p d) : |p + d * s| ≤ h := by
  obtain ⟨h1, h2⟩ := abs_le.mp hp
  rw [abs_le]
  rcases lt_or_gt_of_ne hd with hd | hd
  · rw [far_neg hp hd, le_div_iff_of_neg hd] at hsf
    constructor <;> linarith [mul_nonpos_iff.2 (Or.inr ⟨hd.le, hs⟩)]
  · rw [far_pos hp hd, le_div_iff₀ hd] at hsf
    constructor <;> linarith [mul_nonneg hd.le hs]

theorem far_wall {h p d : ℝ} (hp : |p| ≤ h) (hd : d ≠ 0) : |p + d * far h p d| = h := by
  have h0 : 0 ≤ h := le_trans (abs_nonneg p) hp
  rcases lt_or_gt_of_ne hd with hd | hd
  · rw [far_neg hp hd]
    have : p + d * ((-h - p) / d) = -h := by field_simp; ring
    rw [this, abs_neg, abs_of_nonneg h0]
  · rw [far_pos hp hd]
    have : p + d * ((h - p) / d) = h := by field_simp; ring
    rw [this, abs_of_nonneg h0]

/-- `t`: the nearest of the three slabs' far walls, the box's. -/
noncomputable def wall (h p d : Fin 3 → ℝ) : ℝ :=
  min (min (far (h 0) (p 0) (d 0)) (far (h 1) (p 1) (d 1))) (far (h 2) (p 2) (d 2))

theorem wall_le (h p d : Fin 3 → ℝ) (i : Fin 3) : wall h p d ≤ far (h i) (p i) (d i) := by
  unfold wall
  fin_cases i
  · exact min_le_of_left_le (min_le_left _ _)
  · exact min_le_of_left_le (min_le_right _ _)
  · exact min_le_right _ _

theorem ray_ahead {h p d : Fin 3 → ℝ} (hp : ∀ i, |p i| ≤ h i) (hd : ∀ i, d i ≠ 0) :
    0 ≤ wall h p d := by
  unfold wall
  exact le_min (le_min (far_nonneg (hp 0) (hd 0)) (far_nonneg (hp 1) (hd 1)))
    (far_nonneg (hp 2) (hd 2))

theorem ray_inside {h p d : Fin 3 → ℝ} (hp : ∀ i, |p i| ≤ h i) (hd : ∀ i, d i ≠ 0) {s : ℝ}
    (hs : 0 ≤ s) (hst : s ≤ wall h p d) (i : Fin 3) : |p i + d i * s| ≤ h i :=
  far_within (hp i) (hd i) hs (le_trans hst (wall_le h p d i))

theorem ray_meets_wall {h p d : Fin 3 → ℝ} (hp : ∀ i, |p i| ≤ h i) (hd : ∀ i, d i ≠ 0) :
    ∃ i, |p i + d i * wall h p d| = h i := by
  unfold wall
  rcases min_choice (min (far (h 0) (p 0) (d 0)) (far (h 1) (p 1) (d 1)))
      (far (h 2) (p 2) (d 2)) with e | e
  · rw [e]
    rcases min_choice (far (h 0) (p 0) (d 0)) (far (h 1) (p 1) (d 1)) with e' | e'
    · exact ⟨0, by rw [e']; exact far_wall (hp 0) (hd 0)⟩
    · exact ⟨1, by rw [e']; exact far_wall (hp 1) (hd 1)⟩
  · exact ⟨2, by rw [e]; exact far_wall (hp 2) (hd 2)⟩

/-- `inside`: how much is kept for the walls, `o` how far past `h − fade` the point is (a length),
`f` the fade's depth. -/
noncomputable def held (o f : ℝ) : ℝ := 1 - max 0 (min 1 (o / f))

theorem held_mem (o f : ℝ) : 0 ≤ held o f ∧ held o f ≤ 1 := by
  have := clamp_mem (o / f)
  unfold held
  constructor <;> linarith [this.1, this.2]

theorem held_deep (f : ℝ) : held 0 f = 1 := by
  simp [held]

theorem held_out {o f : ℝ} (hf : 0 < f) (ho : f ≤ o) : held o f = 0 := by
  have : 1 ≤ o / f := by rw [le_div_iff₀ hf]; linarith
  simp [held, min_eq_left this]

/-- On a wall or past one (`h₀ ≤ |p₀|` on one axis), nothing is kept, whatever the other two. -/
theorem outside_none {f h₀ p₀ o₁ o₂ : ℝ} (hf : 0 < f) (hp : h₀ ≤ |p₀|) :
    held (Real.sqrt (max (|p₀| - (h₀ - f)) 0 ^ 2 + o₁ ^ 2 + o₂ ^ 2)) f = 0 := by
  apply held_out hf
  have hx : f ≤ max (|p₀| - (h₀ - f)) 0 := le_max_of_le_left (by linarith)
  have hsq : max (|p₀| - (h₀ - f)) 0 ^ 2 ≤ max (|p₀| - (h₀ - f)) 0 ^ 2 + o₁ ^ 2 + o₂ ^ 2 := by
    linarith [sq_nonneg o₁, sq_nonneg o₂]
  calc f ≤ max (|p₀| - (h₀ - f)) 0 := hx
    _ ≤ |max (|p₀| - (h₀ - f)) 0| := le_abs_self _
    _ ≤ _ := Real.abs_le_sqrt hsq

/-- `1 − smoothstep(0, 1, a)`, `a` the roughness squared: how much is kept for roughness. -/
noncomputable def rough (a : ℝ) : ℝ := 1 - step3 (max 0 (min 1 a))

theorem rough_mem (a : ℝ) : 0 ≤ rough a ∧ rough a ≤ 1 := by
  have h := clamp_mem a
  have := step3_mem h.1 h.2
  unfold rough
  constructor <;> linarith [this.1, this.2]

theorem rough_mirror : rough 0 = 1 := by
  simp [rough, step3]

theorem rough_full {a : ℝ} (ha : 1 ≤ a) : rough a = 0 := by
  simp [rough, step3, min_eq_left ha]
  norm_num

theorem weight_mem {x y z : ℝ} (hx : 0 ≤ x ∧ x ≤ 1) (hy : 0 ≤ y ∧ y ≤ 1) (hz : 0 ≤ z ∧ z ≤ 1) :
    0 ≤ x * y * z ∧ x * y * z ≤ 1 := by
  have hxy : x * y ≤ 1 := (mul_le_mul hx.2 hy.2 hy.1 zero_le_one).trans (by norm_num)
  exact ⟨mul_nonneg (mul_nonneg hx.1 hy.1) hz.1,
    (mul_le_mul hxy hz.2 hz.1 zero_le_one).trans (by norm_num)⟩

end

end SpaceLight
