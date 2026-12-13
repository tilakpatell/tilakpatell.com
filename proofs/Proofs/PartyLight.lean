module

public import Mathlib

/-!
# The party's light in the air and its near field, proved

Dickansh's world, the party at Granby Ct (`src/components/dickansh/partylight.js`, whose
constants `src/components/dickansh/herobeams.js`'s and `herofx.js`'s shaders take). Stated over
the reals with their constants as variables, and proved:

* `smooth_bounds`, `smooth_mono`, `smooth_of_le`, `smooth_of_ge`: GLSL's `smoothstep` lies in
  `[0, 1]`, never falls, is nothing at or below its start and all of it at or past its end;
* `haze_pos`, `haze_le_one`, `haze_anti`: the share of a beam's light the air leaves it,
  `exp (−k · d)`, is more than nothing, at most all of it, and only less the further the eye;
* `haze_gt_half`, `haze_lt_three_fifths`, `overview_haze`: with `k · d` under `log 2` more than
  half is left, and with `k · d` at least `0.54` under three fifths; so from the overview, 60 m
  off at `HAZE` 0.009, a beam keeps between a half and three fifths of its light;
* `fall_bounds`, `fall_lamp`, `fall_end`, `fall_anti`: down a cone `len` long, what's left,
  `(1 − smoothstep 0 len u)²`, lies in `[0, 1]`, is all of it at the lamp, none at the end, and
  only less further down;
* `lamp_bounds`: the lamp's hot spot, `1 + L · exp (−0.35 u)`, lies between 1 and `1 + L`;
* `keep_bounds`, `keep_mono`, `keep_near`, `keep_far`: the share of the points drawn,
  `smoothstep from thin d ²`, lies in `[0, 1]`, never falls with depth, is none at `from` or
  nearer and all of them at `thin` or further;
* `fade_bounds`, `fade_mono`: how faint those drawn are, a product of two smoothsteps, lies in
  `[0, 1]` and never falls with depth;
* `size_le_cap`, `size_nonneg`: a point's size, `min (min most (px · nearMax)) (max 0 v)`, is
  never over its cap, so never over `most` pixels nor `nearMax` of the screen, and never less
  than none.

The clamp and `smoothstep`'s cubic are this file's own copies, as a `module`'s bodies are its
own file's.
-/

namespace PartyLight

public section

/-! ## The clamp, the cubic and `smoothstep` -/

/-- `Math.min(1, Math.max(0, x))`, GLSL's `clamp(x, 0.0, 1.0)`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

theorem clamp01_of_nonpos {x : ℝ} (h : x ≤ 0) : clamp01 x = 0 := by
  unfold clamp01
  rw [min_eq_right (by linarith), max_eq_left h]

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h, max_eq_right zero_le_one]

