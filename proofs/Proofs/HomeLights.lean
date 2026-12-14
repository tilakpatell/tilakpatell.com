module

public import Mathlib

/-!
# A room's light eased through a door, proved

A home station's rooms each have a grade of their own (how strong the roof's key, the fill and
the ambient are there, the exposure, the haze: `src/components/universe/places/homeLights.js`).
Going through a door the grade you stand in is a mix of the two rooms', by the next room's
*share*: with `u` metres from you to the door's opening and `R` the ease's reach (`DOOR`, 3 m),

  `share u R = (1 − smoothstep(u / R)) / 2`   (`doorShare`),

and what is drawn is `mix a b s = a · (1 − s) + b · s` (`gradeAt`), `a` your room's value and
`b` the next room's. Over the reals, for `R > 0`:

* `share_bounds`: the next room never has less than nothing nor more than half;
* `share_door`: in the doorway (`u = 0`) it has exactly half;
* `share_far`: `R` away and beyond it has nothing: the room's grade is its own;
* `share_anti`: it never grows as you walk away from the door;
* `share_lipschitz`: it changes by at most `3 / (4R)` a metre, so no step of yours is a step of
  the light;
* `mix_between`: the mixed value lies between the two rooms';
* `mix_door`: in the doorway the mix is the same whichever room you count as yours, so the
  grade does not jump as you cross (the half-way value, `mix_half`);
* `mix_far`: `R` from any door, the mix is your room's own value;
* `mix_lipschitz`: a value mixed moves at most `3 |b − a| / (4R)` a metre.

And for the pool (`pickLamps`): a lamp's light is `fade g = smoothstep(g / band)` of the gap
`g` between it and the first lamp left out, so

* `fade_edge`, `fade_bounds`, `fade_mono`: a lamp level with the first one left out gives no
  light, so a lamp is never seen to leave the pool; its light is in [0, 1] and never falls as it
  comes nearer.

And for a lamp that pulses or answers a flag (`pulseOf`, `waveOf`, `lampNow`): its strength's
factor is `pulse d w = 1 + d · w`, `d` its depth in [0, 1] and `w` its wave, so

* `flicker_abs_le`: the flicker's wave, three sines out of step over their amplitudes' sum,
  stays in [−1, 1] (as a sine does);
* `pulse_bounds`, `pulse_nonneg`, `pulse_calm`: the factor is within `1 ± d`, never below
  nothing, and 1 with no wave (less motion asked for: the lamp at its mean);
* `shine_bounds`: the light it gives, its strength mixed by its flag (`mix`, `s` in [0, 1]) times
  its pulse and its path's `k` in [0, 1], is never below nothing nor past the larger of its two
  strengths times `1 + d`.
-/

namespace HomeLights

public section

/-- A value held to [0, 1]. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max le_rfl (min_le_min le_rfl h)

theorem clamp01_of_nonpos {x : ℝ} (h : x ≤ 0) : clamp01 x = 0 := by
  unfold clamp01
  rw [min_eq_right (by linarith), max_eq_left h]

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h, max_eq_right zero_le_one]

/-- A clamp never pulls two values further apart. -/
theorem clamp01_lipschitz (x y : ℝ) : |clamp01 x - clamp01 y| ≤ |x - y| := by
  unfold clamp01
  rcases le_total x y with h | h
  · have h1 : max 0 (min 1 x) ≤ max 0 (min 1 y) := max_le_max le_rfl (min_le_min le_rfl h)
    rw [abs_of_nonpos (by linarith), abs_of_nonpos (by linarith)]
    rcases le_total 1 y with hy | hy <;> rcases le_total 1 x with hx | hx <;>
      rcases le_total 0 x with hx0 | hx0 <;> rcases le_total 0 y with hy0 | hy0 <;>
      simp only [min_eq_left, min_eq_right, max_eq_left, max_eq_right, hx, hy, hx0, hy0,
        zero_le_one] <;> linarith
  · have h1 : max 0 (min 1 y) ≤ max 0 (min 1 x) := max_le_max le_rfl (min_le_min le_rfl h)
    rw [abs_of_nonneg (by linarith), abs_of_nonneg (by linarith)]
    rcases le_total 1 y with hy | hy <;> rcases le_total 1 x with hx | hx <;>
      rcases le_total 0 x with hx0 | hx0 <;> rcases le_total 0 y with hy0 | hy0 <;>
      simp only [min_eq_left, min_eq_right, max_eq_left, max_eq_right, hx, hy, hx0, hy0,
        zero_le_one] <;> linarith

