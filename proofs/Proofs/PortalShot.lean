module

public import Proofs.Sky

/-!
# The great portals' framing shot and haul, proved

The owner's ask (2026-12-09): at the Star Wars gate and the Curve Rift, see the whole portal, and
the ship go through it (`docs/superpowers/specs/2026-12-09-portal-crossings-design.md`).
`src/components/universe/portalShot.js`'s maths, stated over the reals with their constants as
variables, and proved:

* `fit_fits`, `fit_fits_wide`, `fit_fits_high`, `fit_tall`: standing `fit` from a mouth of radius
  `r`, its rim lies inside the view's narrower half-angle (`tan` of it `t`, the view `a` wide
  for 1 high) for any margin `m` of 1 or more, both across and up, and a tall screen stands
  further off than a wide one;
* `standOff_ge_fit`, `standOff_behind`, `standOff_parked`, `standOff_riding`, `standOff_step`:
  the camera is never nearer the portal than `fit`, always behind the ship (`back` past it),
  stops at `fit` once the ship is within `fit − back`, rides `back` behind it before, and never
  moves further than the ship did;
* `share_bounds`, `toward_between`, `toward_nearer`, `toward_step`: the haul's speed comes round
  toward the one it wants by a share `1 − e^(−dt / settle)` of the gap, which lies in `[0, 1)`;
  so it lands between where it was and the target, the gap only closes, and a step changes the
  speed by no more than the gap;
* `haul_out`, `haul_bounds`, `haul_mono`, `haul_middle`: the speed wanted is the glide out past
  the park, lies between the dip and the dive inside it, only rises the nearer the middle, and is
  the dive at the middle;
* `step_never_past`, `step_there`: a step of `min (v dt) d` never takes the ship past the middle,
  and lands it there when it would reach it;
* `turn_le`, `turn_closes`: the camera's bearing round the Rift turns at most `rate · dt` a step,
  and closes a gap within that whole.

`portalShot.js`'s `ease` is GLSL's `smoothstep`'s cubic and its clamp is
`Math.min(1, Math.max(0, x))`: this file's own copies of `Sky.ease` and `Sky.clamp01`, whose bodies
are their own file's.
-/

open Real

namespace PortalShot

public section

/-! ## Standing back far enough (`fitDistance`) -/

/-- How far from a round mouth of radius `r` the camera stands, the view's vertical half-angle's
tangent `t`, `a` wide for 1 high, with margin `m`: `r m / (t min(1, a))`. -/
noncomputable def fit (r m t a : ℝ) : ℝ := r * m / (t * min 1 a)

theorem fit_pos {r m t a : ℝ} (hr : 0 < r) (hm : 1 ≤ m) (ht : 0 < t) (ha : 0 < a) :
    0 < fit r m t a := by
  unfold fit
  have : 0 < min 1 a := lt_min one_pos ha
  positivity

/-- The rim's tangent from the camera, `r / fit`, is within the narrower half-angle's. -/
theorem fit_fits {r m t a : ℝ} (hr : 0 < r) (hm : 1 ≤ m) (ht : 0 < t) (ha : 0 < a) :
    r / fit r m t a ≤ t * min 1 a := by
  have hk : 0 < t * min 1 a := mul_pos ht (lt_min one_pos ha)
  have he : r / fit r m t a = t * min 1 a / m := by
    unfold fit
    field_simp
  rw [he, div_le_iff₀ (by linarith)]
  nlinarith

/-- …so across the view, whose half-angle's tangent is `t a`… -/
theorem fit_fits_wide {r m t a : ℝ} (hr : 0 < r) (hm : 1 ≤ m) (ht : 0 < t) (ha : 0 < a) :
    r / fit r m t a ≤ t * a :=
  (fit_fits hr hm ht ha).trans (mul_le_mul_of_nonneg_left (min_le_right _ _) ht.le)

/-- …and up it, whose is `t`. -/
theorem fit_fits_high {r m t a : ℝ} (hr : 0 < r) (hm : 1 ≤ m) (ht : 0 < t) (ha : 0 < a) :
    r / fit r m t a ≤ t := by
  have := (fit_fits hr hm ht ha).trans (mul_le_mul_of_nonneg_left (min_le_left 1 a) ht.le)
  simpa using this