/-- `smoothstep`'s cubic. -/
def ease (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem ease_bounds {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ ease t ∧ ease t ≤ 1 := by
  unfold ease
  constructor
  · exact mul_nonneg (mul_nonneg h0 h0) (by linarith)
  · have h2 : (0 : ℝ) ≤ 1 + 2 * t := by linarith
    nlinarith [mul_nonneg (mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1)) h2]

theorem ease_mono {t u : ℝ} (h0 : 0 ≤ t) (htu : t ≤ u) (h1 : u ≤ 1) : ease t ≤ ease u := by
  unfold ease
  have hd : 0 ≤ u - t := sub_nonneg.mpr htu
  have hu0 : 0 ≤ u := le_trans h0 htu
  have hf : 0 ≤ 3 * (u + t) - 2 * (u * u + u * t + t * t) := by nlinarith
  nlinarith [mul_nonneg hd hf]

theorem ease_zero : ease 0 = 0 := by norm_num [ease]

theorem ease_one : ease 1 = 1 := by norm_num [ease]

/-- GLSL's `smoothstep(a, b, x)`, for `a < b`. -/
noncomputable def smooth (a b x : ℝ) : ℝ := ease (clamp01 ((x - a) / (b - a)))

theorem smooth_bounds (a b x : ℝ) : 0 ≤ smooth a b x ∧ smooth a b x ≤ 1 :=
  ease_bounds (clamp01_nonneg _) (clamp01_le_one _)

theorem smooth_mono {a b x y : ℝ} (hab : a < b) (hxy : x ≤ y) : smooth a b x ≤ smooth a b y :=
  ease_mono (clamp01_nonneg _)
    (clamp01_mono (div_le_div_of_nonneg_right (by linarith) (by linarith)))
    (clamp01_le_one _)

theorem smooth_of_le {a b x : ℝ} (hab : a < b) (hx : x ≤ a) : smooth a b x = 0 := by
  rw [smooth, clamp01_of_nonpos (div_nonpos_of_nonpos_of_nonneg (by linarith) (by linarith)),
    ease_zero]

theorem smooth_of_ge {a b x : ℝ} (hab : a < b) (hx : b ≤ x) : smooth a b x = 1 := by
  rw [smooth, clamp01_of_one_le ((one_le_div (by linarith)).mpr (by linarith)), ease_one]

/-! ## The haze (`haze`, the beams' `HAZE`) -/

/-- The share of a beam's light left `d` metres from the eye: `exp (−k · d)`. -/
noncomputable def haze (k d : ℝ) : ℝ := Real.exp (-(k * d))

theorem haze_pos (k d : ℝ) : 0 < haze k d := Real.exp_pos _

theorem haze_le_one {k d : ℝ} (hk : 0 ≤ k) (hd : 0 ≤ d) : haze k d ≤ 1 :=
  Real.exp_le_one_iff.mpr (by nlinarith)

/-- The further the eye, the less of the beam is left. -/
theorem haze_anti {k d e : ℝ} (hk : 0 ≤ k) (hde : d ≤ e) : haze k e ≤ haze k d :=
  Real.exp_le_exp.mpr (by nlinarith)

/-- With `k · d` under `log 2`, more than half is left. -/
theorem haze_gt_half {k d : ℝ} (h : k * d < Real.log 2) : 1 / 2 < haze k d := by
  have h2 : (1 : ℝ) / 2 = Real.exp (-Real.log 2) := by
    rw [Real.exp_neg, Real.exp_log two_pos, one_div]
  rw [h2, haze]
  exact Real.exp_lt_exp.mpr (by linarith)

/-- With `k · d` at least `0.54`, under three fifths is left. -/
theorem haze_lt_three_fifths {k d : ℝ} (h : 0.54 ≤ k * d) : haze k d < 3 / 5 := by
  have hq := Real.quadratic_le_exp_of_nonneg (show (0 : ℝ) ≤ 0.54 by norm_num)
  have hm : Real.exp 0.54 ≤ Real.exp (k * d) := Real.exp_le_exp.mpr h
  have hp : 0 < Real.exp (k * d) := Real.exp_pos _
  rw [haze, Real.exp_neg, inv_lt_comm₀ hp (by norm_num)]
  nlinarith

/-- From the overview, 60 m off at `HAZE` 0.009, a beam keeps between a half and three fifths of
its light. -/
theorem overview_haze : 1 / 2 < haze 0.009 60 ∧ haze 0.009 60 < 3 / 5 := by
  constructor
  · apply haze_gt_half
    have := Real.log_two_gt_d9
    norm_num at this ⊢
    linarith
  · exact haze_lt_three_fifths (by norm_num)

/-! ## Down the beam (`beamFall`, `beamLamp`) -/

/-- What's left `u` metres down a cone `len` long. -/
noncomputable def fall (len u : ℝ) : ℝ := (1 - smooth 0 len u) ^ 2

theorem fall_bounds (len u : ℝ) : 0 ≤ fall len u ∧ fall len u ≤ 1 := by
  obtain ⟨s0, s1⟩ := smooth_bounds 0 len u
  unfold fall
  constructor
  · positivity
  · nlinarith

theorem fall_lamp {len : ℝ} (hl : 0 < len) : fall len 0 = 1 := by
  rw [fall, smooth_of_le hl (le_refl 0)]
  norm_num

theorem fall_end {len u : ℝ} (hl : 0 < len) (hu : len ≤ u) : fall len u = 0 := by
  rw [fall, smooth_of_ge hl hu]
  norm_num

/-- Further down, never more. -/
theorem fall_anti {len u v : ℝ} (hl : 0 < len) (huv : u ≤ v) : fall len v ≤ fall len u := by
  have hm := smooth_mono hl huv
  obtain ⟨_, s1⟩ := smooth_bounds 0 len v
  obtain ⟨t0, _⟩ := smooth_bounds 0 len u
  unfold fall
  have a : 0 ≤ 1 - smooth 0 len v := by linarith
  nlinarith

/-- The lamp's hot spot lies between all of the beam and `1 + L` of it. -/
theorem lamp_bounds {L u : ℝ} (hL : 0 ≤ L) (hu : 0 ≤ u) :
    1 ≤ 1 + L * Real.exp (-(0.35 * u)) ∧ 1 + L * Real.exp (-(0.35 * u)) ≤ 1 + L := by
  have e0 := Real.exp_pos (-(0.35 * u))
  have e1 : Real.exp (-(0.35 * u)) ≤ 1 := Real.exp_le_one_iff.mpr (by nlinarith)
  constructor <;> nlinarith

/-! ## The near field (`keepShare`, `nearFade`, `pointSize`) -/

/-- The share of a system's points drawn `d` metres from the eye. -/
noncomputable def keep (fr thin d : ℝ) : ℝ := smooth fr thin d ^ 2

theorem keep_bounds (fr thin d : ℝ) : 0 ≤ keep fr thin d ∧ keep fr thin d ≤ 1 := by
  obtain ⟨s0, s1⟩ := smooth_bounds fr thin d
  unfold keep
  constructor
  · positivity
  · nlinarith

theorem keep_mono {fr thin d e : ℝ} (h : fr < thin) (hde : d ≤ e) :
    keep fr thin d ≤ keep fr thin e := by
  have hm := smooth_mono h hde
  obtain ⟨s0, _⟩ := smooth_bounds fr thin d
  unfold keep
  nlinarith

theorem keep_near {fr thin d : ℝ} (h : fr < thin) (hd : d ≤ fr) : keep fr thin d = 0 := by
  rw [keep, smooth_of_le h hd]
  norm_num

theorem keep_far {fr thin d : ℝ} (h : fr < thin) (hd : thin ≤ d) : keep fr thin d = 1 := by
  rw [keep, smooth_of_ge h hd]
  norm_num

/-- How faint the points drawn `d` metres off are: gone by `b`, and from `0.55` up to whole
between `b` and `thin`. -/
noncomputable def fade (a b thin d : ℝ) : ℝ := smooth a b d * (0.55 + 0.45 * smooth b thin d)

theorem fade_bounds (a b thin d : ℝ) : 0 ≤ fade a b thin d ∧ fade a b thin d ≤ 1 := by
  obtain ⟨s0, s1⟩ := smooth_bounds a b d
  obtain ⟨t0, t1⟩ := smooth_bounds b thin d
  unfold fade
  constructor <;> nlinarith

theorem fade_mono {a b thin d e : ℝ} (hab : a < b) (hbt : b < thin) (hde : d ≤ e) :
    fade a b thin d ≤ fade a b thin e := by
  have m1 := smooth_mono hab hde
  have m2 := smooth_mono hbt hde
  obtain ⟨s0, _⟩ := smooth_bounds a b d
  obtain ⟨_, t1⟩ := smooth_bounds b thin d
  obtain ⟨u0, _⟩ := smooth_bounds b thin e
  unfold fade
  nlinarith [mul_le_mul m1 (show 0.55 + 0.45 * smooth b thin d ≤ 0.55 + 0.45 * smooth b thin e
    by linarith) (by linarith) (le_trans s0 m1)]

/-- A point's size in pixels: its own, held to nothing and to the cap. -/
noncomputable def size (most px nearMax v : ℝ) : ℝ := min (min most (px * nearMax)) (max 0 v)

theorem size_le_cap (most px nearMax v : ℝ) :
    size most px nearMax v ≤ most ∧ size most px nearMax v ≤ px * nearMax :=
  ⟨le_trans (min_le_left _ _) (min_le_left _ _), le_trans (min_le_left _ _) (min_le_right _ _)⟩

theorem size_nonneg {most px nearMax v : ℝ} (hm : 0 ≤ most) (hc : 0 ≤ px * nearMax) :
    0 ≤ size most px nearMax v :=
  le_min (le_min hm hc) (le_max_left _ _)

end

end PartyLight
