module

public import Mathlib

/-!
# The Central Finite Curve, proved

The Curve's rules (`src/components/curve/`), stated over the reals with their constants as
variables (`rules.js`'s `REACH` and `FLARE`, `travel.js`'s `PORTAL`, the wall's radius), and
proved:

* `smooth_bounds`, `smooth_mono`, `smooth_lip`: `rules.js`'s `smooth`, GLSL's `smoothstep` on
  0…1, lies in [0, 1], never falls, and moves no more than three halves of what moves it, so
  nothing it drives jumps between two frames;
* `near_bounds`, `near_far`, `near_wall`, `near_mono`: `nearness` lies in [0, 1], is nothing
  `reach` and more in from the wall, all of it at the wall and past it, and never falls as the
  ship closes;
* `flare_bounds`, `flare_start`, `flare_gone`, `flare_anti`: a flare lies in [0, 1], is whole as
  the ship meets the wall, gone by its time and never rises;
* `opening_bounds`, `opening_shut`, `opening_open`, `opening_meets`: `travel.js`'s
  `portalOpen` lies in [0, 1], starts shut, is opens by `open`, and where its opening hands over
  to its shutting at `held` the two agree, so a portal never jumps;
* `spiral_on_ball`: `bubbles.js`'s golden-spiral point is a unit long, whatever its angle, so a
  bubble lies on the wall.

This file keeps its own `clamp01` and `ease`, as `Proofs/Arrive.lean` does.
-/

namespace Curve

public section

/-- `Math.min(1, Math.max(0, v))`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

theorem clamp01_lip (x y : ℝ) : |clamp01 x - clamp01 y| ≤ |x - y| := by
  unfold clamp01
  rcases le_total x y with h | h
  · have h1 : max 0 (min 1 x) ≤ max 0 (min 1 y) := max_le_max (le_refl 0) (min_le_min (le_refl 1) h)
    rw [abs_of_nonpos (by linarith), abs_of_nonpos (by linarith)]
    have : max 0 (min 1 y) - max 0 (min 1 x) ≤ y - x := by
      rcases le_total y 0 with hy | hy
      · simp [min_eq_right (by linarith : y ≤ 1), min_eq_right (by linarith : x ≤ 1),
          max_eq_left hy, max_eq_left (by linarith : x ≤ 0)]
        linarith
      · rcases le_total x 0 with hx | hx
        · rw [max_eq_left (le_trans (min_le_right _ _) hx)]
          have : max 0 (min 1 y) ≤ y := max_le hy (min_le_right _ _)
          linarith
        · rw [max_eq_right (le_min zero_le_one hx), max_eq_right (le_min zero_le_one hy)]
          rcases le_total y 1 with hy1 | hy1
          · rw [min_eq_right hy1, min_eq_right (by linarith)]
          · rw [min_eq_left hy1]
            have : x ≤ y := h
            have := min_le_left 1 x
            have := min_le_right 1 x
            rcases le_total x 1 with hx1 | hx1
            · rw [min_eq_right hx1]; linarith
            · rw [min_eq_left hx1]; linarith
    linarith
  · have h1 : max 0 (min 1 y) ≤ max 0 (min 1 x) := max_le_max (le_refl 0) (min_le_min (le_refl 1) h)
    rw [abs_of_nonneg (by linarith), abs_of_nonneg (by linarith)]
    have : max 0 (min 1 x) - max 0 (min 1 y) ≤ x - y := by
      rcases le_total x 0 with hx | hx
      · simp [min_eq_right (by linarith : x ≤ 1), min_eq_right (by linarith : y ≤ 1),
          max_eq_left hx, max_eq_left (by linarith : y ≤ 0)]
        linarith
      · rcases le_total y 0 with hy | hy
        · rw [max_eq_left (le_trans (min_le_right _ _) hy)]
          have : max 0 (min 1 x) ≤ x := max_le hx (min_le_right _ _)
          linarith
        · rw [max_eq_right (le_min zero_le_one hy), max_eq_right (le_min zero_le_one hx)]
          rcases le_total x 1 with hx1 | hx1
          · rw [min_eq_right hx1, min_eq_right (by linarith)]
          · rw [min_eq_left hx1]
            rcases le_total y 1 with hy1 | hy1
            · rw [min_eq_right hy1]; linarith
            · rw [min_eq_left hy1]; linarith
    linarith

/-- The cubic of `smoothstep`, on t already in [0, 1]. -/
def ease (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem ease_bounds {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ ease t ∧ ease t ≤ 1 := by
  unfold ease
  constructor
  · exact mul_nonneg (mul_nonneg h0 h0) (by linarith)
  · nlinarith [mul_nonneg (mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1))
      (by linarith : (0 : ℝ) ≤ 1 + 2 * t)]

theorem ease_mono {t u : ℝ} (h0 : 0 ≤ t) (htu : t ≤ u) (h1 : u ≤ 1) : ease t ≤ ease u := by
  unfold ease
  have hd : 0 ≤ u - t := sub_nonneg.mpr htu
  have hu0 : 0 ≤ u := le_trans h0 htu
  nlinarith [mul_nonneg hd (mul_nonneg h0 (sub_nonneg.mpr h1)),
    mul_nonneg hd (mul_nonneg hu0 (sub_nonneg.mpr h1)), mul_nonneg hd (mul_nonneg h0 hu0),
    mul_nonneg hd (mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1)), mul_nonneg hd hd]

theorem ease_lip {t u : ℝ} (ht0 : 0 ≤ t) (ht1 : t ≤ 1) (hu0 : 0 ≤ u) (hu1 : u ≤ 1) :
    |ease t - ease u| ≤ 3 / 2 * |t - u| := by
  have key : ease t - ease u = (t - u) * (3 * (t + u) - 2 * (t * t + t * u + u * u)) := by
    unfold ease; ring
  have lo : 0 ≤ 3 * (t + u) - 2 * (t * t + t * u + u * u) := by
    nlinarith [mul_nonneg ht0 (sub_nonneg.mpr ht1), mul_nonneg hu0 (sub_nonneg.mpr hu1),
      mul_nonneg ht0 (sub_nonneg.mpr hu1), mul_nonneg hu0 (sub_nonneg.mpr ht1)]
  have hi : 3 * (t + u) - 2 * (t * t + t * u + u * u) ≤ 3 / 2 := by
    nlinarith [sq_nonneg (t + u - 1), sq_nonneg (t - u)]
  rw [key, abs_mul, abs_of_nonneg lo, mul_comm]
  exact mul_le_mul_of_nonneg_right hi (abs_nonneg _)

/-- `rules.js`'s `smooth(k)`: the cubic of `k` held to [0, 1]. -/
def smooth (k : ℝ) : ℝ := ease (clamp01 k)

theorem smooth_bounds (k : ℝ) : 0 ≤ smooth k ∧ smooth k ≤ 1 :=
  ease_bounds (clamp01_nonneg k) (clamp01_le_one k)

theorem smooth_mono {a b : ℝ} (h : a ≤ b) : smooth a ≤ smooth b :=
  ease_mono (clamp01_nonneg a) (clamp01_mono h) (clamp01_le_one b)

theorem smooth_lip (a b : ℝ) : |smooth a - smooth b| ≤ 3 / 2 * |a - b| :=
  le_trans (ease_lip (clamp01_nonneg a) (clamp01_le_one a) (clamp01_nonneg b) (clamp01_le_one b))
    (mul_le_mul_of_nonneg_left (clamp01_lip a b) (by norm_num))

theorem smooth_zero {k : ℝ} (h : k ≤ 0) : smooth k = 0 := by
  unfold smooth ease clamp01
  rw [min_eq_right (by linarith), max_eq_left h]; ring

theorem smooth_one {k : ℝ} (h : 1 ≤ k) : smooth k = 1 := by
  unfold smooth ease clamp01
  rw [min_eq_left h, max_eq_right zero_le_one]; ring

/-! ## The wall (`nearness`) and the flare (`flare`) -/

/-- `rules.js`'s `nearness(dist, edge, reach)`. -/
noncomputable def nearness (dist edge reach : ℝ) : ℝ := smooth ((dist - (edge - reach)) / reach)

theorem near_bounds (dist edge reach : ℝ) :
    0 ≤ nearness dist edge reach ∧ nearness dist edge reach ≤ 1 := smooth_bounds _

theorem near_far {dist edge reach : ℝ} (hr : 0 < reach) (h : dist ≤ edge - reach) :
    nearness dist edge reach = 0 :=
  smooth_zero (div_nonpos_of_nonpos_of_nonneg (by linarith) hr.le)

theorem near_wall {dist edge reach : ℝ} (hr : 0 < reach) (h : edge ≤ dist) :
    nearness dist edge reach = 1 :=
  smooth_one ((le_div_iff₀ hr).mpr (by linarith))

theorem near_mono {a b edge reach : ℝ} (hr : 0 < reach) (h : a ≤ b) :
    nearness a edge reach ≤ nearness b edge reach :=
  smooth_mono (div_le_div_of_nonneg_right (by linarith) hr.le)

/-- `rules.js`'s `flare(age, time)`. -/
noncomputable def flare (age time : ℝ) : ℝ := 1 - smooth (age / time)

theorem flare_bounds (age time : ℝ) : 0 ≤ flare age time ∧ flare age time ≤ 1 := by
  unfold flare
  have := smooth_bounds (age / time)
  constructor <;> linarith [this.1, this.2]

theorem flare_start (time : ℝ) : flare 0 time = 1 := by
  unfold flare; rw [zero_div, smooth_zero le_rfl]; ring

theorem flare_gone {age time : ℝ} (ht : 0 < time) (h : time ≤ age) : flare age time = 0 := by
  unfold flare; rw [smooth_one ((le_div_iff₀ ht).mpr (by linarith))]; ring

theorem flare_anti {a b time : ℝ} (ht : 0 < time) (h : a ≤ b) : flare b time ≤ flare a time := by
  unfold flare
  linarith [smooth_mono (div_le_div_of_nonneg_right h ht.le)]

/-! ## A portal (`portalOpen`) -/

/-- `travel.js`'s `portalOpen` before `held`: opening over `open` seconds. -/
noncomputable def opening (age opens : ℝ) : ℝ := smooth (age / opens)

/-- and after `held`: shutting over `shut` seconds. -/
noncomputable def shutting (age held shut : ℝ) : ℝ := 1 - smooth ((age - held) / shut)

theorem opening_bounds (age opens : ℝ) : 0 ≤ opening age opens ∧ opening age opens ≤ 1 :=
  smooth_bounds _

theorem shutting_bounds (age held shut : ℝ) :
    0 ≤ shutting age held shut ∧ shutting age held shut ≤ 1 := by
  unfold shutting
  have := smooth_bounds ((age - held) / shut)
  constructor <;> linarith [this.1, this.2]

theorem opening_shut (opens : ℝ) : opening 0 opens = 0 := by
  unfold opening; rw [zero_div, smooth_zero le_rfl]

theorem opening_open {age opens : ℝ} (ho : 0 < opens) (h : opens ≤ age) : opening age opens = 1 :=
  smooth_one ((le_div_iff₀ ho).mpr (by linarith))

/-- Held at least as long as it takes to opens, the opening and the shutting meet at `held`. -/
theorem opening_meets {opens held shut : ℝ} (ho : 0 < opens) (h : opens ≤ held) :
    opening held opens = shutting held held shut := by
  rw [opening_open ho h]
  unfold shutting
  rw [sub_self, zero_div, smooth_zero le_rfl]; ring

/-! ## The bubbles on the wall (`bubbles`) -/

/-- `bubbles.js`'s point at height `y` and angle `a`, a unit long whatever the angle. -/
theorem spiral_on_ball {y : ℝ} (h0 : -1 ≤ y) (h1 : y ≤ 1) (a : ℝ) :
    (Real.sqrt (1 - y ^ 2) * Real.cos a) ^ 2 + y ^ 2 + (Real.sqrt (1 - y ^ 2) * Real.sin a) ^ 2
      = 1 := by
  have hy : 0 ≤ 1 - y ^ 2 := by nlinarith
  have hs := Real.sq_sqrt hy
  have hc := Real.cos_sq_add_sin_sq a
  calc (Real.sqrt (1 - y ^ 2) * Real.cos a) ^ 2 + y ^ 2 + (Real.sqrt (1 - y ^ 2) * Real.sin a) ^ 2
      = Real.sqrt (1 - y ^ 2) ^ 2 * (Real.cos a ^ 2 + Real.sin a ^ 2) + y ^ 2 := by ring
    _ = 1 := by rw [hs, hc]; ring

end

end Curve