/-- The cubic of `smoothstep`, on a value already in [0, 1]. -/
def ease (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem ease_bounds {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ ease t ∧ ease t ≤ 1 := by
  unfold ease
  constructor
  · have : 0 ≤ 3 - 2 * t := by linarith
    positivity
  · nlinarith [mul_nonneg h0 h0, mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1),
      mul_nonneg (mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1))
        (by linarith : (0 : ℝ) ≤ 1 + 2 * t)]

theorem ease_mono {t u : ℝ} (h0 : 0 ≤ t) (htu : t ≤ u) (h1 : u ≤ 1) : ease t ≤ ease u := by
  unfold ease
  have hu0 : 0 ≤ u := h0.trans htu
  have ht1 : t ≤ 1 := htu.trans h1
  nlinarith [mul_nonneg (sub_nonneg.mpr htu) (mul_nonneg h0 (sub_nonneg.mpr h1)),
    mul_nonneg (sub_nonneg.mpr htu) (mul_nonneg hu0 (sub_nonneg.mpr ht1)),
    mul_nonneg (sub_nonneg.mpr htu) (mul_nonneg h0 (sub_nonneg.mpr ht1)),
    mul_nonneg (sub_nonneg.mpr htu) (mul_nonneg hu0 (sub_nonneg.mpr h1)),
    mul_nonneg (sub_nonneg.mpr htu) (sq_nonneg (u - t))]

/-- On [0, 1] the cubic moves no more than three halves of what moves it. -/
theorem ease_lipschitz {t u : ℝ} (h0 : 0 ≤ t) (htu : t ≤ u) (h1 : u ≤ 1) :
    ease u - ease t ≤ 3 / 2 * (u - t) := by
  unfold ease
  have hu0 : 0 ≤ u := h0.trans htu
  have ht1 : t ≤ 1 := htu.trans h1
  -- ease u − ease t = (u − t) · (3(u + t) − 2(u² + ut + t²)), and the bracket is at most 3/2
  have key : 3 * (u + t) - 2 * (u * u + u * t + t * t) ≤ 3 / 2 := by
    nlinarith [sq_nonneg (u + t - 1), sq_nonneg (u - t)]
  have : u * u * (3 - 2 * u) - t * t * (3 - 2 * t)
      = (u - t) * (3 * (u + t) - 2 * (u * u + u * t + t * t)) := by ring
  rw [this]
  calc (u - t) * (3 * (u + t) - 2 * (u * u + u * t + t * t))
      ≤ (u - t) * (3 / 2) := mul_le_mul_of_nonneg_left key (sub_nonneg.mpr htu)
    _ = 3 / 2 * (u - t) := by ring

/-- `smooth` in `homeLights.js`: the clamp, then the cubic. -/
def smooth (t : ℝ) : ℝ := ease (clamp01 t)

theorem smooth_bounds (t : ℝ) : 0 ≤ smooth t ∧ smooth t ≤ 1 :=
  ease_bounds (clamp01_nonneg t) (clamp01_le_one t)

theorem smooth_mono {t u : ℝ} (h : t ≤ u) : smooth t ≤ smooth u :=
  ease_mono (clamp01_nonneg t) (clamp01_mono h) (clamp01_le_one u)

theorem smooth_of_nonpos {t : ℝ} (h : t ≤ 0) : smooth t = 0 := by
  unfold smooth
  rw [clamp01_of_nonpos h]
  unfold ease
  ring

theorem smooth_of_one_le {t : ℝ} (h : 1 ≤ t) : smooth t = 1 := by
  unfold smooth
  rw [clamp01_of_one_le h]
  unfold ease
  ring

