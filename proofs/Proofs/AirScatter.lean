module

public import Mathlib

/-!
# A home world's air, scattering, proved

The curves the universe map's planets scatter their air by (`src/lib/three/scatter.js`, the
GLSL march in `src/lib/three/atmosphere.js` with SCATTER defined, its node twin in
`atmosphereNodes.js`, and the dusk on the ground in `src/components/universe/planetShading.js`),
stated over the reals and proved:

* `col_pos`, `col_mono`: the denominator of the sun's airmass, `μ + √(μ² + 4g²)`, is positive
  and never falls as the sun climbs;
* `airmass_pos`, `airmass_zero`, `airmass_anti`: so the airmass `m(μ) = 2 / (μ + √(μ² + 4g²))`
  is positive, `1 / g` with the sun on the horizon (Chapman's grazing column), and never falls as
  the sun sets: the sun's path through the air only lengthens toward the terminator;
* `rayleigh_symm`, `rayleigh_bounds`: Rayleigh's phase, `¾(1 + μ²)`, is the same ahead and
  behind and lies in [¾, 3/2];
* `cs_pos`, `cs_mono`: Cornette–Shanks' phase is positive (on the sphere, `μ ≤ 1`) and, for
  haze that leans forward (`0 < g < 1`), never falls on the sun's side as the view turns toward
  the sun;
* `through_bounds`, `through_anti`: the sun let through, `e^(−τ)`, lies in (0, 1] and never rises
  as the air it crosses thickens;
* `warms`: a colour the air thins less gets through at least as well as one it thins more,
  however long the path: the terminator goes toward the sunset colour;
* `dusk_le_one`: so the dusk tint, the sun let through at `μ` over noon's, is at most 1 below
  noon: the dusk only ever takes light away.
-/

open Real

namespace AirScatter

public section

/-- The sun's airmass's denominator. -/
noncomputable def col (g mu : ℝ) : ℝ := mu + √(mu ^ 2 + 4 * g ^ 2)

theorem root_gt {g mu : ℝ} (hg : 0 < g) : |mu| < √(mu ^ 2 + 4 * g ^ 2) := by
  rw [← Real.sqrt_sq_eq_abs]
  exact Real.sqrt_lt_sqrt (sq_nonneg _) (by nlinarith)

theorem col_pos {g : ℝ} (hg : 0 < g) (mu : ℝ) : 0 < col g mu := by
  unfold col
  have h := root_gt (mu := mu) hg
  have := neg_abs_le mu
  linarith

theorem col_mono {g x y : ℝ} (hg : 0 < g) (h : x ≤ y) : col g x ≤ col g y := by
  unfold col
  set A := √(x ^ 2 + 4 * g ^ 2)
  set B := √(y ^ 2 + 4 * g ^ 2)
  have hA : A ^ 2 = x ^ 2 + 4 * g ^ 2 := Real.sq_sqrt (by positivity)
  have hB : B ^ 2 = y ^ 2 + 4 * g ^ 2 := Real.sq_sqrt (by positivity)
  have ax : |x| < A := root_gt hg
  have by' : |y| < B := root_gt hg
  have ax' : -x < A := lt_of_le_of_lt (neg_le_abs x) ax
  have by'' : -y < B := lt_of_le_of_lt (neg_le_abs y) by'
  by_contra hc'
  have hc := lt_of_not_ge hc'
  -- A − B > y − x ≥ 0, but (A − B)(A + B) = (x − y)(x + y) ≤ (y − x)(A + B)
  have hAB : 0 < A + B := by
    have := abs_nonneg x
    have := abs_nonneg y
    linarith
  have key : (A - B) * (A + B) = (x - y) * (x + y) := by nlinarith
  have h1 : (y - x) * (A + B) < (A - B) * (A + B) := mul_lt_mul_of_pos_right (by linarith) hAB
  have h2 : (x - y) * (x + y) ≤ (y - x) * (A + B) := by nlinarith
  linarith

/-- The sun's airmass, `2 / (μ + √(μ² + 4g²))`. -/
noncomputable def airmass (g mu : ℝ) : ℝ := 2 / col g mu

theorem airmass_pos {g : ℝ} (hg : 0 < g) (mu : ℝ) : 0 < airmass g mu :=
  div_pos two_pos (col_pos hg mu)

theorem airmass_zero {g : ℝ} (hg : 0 < g) : airmass g 0 = 1 / g := by
  unfold airmass col
  have : √((0 : ℝ) ^ 2 + 4 * g ^ 2) = 2 * g := by
    rw [show (0 : ℝ) ^ 2 + 4 * g ^ 2 = (2 * g) ^ 2 by ring]
    exact Real.sqrt_sq (by linarith)
  rw [this]
  field_simp
  ring

theorem airmass_anti {g x y : ℝ} (hg : 0 < g) (h : x ≤ y) : airmass g y ≤ airmass g x :=
  div_le_div_of_nonneg_left (by norm_num) (col_pos hg x) (col_mono hg h)

/-- Rayleigh's phase, normalised to average one over the sphere. -/
noncomputable def rayleigh (mu : ℝ) : ℝ := 3 / 4 * (1 + mu ^ 2)

theorem rayleigh_symm (mu : ℝ) : rayleigh (-mu) = rayleigh mu := by
  unfold rayleigh
  ring

theorem rayleigh_bounds {mu : ℝ} (h0 : -1 ≤ mu) (h1 : mu ≤ 1) :
    3 / 4 ≤ rayleigh mu ∧ rayleigh mu ≤ 3 / 2 := by
  unfold rayleigh
  constructor <;> nlinarith [sq_nonneg mu]

/-- Cornette–Shanks' phase, normalised to average one over the sphere. -/
noncomputable def cs (g mu : ℝ) : ℝ :=
  3 / 2 * (1 - g ^ 2) * (1 + mu ^ 2) / ((2 + g ^ 2) * (1 + g ^ 2 - 2 * g * mu) ^ (3 / 2 : ℝ))

theorem base_pos {g mu : ℝ} (hg0 : 0 ≤ g) (hg1 : g < 1) (h1 : mu ≤ 1) :
    0 < 1 + g ^ 2 - 2 * g * mu := by
  nlinarith [sq_nonneg (1 - g), mul_nonneg hg0 (sub_nonneg.mpr h1)]

theorem cs_pos {g mu : ℝ} (hg0 : 0 ≤ g) (hg1 : g < 1) (h1 : mu ≤ 1) : 0 < cs g mu := by
  unfold cs
  have hb := base_pos hg0 hg1 h1
  have hn : 0 < 3 / 2 * (1 - g ^ 2) * (1 + mu ^ 2) := by
    have : 0 < 1 - g ^ 2 := by nlinarith
    positivity
  exact div_pos hn (mul_pos (by positivity) (Real.rpow_pos_of_pos hb _))

theorem cs_mono {g x y : ℝ} (hg0 : 0 < g) (hg1 : g < 1) (hx : 0 ≤ x) (h : x ≤ y) (hy : y ≤ 1) :
    cs g x ≤ cs g y := by
  unfold cs
  have hbx := base_pos hg0.le hg1 (by linarith : x ≤ 1)
  have hby := base_pos hg0.le hg1 hy
  have hle : 1 + g ^ 2 - 2 * g * y ≤ 1 + g ^ 2 - 2 * g * x := by nlinarith
  have hp : (1 + g ^ 2 - 2 * g * y) ^ (3 / 2 : ℝ) ≤ (1 + g ^ 2 - 2 * g * x) ^ (3 / 2 : ℝ) :=
    Real.rpow_le_rpow hby.le hle (by norm_num)
  have hpy : 0 < (1 + g ^ 2 - 2 * g * y) ^ (3 / 2 : ℝ) := Real.rpow_pos_of_pos hby _
  have hk : 0 < 1 - g ^ 2 := by nlinarith
  have hnum : 3 / 2 * (1 - g ^ 2) * (1 + x ^ 2) ≤ 3 / 2 * (1 - g ^ 2) * (1 + y ^ 2) := by
    have : x ^ 2 ≤ y ^ 2 := by nlinarith
    nlinarith
  have hd : (2 + g ^ 2) * (1 + g ^ 2 - 2 * g * y) ^ (3 / 2 : ℝ) ≤
      (2 + g ^ 2) * (1 + g ^ 2 - 2 * g * x) ^ (3 / 2 : ℝ) :=
    mul_le_mul_of_nonneg_left hp (by positivity)
  calc 3 / 2 * (1 - g ^ 2) * (1 + x ^ 2) / ((2 + g ^ 2) * (1 + g ^ 2 - 2 * g * x) ^ (3 / 2 : ℝ))
      ≤ 3 / 2 * (1 - g ^ 2) * (1 + x ^ 2) / ((2 + g ^ 2) * (1 + g ^ 2 - 2 * g * y) ^ (3 / 2 : ℝ)) :=
        div_le_div_of_nonneg_left (by positivity) (by positivity) hd
    _ ≤ 3 / 2 * (1 - g ^ 2) * (1 + y ^ 2) / ((2 + g ^ 2) * (1 + g ^ 2 - 2 * g * y) ^ (3 / 2 : ℝ)) :=
        div_le_div_of_nonneg_right hnum (by positivity)

/-- The sun let through an optical depth `τ`. -/
noncomputable def through (tau : ℝ) : ℝ := exp (-tau)

theorem through_bounds {tau : ℝ} (h : 0 ≤ tau) : 0 < through tau ∧ through tau ≤ 1 := by
  unfold through
  refine ⟨exp_pos _, ?_⟩
  calc exp (-tau) ≤ exp 0 := Real.exp_le_exp.mpr (by linarith)
    _ = 1 := Real.exp_zero

theorem through_anti {a b : ℝ} (h : a ≤ b) : through b ≤ through a := by
  unfold through
  exact Real.exp_le_exp.mpr (by linarith)

theorem warms {er eb m : ℝ} (he : er ≤ eb) (hm : 0 ≤ m) : through (eb * m) ≤ through (er * m) :=
  through_anti (mul_le_mul_of_nonneg_right he hm)

theorem dusk_le_one {g e mu : ℝ} (hg : 0 < g) (he : 0 ≤ e) (h : mu ≤ 1) :
    through (e * airmass g mu) / through (e * airmass g 1) ≤ 1 := by
  have hpos : 0 < through (e * airmass g 1) := exp_pos _
  rw [div_le_one hpos]
  exact through_anti (mul_le_mul_of_nonneg_left (airmass_anti hg h) he)

end

end AirScatter