/-- A tall screen (`a ≤ 1`) stands the camera further off than a square or wide one. -/
theorem fit_tall {r m t a : ℝ} (hr : 0 < r) (hm : 1 ≤ m) (ht : 0 < t) (ha : 0 < a)
    (h1 : a ≤ 1) : fit r m t 1 ≤ fit r m t a := by
  unfold fit
  rw [min_self, min_eq_right h1]
  apply div_le_div_of_nonneg_left (by positivity) (mul_pos ht ha)
  nlinarith

/-! ## Where it stands (`standOff`) -/

/-- How far from the portal the camera stands, the ship `d` from it: `max fit (d + back)`. -/
def standOff (f d back : ℝ) : ℝ := max f (d + back)

theorem standOff_ge_fit (f d back : ℝ) : f ≤ standOff f d back := le_max_left _ _

/-- Never in front of the ship: `back` behind it or more. -/
theorem standOff_behind (f d back : ℝ) : d + back ≤ standOff f d back := le_max_right _ _

/-- Within `fit − back` of the portal, the camera has stopped at `fit`. -/
theorem standOff_parked {f d back : ℝ} (h : d + back ≤ f) : standOff f d back = f :=
  max_eq_left h

/-- Further out, it rides `back` behind the ship. -/
theorem standOff_riding {f d back : ℝ} (h : f ≤ d + back) : standOff f d back = d + back :=
  max_eq_right h

/-- It never moves further than the ship did: no jump where it stops, nor anywhere else. -/
theorem standOff_step (f d e back : ℝ) : |standOff f d back - standOff f e back| ≤ |d - e| := by
  unfold standOff
  have h := abs_max_sub_max_le_max f (d + back) f (e + back)
  simp only [sub_self, abs_zero, add_sub_add_right_eq_sub] at h
  exact h.trans (max_le (abs_nonneg _) le_rfl)

/-! ## The haul's speed come round (`toward`) -/

/-- The share of the gap a step of `dt` closes, over `settle`: `1 − e^(−dt / settle)`. -/
noncomputable def share (dt settle : ℝ) : ℝ := 1 - exp (-(dt / settle))

theorem share_bounds {dt settle : ℝ} (hdt : 0 ≤ dt) (hs : 0 < settle) :
    0 ≤ share dt settle ∧ share dt settle < 1 := by
  unfold share
  have hq : 0 ≤ dt / settle := div_nonneg hdt hs.le
  constructor
  · have : exp (-(dt / settle)) ≤ 1 := Real.exp_le_one_iff.mpr (by linarith)
    linarith
  · have := exp_pos (-(dt / settle))
    linarith

/-- `v` come round toward `T` by a share `k` of the gap. -/
def toward (v T k : ℝ) : ℝ := v + (T - v) * k

theorem toward_between {v T k : ℝ} (h0 : 0 ≤ k) (h1 : k ≤ 1) :
    min v T ≤ toward v T k ∧ toward v T k ≤ max v T := by
  unfold toward
  rcases le_total v T with h | h
  · rw [min_eq_left h, max_eq_right h]
    constructor <;> nlinarith
  · rw [min_eq_right h, max_eq_left h]
    constructor <;> nlinarith

/-- The gap to the speed wanted only closes. -/
theorem toward_nearer {v T k : ℝ} (h0 : 0 ≤ k) (h1 : k ≤ 1) :
    |T - toward v T k| ≤ |T - v| := by
  have e : T - toward v T k = (1 - k) * (T - v) := by unfold toward; ring
  rw [e, abs_mul, abs_of_nonneg (by linarith : (0 : ℝ) ≤ 1 - k)]
  nlinarith [abs_nonneg (T - v)]

/-- A step changes the speed by no more than the gap: never a lurch past it. -/
theorem toward_step {v T k : ℝ} (h0 : 0 ≤ k) (h1 : k ≤ 1) :
    |toward v T k - v| ≤ |T - v| := by
  have e : toward v T k - v = k * (T - v) := by unfold toward; ring
  rw [e, abs_mul, abs_of_nonneg h0]
  nlinarith [abs_nonneg (T - v)]

/-! ## The speed wanted (`haulTarget`) -/

/-- `Math.min(1, Math.max(0, x))`, as `Sky.clamp01` is. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