theorem smooth_lipschitz {t u : ℝ} (h : t ≤ u) : smooth u - smooth t ≤ 3 / 2 * (u - t) := by
  unfold smooth
  have hc := clamp01_mono h
  have h1 := ease_lipschitz (clamp01_nonneg t) hc (clamp01_le_one u)
  have h2 : clamp01 u - clamp01 t ≤ u - t := by
    have := clamp01_lipschitz u t
    rw [abs_of_nonneg (sub_nonneg.mpr hc), abs_of_nonneg (sub_nonneg.mpr h)] at this
    exact this
  linarith

/-! ## The next room's share (`doorShare`) -/

/-- The next room's share of the light, `u` metres from the door between you. -/
noncomputable def share (u R : ℝ) : ℝ := (1 - smooth (u / R)) / 2

theorem share_bounds (u R : ℝ) : 0 ≤ share u R ∧ share u R ≤ 1 / 2 := by
  unfold share
  obtain ⟨h0, h1⟩ := smooth_bounds (u / R)
  constructor <;> linarith

theorem share_door (R : ℝ) : share 0 R = 1 / 2 := by
  unfold share
  rw [zero_div, smooth_of_nonpos le_rfl]
  ring

theorem share_far {u R : ℝ} (hR : 0 < R) (h : R ≤ u) : share u R = 0 := by
  unfold share
  rw [smooth_of_one_le ((one_le_div hR).mpr h)]
  ring

theorem share_anti {u v R : ℝ} (hR : 0 < R) (h : u ≤ v) : share v R ≤ share u R := by
  unfold share
  have := smooth_mono (div_le_div_of_nonneg_right h hR.le)
  linarith

/-- The share changes by at most `3 / (4R)` a metre. -/
theorem share_lipschitz {u v R : ℝ} (hR : 0 < R) (h : u ≤ v) :
    share u R - share v R ≤ 3 / (4 * R) * (v - u) := by
  unfold share
  have hdiv : u / R ≤ v / R := div_le_div_of_nonneg_right h hR.le
  have hs := smooth_lipschitz hdiv
  have e : 3 / (4 * R) * (v - u) = 3 / 4 * (v / R - u / R) := by
    field_simp
  rw [e]
  linarith

/-! ## A value mixed between two rooms (`gradeAt`) -/

/-- Your room's value `a`, the next room's `b`, and its share `s`. -/
def mix (a b s : ℝ) : ℝ := a * (1 - s) + b * s

