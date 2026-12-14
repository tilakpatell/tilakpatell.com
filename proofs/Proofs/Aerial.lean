module

public import Mathlib

/-!
# The air between the eye and the ground, proved

`src/components/expanse/flight/aerial.js` (and the fog it gives `src/lib/three/house.js`,
`FOG_AIR`) fogs a planet's far ground by the depth of the air in between. The air thins with
height as `e^(−h / H)`, so a path that climbs `k` scale heights meets, on the mean,
`pathOf k = (1 − e^(−k)) / k` of the density it starts in; what comes through a depth `τ` is
`e^(−τ)`, and the picture is the ground times that with the sky in the place of the rest. Stated
over the reals and proved:

* `path_pos`: the mean density along a path is positive, climbing or diving;
* `path_lt_one`, `one_lt_path`: under the start's when the path climbs, over it when it dives
  (the haze lies low: a ridge stands out of it);
* `path_ends`: the same path read from its other end is the same air,
  `e^(−a) · pathOf k = e^(−(a + k)) · pathOf (−k)`;
* `through_bounds`, `through_anti`: what comes through lies in (0, 1] and never rises with the
  depth;
* `depth_mono`: the depth never falls as the path lengthens, nor as haze is added;
* `fogged_between`: the fogged colour lies between the ground's and the sky's;
* `closing_nonneg`, `closing_clear`: the weather only ever adds haze, and none on the clear day.
-/

open Real

namespace Aerial

public section

/-- `aerial.js`'s `pathOf(k)`, off the level (`k ≠ 0`; at `k = 0` the code returns its limit, 1). -/
noncomputable def pathOf (k : ℝ) : ℝ := (1 - exp (-k)) / k

theorem path_pos {k : ℝ} (hk : k ≠ 0) : 0 < pathOf k := by
  unfold pathOf
  rcases lt_or_gt_of_ne hk with h | h
  · have : 1 < exp (-k) := by
      have : (0 : ℝ) < -k := by linarith
      exact one_lt_exp_iff.mpr this
    exact div_pos_of_neg_of_neg (by linarith) h
  · have : exp (-k) < 1 := by
      have h0 : exp (-k) < exp 0 := exp_lt_exp.mpr (by linarith)
      simpa using h0
    exact div_pos (by linarith) h

theorem path_lt_one {k : ℝ} (hk : 0 < k) : pathOf k < 1 := by
  unfold pathOf
  rw [div_lt_one hk]
  have := add_one_lt_exp (x := -k) (by linarith)
  linarith

theorem one_lt_path {k : ℝ} (hk : k < 0) : 1 < pathOf k := by
  unfold pathOf
  rw [lt_div_iff_of_neg hk]
  have := add_one_lt_exp (x := -k) (by linarith)
  linarith

theorem path_ends (a : ℝ) {k : ℝ} (hk : k ≠ 0) :
    exp (-a) * pathOf k = exp (-(a + k)) * pathOf (-k) := by
  unfold pathOf
  have h1 : exp (-(a + k)) = exp (-a) * exp (-k) := by rw [neg_add, exp_add]
  have h2 : exp (-k) * exp k = 1 := by rw [← exp_add]; simp
  have hk' : -k ≠ 0 := neg_ne_zero.mpr hk
  rw [h1, neg_neg, mul_div_assoc', mul_div_assoc', div_eq_div_iff hk hk']
  have h3 : exp (-a) * exp (-k) * (1 - exp k) = exp (-a) * (exp (-k) - 1) := by
    rw [mul_assoc, mul_sub, h2, mul_one]
  rw [h3]
  ring

/-- What comes through a depth `t`. -/
noncomputable def through (t : ℝ) : ℝ := exp (-t)

theorem through_bounds {t : ℝ} (ht : 0 ≤ t) : 0 < through t ∧ through t ≤ 1 := by
  unfold through
  exact ⟨exp_pos _, exp_le_one_iff.mpr (by linarith)⟩

theorem through_anti {s t : ℝ} (h : s ≤ t) : through t ≤ through s := by
  unfold through
  exact exp_le_exp.mpr (by linarith)

/-- `aerial.js`'s `depthOf`, one colour: the gas `r` and the haze `m + x` a metre, each times its
start's density and its path's mean (`g`, `u`, both never negative), over `d` metres. -/
def depth (r m x g u d : ℝ) : ℝ := r * g * d + (m + x) * u * d

theorem depth_mono {r m x g u d₁ d₂ : ℝ} (hr : 0 ≤ r) (hm : 0 ≤ m + x) (hg : 0 ≤ g) (hu : 0 ≤ u)
    (h : d₁ ≤ d₂) : depth r m x g u d₁ ≤ depth r m x g u d₂ := by
  unfold depth
  have h1 : r * g * d₁ ≤ r * g * d₂ := mul_le_mul_of_nonneg_left h (mul_nonneg hr hg)
  have h2 : (m + x) * u * d₁ ≤ (m + x) * u * d₂ := mul_le_mul_of_nonneg_left h (mul_nonneg hm hu)
  linarith

theorem depth_haze {r m x₁ x₂ g u d : ℝ} (hu : 0 ≤ u) (hd : 0 ≤ d) (h : x₁ ≤ x₂) :
    depth r m x₁ g u d ≤ depth r m x₂ g u d := by
  unfold depth
  have : (m + x₁) * u * d ≤ (m + x₂) * u * d := by
    apply mul_le_mul_of_nonneg_right _ hd
    exact mul_le_mul_of_nonneg_right (by linarith) hu
  linarith

/-- The fog's line: the ground's colour `c` through `T` of the air, the sky's `s` in the rest. -/
def fogged (c s T : ℝ) : ℝ := s + (c - s) * T

theorem fogged_between {c s T : ℝ} (h0 : 0 ≤ T) (h1 : T ≤ 1) :
    min c s ≤ fogged c s T ∧ fogged c s T ≤ max c s := by
  unfold fogged
  rcases le_total c s with h | h
  · rw [min_eq_left h, max_eq_right h]
    constructor <;> nlinarith
  · rw [min_eq_right h, max_eq_left h]
    constructor <;> nlinarith

/-- `aerial.js`'s `closingOf(far, clear)`: the haze the weather adds, `K` Koschmieder's constant. -/
noncomputable def closing (K far clear : ℝ) : ℝ := max 0 (K * (1 / far - 1 / clear))

theorem closing_nonneg (K far clear : ℝ) : 0 ≤ closing K far clear := le_max_left _ _

theorem closing_clear {K far clear : ℝ} (hK : 0 ≤ K) (hc : 0 < clear) (h : clear ≤ far) :
    closing K far clear = 0 := by
  unfold closing
  apply max_eq_left
  have : 1 / far ≤ 1 / clear := one_div_le_one_div_of_le hc h
  nlinarith

end

end Aerial