/-- `smoothstep`'s cubic, as `Sky.ease` is. -/
def ease (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem ease_bounds {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ ease t ∧ ease t ≤ 1 := by
  unfold ease
  constructor
  · exact mul_nonneg (mul_nonneg h0 h0) (by linarith)
  · -- 1 − t²(3 − 2t) = (1 − t)²(1 + 2t)
    have h2 : (0 : ℝ) ≤ 1 + 2 * t := by linarith
    nlinarith [mul_nonneg (mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1)) h2]

theorem ease_mono {t u : ℝ} (h0 : 0 ≤ t) (htu : t ≤ u) (h1 : u ≤ 1) : ease t ≤ ease u := by
  unfold ease
  -- u²(3 − 2u) − t²(3 − 2t) = (u − t)(3(u + t) − 2(u² + ut + t²)), the second ≥ 0 on [0, 1]
  have hd : 0 ≤ u - t := sub_nonneg.mpr htu
  have hu0 : 0 ≤ u := le_trans h0 htu
  have hf : 0 ≤ 3 * (u + t) - 2 * (u * u + u * t + t * t) := by nlinarith
  nlinarith [mul_nonneg hd hf]

/-- The glide out past `park`; inside it, from `dip` at the park up to `dive` at the middle. -/
noncomputable def haul (park glide dip dive d : ℝ) : ℝ :=
  if park ≤ d then glide else dip + (dive - dip) * ease (clamp01 (1 - d / park))

theorem haul_out {park glide dip dive d : ℝ} (h : park ≤ d) :
    haul park glide dip dive d = glide := by
  unfold haul
  simp [h]

theorem haul_bounds {park glide dip dive d : ℝ} (h : d < park) (hd : dip ≤ dive) :
    dip ≤ haul park glide dip dive d ∧ haul park glide dip dive d ≤ dive := by
  unfold haul
  simp only [not_le.mpr h, ite_false]
  obtain ⟨e0, e1⟩ :=
    ease_bounds (clamp01_nonneg (1 - d / park)) (clamp01_le_one (1 - d / park))
  constructor <;> nlinarith

/-- Inside the park, the nearer the middle the faster it wants to go. -/
theorem haul_mono {park glide dip dive d e : ℝ} (hp : 0 < park) (hde : d ≤ e) (he : e < park)
    (hd : dip ≤ dive) : haul park glide dip dive e ≤ haul park glide dip dive d := by
  unfold haul
  simp only [not_le.mpr he, not_le.mpr (lt_of_le_of_lt hde he), ite_false]
  have hc : clamp01 (1 - e / park) ≤ clamp01 (1 - d / park) :=
    clamp01_mono (by have := div_le_div_of_nonneg_right hde hp.le; linarith)
  have := ease_mono (clamp01_nonneg _) hc (clamp01_le_one _)
  nlinarith

theorem haul_middle {park glide dip dive : ℝ} (hp : 0 < park) :
    haul park glide dip dive 0 = dive := by
  unfold haul
  simp only [not_le.mpr hp, ite_false, zero_div, sub_zero]
  norm_num [clamp01, ease]

/-! ## Into the middle -/

/-- A step of `min s d` (`s` the haul's speed times the frame's time, never below 0) never takes
the ship past the middle, nor back out… -/
theorem step_never_past {s d : ℝ} (hs : 0 ≤ s) (hd : 0 ≤ d) :
    0 ≤ d - min s d ∧ d - min s d ≤ d :=
  ⟨by linarith [min_le_right s d], by linarith [le_min hs hd]⟩

/-- …and lands it at the middle when the step would reach it. -/
theorem step_there {s d : ℝ} (h : d ≤ s) : d - min s d = 0 := by
  rw [min_eq_right h, sub_self]

/-! ## Round the Rift after the ship (`turnToward`) -/

/-- The bearing `b` turned toward a gap `g` (the short way round), at most `m` (`rate · dt`). -/
def turn (b g m : ℝ) : ℝ := b + max (-m) (min m g)

theorem turn_le {b g m : ℝ} (hm : 0 ≤ m) : |turn b g m - b| ≤ m := by
  unfold turn
  rw [add_sub_cancel_left, abs_le]
  constructor
  · exact le_max_left _ _
  · exact max_le (by linarith) (min_le_left _ _)

/-- A gap within the step is closed whole. -/
theorem turn_closes {b g m : ℝ} (hg : |g| ≤ m) : turn b g m = b + g := by
  unfold turn
  obtain ⟨h1, h2⟩ := abs_le.mp hg
  rw [min_eq_right h2, max_eq_right h1]

end

end PortalShot