theorem mix_between {a b s : ℝ} (hab : a ≤ b) (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    a ≤ mix a b s ∧ mix a b s ≤ b := by
  unfold mix
  constructor <;> nlinarith [mul_nonneg (sub_nonneg.mpr hab) h0,
    mul_nonneg (sub_nonneg.mpr hab) (sub_nonneg.mpr h1)]

/-- Half each: the same whichever room is counted as yours. -/
theorem mix_half (a b : ℝ) : mix a b (1 / 2) = mix b a (1 / 2) := by
  unfold mix
  ring

/-- In the doorway the grade is the same from either side: nothing jumps as you cross. -/
theorem mix_door (a b R : ℝ) : mix a b (share 0 R) = mix b a (share 0 R) := by
  rw [share_door]
  exact mix_half a b

/-- `R` from the door and beyond, the room's own value. -/
theorem mix_far {a b u R : ℝ} (hR : 0 < R) (h : R ≤ u) : mix a b (share u R) = a := by
  rw [share_far hR h]
  unfold mix
  ring

/-- A mixed value moves at most `3 |b − a| / (4R)` a metre. -/
theorem mix_lipschitz {a b u v R : ℝ} (hR : 0 < R) (h : u ≤ v) :
    |mix a b (share u R) - mix a b (share v R)| ≤ |b - a| * (3 / (4 * R) * (v - u)) := by
  have e : mix a b (share u R) - mix a b (share v R) = (b - a) * (share u R - share v R) := by
    unfold mix
    ring
  rw [e, abs_mul]
  have h0 : 0 ≤ share u R - share v R := sub_nonneg.mpr (share_anti hR h)
  rw [abs_of_nonneg h0]
  exact mul_le_mul_of_nonneg_left (share_lipschitz hR h) (abs_nonneg _)

/-! ## A lamp leaving the pool (`pickLamps`) -/

/-- A lamp's share of its light, `g` metres nearer than the first lamp left out. -/
noncomputable def fade (g band : ℝ) : ℝ := smooth (g / band)

theorem fade_edge (band : ℝ) : fade 0 band = 0 := by
  unfold fade
  rw [zero_div]
  exact smooth_of_nonpos le_rfl

theorem fade_bounds (g band : ℝ) : 0 ≤ fade g band ∧ fade g band ≤ 1 := smooth_bounds _

theorem fade_mono {g h band : ℝ} (hb : 0 < band) (hgh : g ≤ h) : fade g band ≤ fade h band :=
  smooth_mono (div_le_div_of_nonneg_right hgh hb.le)

theorem fade_full {g band : ℝ} (hb : 0 < band) (h : band ≤ g) : fade g band = 1 :=
  smooth_of_one_le ((one_le_div hb).mpr h)

/-! ## A lamp that pulses or answers a flag (`pulseOf`, `lampNow`) -/

/-- The flicker's wave at `x` radians: three sines out of step, over their amplitudes' sum. -/
noncomputable def flicker (x : ℝ) : ℝ :=
  (Real.sin x + 0.6 * Real.sin (2.71 * x + 1.3) + 0.35 * Real.sin (6.13 * x + 2.1)) / 1.95

theorem flicker_abs_le (x : ℝ) : |flicker x| ≤ 1 := by
  unfold flicker
  have a1 := Real.neg_one_le_sin x
  have a2 := Real.sin_le_one x
  have b1 := Real.neg_one_le_sin (2.71 * x + 1.3)
  have b2 := Real.sin_le_one (2.71 * x + 1.3)
  have c1 := Real.neg_one_le_sin (6.13 * x + 2.1)
  have c2 := Real.sin_le_one (6.13 * x + 2.1)
  rw [abs_le]
  constructor
  · rw [le_div_iff₀ (by norm_num)]
    linarith
  · rw [div_le_iff₀ (by norm_num)]
    linarith

/-- A pulse's factor on a lamp's strength: depth `d`, wave `w`. -/
def pulse (d w : ℝ) : ℝ := 1 + d * w

theorem pulse_calm (d : ℝ) : pulse d 0 = 1 := by
  unfold pulse
  ring

theorem pulse_bounds {d w : ℝ} (hd : 0 ≤ d) (hw : |w| ≤ 1) :
    1 - d ≤ pulse d w ∧ pulse d w ≤ 1 + d := by
  unfold pulse
  obtain ⟨h1, h2⟩ := abs_le.mp hw
  constructor <;> nlinarith

theorem pulse_nonneg {d w : ℝ} (hd : 0 ≤ d) (hd1 : d ≤ 1) (hw : |w| ≤ 1) : 0 ≤ pulse d w := by
  linarith [(pulse_bounds hd hw).1]

/-- The light a lamp gives: its strength mixed from `off` to `on` by its flag, times its pulse and
its path's `k`. -/
def shine (off on s d w k : ℝ) : ℝ := mix off on s * pulse d w * k

theorem shine_bounds {off on s d w k : ℝ} (hoff : 0 ≤ off) (hon : 0 ≤ on) (hs0 : 0 ≤ s)
    (hs1 : s ≤ 1) (hd : 0 ≤ d) (hd1 : d ≤ 1) (hw : |w| ≤ 1) (hk0 : 0 ≤ k) (hk1 : k ≤ 1) :
    0 ≤ shine off on s d w k ∧ shine off on s d w k ≤ max off on * (1 + d) := by
  unfold shine
  have hm0 : 0 ≤ mix off on s := by
    unfold mix
    nlinarith
  have hm1 : mix off on s ≤ max off on := by
    unfold mix
    have := le_max_left off on
    have := le_max_right off on
    nlinarith
  have hp0 := pulse_nonneg hd hd1 hw
  have hp1 := (pulse_bounds hd hw).2
  constructor
  · exact mul_nonneg (mul_nonneg hm0 hp0) hk0
  · calc mix off on s * pulse d w * k ≤ mix off on s * pulse d w * 1 :=
          mul_le_mul_of_nonneg_left hk1 (mul_nonneg hm0 hp0)
      _ = mix off on s * pulse d w := mul_one _
      _ ≤ max off on * (1 + d) := mul_le_mul hm1 hp1 hp0 (le_trans hoff (le_max_left _ _))

end

end HomeLights
