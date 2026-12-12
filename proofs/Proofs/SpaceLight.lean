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

end

end SpaceLight
