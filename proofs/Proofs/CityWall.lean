module

public import Mathlib

/-!
# What a city wall sees, proved

`src/astra/city/lights.js`'s `wallView` (and `shade.js`'s `csWallView`, its GLSL twin) splits what
a vertical wall sees at height `z`, in a long canyon `W > 0` wide whose facing wall stands `H` high,
into the shares of sky, ground and facing wall. Each is half the difference of the sines of the
elevations that bound it; the sine of the elevation of a point `x` above the eye and `W` across is
`rise W x = x / hypot(W, x)`. Over the reals:

* `rise_eq_sin`: `rise` is the sine of `arctan (x / W)`, the elevation itself;
* `rise_strictMono`, `rise_abs_lt`: it rises strictly with `x`, and stays in (-1, 1);
* `sum_one`: sky, ground and facing wall sum to the whole view;
* `sky_mem`, `ground_mem`, `facing_mem`: each lies in [0, 1] (the first two in (0, 1)) wherever
  the facing wall stands (`H ≥ 0`);
* `sky_strictMono`: a wall sees strictly more sky the higher up it is;
* `facing_open`: on open ground (`H = 0`) there is no facing wall to see.
-/

namespace CityWall

public section

/-- The sine of the elevation of a point `x` above the eye (below, when negative) and `W` across:
`lights.js`'s `rise`, `x / Math.hypot(W, x)`. -/
noncomputable def rise (W x : ℝ) : ℝ := x / Real.sqrt (W ^ 2 + x ^ 2)

theorem rise_eq_sin {W : ℝ} (hW : 0 < W) (x : ℝ) :
    rise W x = Real.sin (Real.arctan (x / W)) := by
  rw [Real.sin_arctan, rise]
  have h1 : W ^ 2 + x ^ 2 = W ^ 2 * (1 + (x / W) ^ 2) := by
    field_simp
  have hpos : 0 < Real.sqrt (1 + (x / W) ^ 2) := Real.sqrt_pos.2 (by positivity)
  rw [h1, Real.sqrt_mul (sq_nonneg W), Real.sqrt_sq hW.le]
  field_simp

theorem rise_strictMono {W : ℝ} (hW : 0 < W) : StrictMono (rise W) := by
  intro a b hab
  rw [rise_eq_sin hW, rise_eq_sin hW]
  have mem : ∀ t : ℝ, Real.arctan t ∈ Set.Icc (-(Real.pi / 2)) (Real.pi / 2) := fun t ↦
    ⟨(Real.neg_pi_div_two_lt_arctan t).le, (Real.arctan_lt_pi_div_two t).le⟩
  exact Real.strictMonoOn_sin (mem _) (mem _)
    (Real.arctan_strictMono (div_lt_div_of_pos_right hab hW))

theorem rise_abs_lt {W : ℝ} (hW : 0 < W) (x : ℝ) : |rise W x| < 1 := by
  have hs : 0 < Real.sqrt (W ^ 2 + x ^ 2) := Real.sqrt_pos.2 (by positivity)
  rw [rise, abs_div, abs_of_pos hs, div_lt_one hs, Real.lt_sqrt (abs_nonneg x), sq_abs]
  nlinarith [sq_pos_of_pos hW]

/-- `wallView`'s `sky`: from the top of the facing wall to the zenith. -/
noncomputable def sky (z H W : ℝ) : ℝ := (1 - rise W (H - z)) / 2

/-- `wallView`'s `ground`: from the facing wall's foot down to the wall's own. -/
noncomputable def ground (z W : ℝ) : ℝ := (1 + rise W (-z)) / 2

/-- `wallView`'s `wall`: the facing wall, between its foot and its top. -/
noncomputable def facing (z H W : ℝ) : ℝ := (rise W (H - z) - rise W (-z)) / 2

theorem sum_one (z H W : ℝ) : sky z H W + ground z W + facing z H W = 1 := by
  unfold sky ground facing
  ring

theorem sky_mem {W : ℝ} (hW : 0 < W) (z H : ℝ) : 0 < sky z H W ∧ sky z H W < 1 := by
  have h := abs_lt.1 (rise_abs_lt hW (H - z))
  unfold sky
  constructor <;> linarith [h.1, h.2]

theorem ground_mem {W : ℝ} (hW : 0 < W) (z : ℝ) : 0 < ground z W ∧ ground z W < 1 := by
  have h := abs_lt.1 (rise_abs_lt hW (-z))
  unfold ground
  constructor <;> linarith [h.1, h.2]

theorem facing_mem {z H W : ℝ} (hW : 0 < W) (hH : 0 ≤ H) :
    0 ≤ facing z H W ∧ facing z H W ≤ 1 := by
  have mono := (rise_strictMono hW).monotone (show -z ≤ H - z by linarith)
  have a := abs_lt.1 (rise_abs_lt hW (H - z))
  have b := abs_lt.1 (rise_abs_lt hW (-z))
  unfold facing
  constructor <;> linarith [a.1, a.2, b.1, b.2]

theorem sky_strictMono {W : ℝ} (hW : 0 < W) (H : ℝ) : StrictMono (fun z ↦ sky z H W) := by
  intro a b hab
  have := rise_strictMono hW (show H - b < H - a by linarith)
  simp only [sky]
  linarith

theorem facing_open (z W : ℝ) : facing z 0 W = 0 := by
  unfold facing
  rw [zero_sub, sub_self, zero_div]

end

end CityWall
