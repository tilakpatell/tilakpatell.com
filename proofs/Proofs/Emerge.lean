module

public import Mathlib

/-!
# A crossing as one cutscene, proved

The owner's ask (2026-12-10): the ship through a great portal "the same like a cut scene", the
loading under it, the ship facing the right way in and out; and (2026-12-12) into the galaxy the
films' drop out of hyperspace in place of the flyover. The maths of `src/lib/emergeShot.js` (the
shot every page plays its ship out of its portal by), `src/components/hyperspace3d/crossing.js`'s
`chasePlace`, the gate's reversion (`src/components/hyperspace3d/reversion.js`), the map's gate flare
(`src/components/universe/emergeOut.js`'s `gateFlash`) and the takeover's blend
(`src/components/curve/emergeOut.js`), stated over the reals with their constants as variables, and
proved:

* `smoother_zero`, `smoother_one`, `smoother_bounds`, `smoother_mono`, `smoother_flip`: the shot's
  ease, `x³ (6x² − 15x + 10)`, runs from nothing to all of it over `[0, 1]`, only ever rises (its
  rate `30 x² (1 − x)²` is never below nothing), and is its own mirror;
* `swing_held`, `swing_done`, `yaw_start`, `yaw_end`, `yaw_nearer`, `pitch_end`, `pitch_above`,
  `dist_start`, `dist_end`, `dist_between`: the camera waits where the shot opens, ends on the chase
  view (no yaw, no pitch, one chase distance), comes only ever nearer dead behind, and never dips
  under the ship's level on the way (so it never cuts across it);
* `rush_start`, `rush_end`, `rush_between`, `rush_falls`: the ship comes out at its rush and eases
  only ever down to its cruise; `coast_start`, `coast_end`, `coast_bounds`, `coast_falls`: its
  throttle after, all of it as the pilot has it back, easing only ever down to none;
* `flare_start`, `flare_end`, `flare_bounds`, `flare_falls`: the gate's mouth flares whole as the
  ship comes out, and only ever dies down;
* `blend_start`, `blend_end`, `blend_between`, `blend_lip`: a camera taken mid-swing blends from the
  swing to the chase view, between the two all the way, never faster than the ease's rate allows;
* `chase_turn`, `chase_below`, `chase_ahead`: the chase camera's tilt only turns the ship's place
  round the point it looks at (its distance from it kept), and puts the ship below the middle and
  in front of the camera;
* `bump_zero`, `bump_one`, `bump_half`, `bump_bounds`, `bump_deriv`, `bump_flat`: a bump is none at
  either end and flat there, all of it half way, and never more nor less than a share between;
* `revFlash_bounds`, `revFlash_peak`, `lurch_bounds`, `lurch_still`, `lurch_settled`: the gate's
  drop out of hyperspace flashes by a share, all of it at its peak, and jolts by a share, none
  before it begins and none once it is over (its streaks, its tunnel and its ride ship fall on
  `flare`, above). Written where no toolchain could be fetched (2026-12-12): `lake build` owed.
-/

open Real

namespace Emerge

public section

/-! ## The ease (`smoother`) -/

/-- Clamped to `[0, 1]`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono : Monotone clamp01 := fun _ _ h => max_le_max le_rfl (min_le_min le_rfl h)

theorem clamp01_of_nonpos {x : ℝ} (h : x ≤ 0) : clamp01 x = 0 := by
  unfold clamp01
  exact max_eq_left (le_trans (min_le_right _ _) h)

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h, max_eq_right zero_le_one]

theorem clamp01_of_mem {x : ℝ} (h0 : 0 ≤ x) (h1 : x ≤ 1) : clamp01 x = x := by
  unfold clamp01
  rw [min_eq_right h1, max_eq_right h0]

/-- The quintic ease: its rate and its rate's rate nought at both ends. -/
def smoother (x : ℝ) : ℝ := x ^ 3 * (x * (x * 6 - 15) + 10)

theorem smoother_zero : smoother 0 = 0 := by unfold smoother; ring

theorem smoother_one : smoother 1 = 1 := by unfold smoother; norm_num

/-- Its mirror: what is left at `x` is what it has at `1 − x`. -/
theorem smoother_flip (x : ℝ) : 1 - smoother x = smoother (1 - x) := by unfold smoother; ring

theorem smoother_deriv (x : ℝ) : HasDerivAt smoother (30 * x ^ 2 * (1 - x) ^ 2) x := by
  have h : smoother = fun y => 6 * y ^ 5 - 15 * y ^ 4 + 10 * y ^ 3 := by
    funext y; unfold smoother; ring
  rw [h]
  have := (((hasDerivAt_pow 5 x).const_mul 6).sub ((hasDerivAt_pow 4 x).const_mul 15)).add
    ((hasDerivAt_pow 3 x).const_mul 10)
  convert this using 1
  push_cast
  ring

/-- It only ever rises, everywhere. -/
theorem smoother_mono : Monotone smoother := by
  apply monotone_of_deriv_nonneg (fun x => (smoother_deriv x).differentiableAt)
  intro x
  rw [(smoother_deriv x).deriv]
  positivity

theorem smoother_bounds {x : ℝ} (h0 : 0 ≤ x) (h1 : x ≤ 1) : 0 ≤ smoother x ∧ smoother x ≤ 1 := by
  constructor
  · simpa [smoother_zero] using smoother_mono h0
  · simpa [smoother_one] using smoother_mono h1

/-- Eased and clamped: the share of a span of time gone, as every shot here reads it. -/
def eased (x : ℝ) : ℝ := smoother (clamp01 x)

theorem eased_bounds (x : ℝ) : 0 ≤ eased x ∧ eased x ≤ 1 :=
  smoother_bounds (clamp01_nonneg x) (clamp01_le_one x)

theorem eased_mono : Monotone eased := smoother_mono.comp clamp01_mono

theorem eased_of_nonpos {x : ℝ} (h : x ≤ 0) : eased x = 0 := by
  unfold eased; rw [clamp01_of_nonpos h, smoother_zero]

theorem eased_of_one_le {x : ℝ} (h : 1 ≤ x) : eased x = 1 := by
  unfold eased; rw [clamp01_of_one_le h, smoother_one]

/-! ## The swing (`emergeAt`) -/

/-- How far round the swing is `s` seconds since the way out began: held `hold`, then `swing`
long. -/
noncomputable def swingAt (hold swing s : ℝ) : ℝ := eased ((s - hold) / swing)

theorem swing_held {hold swing s : ℝ} (hw : 0 < swing) (hs : s ≤ hold) : swingAt hold swing s = 0 :=
  eased_of_nonpos (div_nonpos_of_nonpos_of_nonneg (by linarith) hw.le)

theorem swing_done {hold swing s : ℝ} (hw : 0 < swing) (hs : hold + swing ≤ s) :
    swingAt hold swing s = 1 :=
  eased_of_one_le (by rw [le_div_iff₀ hw]; linarith)

/-- The yaw round from dead behind, `Y (1 − k)` (to its side's sign). -/
theorem yaw_start (Y : ℝ) : Y * (1 - 0) = Y := by ring

theorem yaw_end (Y : ℝ) : Y * (1 - 1) = 0 := by ring

theorem yaw_nearer {Y k k' : ℝ} (hk : k ≤ k') (hk' : k' ≤ 1) : |Y * (1 - k')| ≤ |Y * (1 - k)| := by
  rw [abs_mul, abs_mul]
  apply mul_le_mul_of_nonneg_left _ (abs_nonneg Y)
  rw [abs_of_nonneg (by linarith), abs_of_nonneg (by linarith)]
  linarith

/-- The pitch, `P (1 − k) + o sin (π k)`: over the top of the ship's pass. -/
noncomputable def pitchAt (P o k : ℝ) : ℝ := P * (1 - k) + o * Real.sin (π * k)

theorem pitch_end (P o : ℝ) : pitchAt P o 1 = 0 := by
  unfold pitchAt; rw [mul_one, Real.sin_pi]; ring

/-- Never under the ship's level on the way round. -/
theorem pitch_above {P o k : ℝ} (hP : 0 ≤ P) (ho : 0 ≤ o) (hk0 : 0 ≤ k) (hk1 : k ≤ 1) :
    0 ≤ pitchAt P o k := by
  unfold pitchAt
  have hs : 0 ≤ Real.sin (π * k) :=
    Real.sin_nonneg_of_nonneg_of_le_pi (by positivity) (by nlinarith [Real.pi_pos])
  have h1 : 0 ≤ P * (1 - k) := mul_nonneg hP (by linarith)
  have h2 : 0 ≤ o * Real.sin (π * k) := mul_nonneg ho hs
  linarith

/-- The distance, `D + (1 − D) k` chase distances: from where it opens to the chase view's own. -/
theorem dist_start (D : ℝ) : D + (1 - D) * 0 = D := by ring

theorem dist_end (D : ℝ) : D + (1 - D) * 1 = 1 := by ring

theorem dist_between {D k : ℝ} (hD : 1 ≤ D) (hk0 : 0 ≤ k) (hk1 : k ≤ 1) :
    1 ≤ D + (1 - D) * k ∧ D + (1 - D) * k ≤ D := by
  constructor <;> nlinarith

/-! ## The ship's rush (`shipOut`) and its coast after (`coastAt`) -/

/-- Its speed as a share of its cruise: `1 + (R − 1) (1 − eased (s / S))`. -/
noncomputable def rush (R S s : ℝ) : ℝ := 1 + (R - 1) * (1 - eased (s / S))

theorem rush_start (R S : ℝ) : rush R S 0 = R := by
  unfold rush; rw [zero_div, eased_of_nonpos le_rfl]; ring

theorem rush_end {R S s : ℝ} (hS : 0 < S) (hs : S ≤ s) : rush R S s = 1 := by
  unfold rush; rw [eased_of_one_le (by rw [le_div_iff₀ hS]; linarith)]; ring

theorem rush_between {R S : ℝ} (hR : 1 ≤ R) (s : ℝ) : 1 ≤ rush R S s ∧ rush R S s ≤ R := by
  unfold rush
  obtain ⟨h0, h1⟩ := eased_bounds (s / S)
  constructor <;> nlinarith

theorem rush_falls {R S s s' : ℝ} (hR : 1 ≤ R) (hS : 0 < S) (h : s ≤ s') :
    rush R S s' ≤ rush R S s := by
  unfold rush
  have : eased (s / S) ≤ eased (s' / S) := eased_mono (div_le_div_of_nonneg_right h hS.le)
  nlinarith

/-- The throttle it keeps `u` seconds after the pilot has it back, over `C` seconds. -/
noncomputable def coast (C u : ℝ) : ℝ := 1 - eased (u / C)

theorem coast_start (C : ℝ) : coast C 0 = 1 := by
  unfold coast; rw [zero_div, eased_of_nonpos le_rfl]; ring

theorem coast_end {C u : ℝ} (hC : 0 < C) (hu : C ≤ u) : coast C u = 0 := by
  unfold coast; rw [eased_of_one_le (by rw [le_div_iff₀ hC]; linarith)]; ring

theorem coast_bounds (C u : ℝ) : 0 ≤ coast C u ∧ coast C u ≤ 1 := by
  unfold coast
  obtain ⟨h0, h1⟩ := eased_bounds (u / C)
  constructor <;> linarith

theorem coast_falls {C u u' : ℝ} (hC : 0 < C) (h : u ≤ u') : coast C u' ≤ coast C u := by
  unfold coast
  linarith [eased_mono (div_le_div_of_nonneg_right h hC.le)]

/-! ## The gate's flare (`gateFlash`), on the smoothstep -/

/-- The smoothstep, `x² (3 − 2x)`, clamped. -/
def step3 (x : ℝ) : ℝ := clamp01 x ^ 2 * (3 - 2 * clamp01 x)

theorem step3_bounds (x : ℝ) : 0 ≤ step3 x ∧ step3 x ≤ 1 := by
  unfold step3
  have h0 := clamp01_nonneg x
  have h1 := clamp01_le_one x
  constructor <;> nlinarith [sq_nonneg (clamp01 x), sq_nonneg (1 - clamp01 x)]

theorem step3_mono : Monotone step3 := by
  intro a b h
  unfold step3
  have ha0 := clamp01_nonneg a
  have hb1 := clamp01_le_one b
  have hab := clamp01_mono h
  nlinarith [mul_nonneg (sub_nonneg.mpr hab) (mul_nonneg ha0 (sub_nonneg.mpr hb1)),
    mul_nonneg (sub_nonneg.mpr hab) (sq_nonneg (clamp01 b - clamp01 a)),
    mul_nonneg (sub_nonneg.mpr hab) (mul_nonneg ha0 ha0),
    mul_nonneg (sub_nonneg.mpr hab) (mul_nonneg (sub_nonneg.mpr hb1) (sub_nonneg.mpr hb1)),
    mul_nonneg (sub_nonneg.mpr hab) (mul_nonneg (sub_nonneg.mpr hb1) ha0)]

/-- The flare, `1 − step3 (s / f)`. -/
noncomputable def flare (f s : ℝ) : ℝ := 1 - step3 (s / f)

theorem flare_start (f : ℝ) : flare f 0 = 1 := by
  unfold flare step3; rw [zero_div, clamp01_of_nonpos le_rfl]; ring

theorem flare_end {f s : ℝ} (hf : 0 < f) (hs : f ≤ s) : flare f s = 0 := by
  unfold flare step3; rw [clamp01_of_one_le (by rw [le_div_iff₀ hf]; linarith)]; ring

theorem flare_bounds (f s : ℝ) : 0 ≤ flare f s ∧ flare f s ≤ 1 := by
  unfold flare
  obtain ⟨h0, h1⟩ := step3_bounds (s / f)
  constructor <;> linarith

theorem flare_falls {f s s' : ℝ} (hf : 0 < f) (h : s ≤ s') : flare f s' ≤ flare f s := by
  unfold flare
  linarith [step3_mono (div_le_div_of_nonneg_right h hf.le)]

/-! ## The takeover's blend -/

/-- From the swing's `a` to the chase view's `b`, `k` of the way. -/
def blend (a b k : ℝ) : ℝ := a + (b - a) * k

theorem blend_start (a b : ℝ) : blend a b 0 = a := by unfold blend; ring

theorem blend_end (a b : ℝ) : blend a b 1 = b := by unfold blend; ring

theorem blend_between {a b k : ℝ} (hk0 : 0 ≤ k) (hk1 : k ≤ 1) :
    min a b ≤ blend a b k ∧ blend a b k ≤ max a b := by
  unfold blend
  rcases le_total a b with h | h
  · rw [min_eq_left h, max_eq_right h]; constructor <;> nlinarith
  · rw [min_eq_right h, max_eq_left h]; constructor <;> nlinarith

/-- Moved by `k` changing, it moves `|b − a|` times as far: with the Curve's `smooth`, proved
`3 / 2`-Lipschitz (`Curve.smooth_lip`), the camera eases over at most `3 |b − a| / (2 take)` a
second. -/
theorem blend_lip (a b k k' : ℝ) : |blend a b k - blend a b k'| = |b - a| * |k - k'| := by
  unfold blend
  rw [← abs_mul]
  congr 1
  ring

/-! ## The chase place (`chasePlace`) -/

/-- The ship's place off the point the chase camera looks at (`ahead` behind it, `up` under it),
turned by the camera's tilt `t`, is as far from it as before: a turn, nothing more. -/
theorem chase_turn (ahead up t : ℝ) :
    (ahead * Real.cos t - up * Real.sin t) ^ 2 + (up * Real.cos t + ahead * Real.sin t) ^ 2 =
      ahead ^ 2 + up ^ 2 := by
  have := Real.cos_sq_add_sin_sq t
  nlinarith [this]

/-- Below the middle of the view: `−(up cos t + ahead sin t) < 0` for a tilt down of `t` in
`[0, π / 2]`. -/
theorem chase_below {ahead up t : ℝ} (ha : 0 < ahead) (hu : 0 < up) (ht0 : 0 ≤ t)
    (ht1 : t ≤ π / 2) : -(up * Real.cos t + ahead * Real.sin t) < 0 := by
  have hc : 0 ≤ Real.cos t := Real.cos_nonneg_of_mem_Icc ⟨by linarith [Real.pi_pos], ht1⟩
  have hs : 0 ≤ Real.sin t := Real.sin_nonneg_of_nonneg_of_le_pi ht0 (by linarith [Real.pi_pos])
  have hcs := Real.cos_sq_add_sin_sq t
  have hc1 : Real.cos t ≤ 1 := Real.cos_le_one t
  have hs1 : Real.sin t ≤ 1 := Real.sin_le_one t
  -- (cos + sin is at least cos² + sin², one, on the quarter turn)
  have hsum : 1 ≤ Real.cos t + Real.sin t := by nlinarith
  have hm : 0 < min up ahead := lt_min hu ha
  have h1 : min up ahead * Real.cos t ≤ up * Real.cos t :=
    mul_le_mul_of_nonneg_right (min_le_left _ _) hc
  have h2 : min up ahead * Real.sin t ≤ ahead * Real.sin t :=
    mul_le_mul_of_nonneg_right (min_le_right _ _) hs
  have h3 : min up ahead * 1 ≤ min up ahead * (Real.cos t + Real.sin t) :=
    mul_le_mul_of_nonneg_left hsum hm.le
  linarith

/-- In front of the camera: `dist + up sin t − ahead cos t > 0` when it stands further back than
the look point is ahead of the ship. -/
theorem chase_ahead {ahead up dist t : ℝ} (ha : 0 ≤ ahead) (hu : 0 ≤ up) (hd : ahead < dist)
    (ht0 : 0 ≤ t) (ht1 : t ≤ π) : 0 < dist + up * Real.sin t - ahead * Real.cos t := by
  have hs : 0 ≤ Real.sin t := Real.sin_nonneg_of_nonneg_of_le_pi ht0 ht1
  have hc1 : Real.cos t ≤ 1 := Real.cos_le_one t
  nlinarith [mul_nonneg hu hs, mul_le_mul_of_nonneg_left hc1 ha]

/-! ## A bump (`bump`: the gate's gravity well's, `Proofs/Well.lean`, and the reversion's lurch) -/

/-- None at either end, all of it half way: `16 x² (1 - x)²`. -/
def bump (x : ℝ) : ℝ := 16 * x ^ 2 * (1 - x) ^ 2

theorem bump_zero : bump 0 = 0 := by unfold bump; ring

theorem bump_one : bump 1 = 0 := by unfold bump; ring

theorem bump_half : bump (1 / 2) = 1 := by unfold bump; norm_num

/-- All of it half way, and never more, nor less than none, between. -/
theorem bump_bounds {x : ℝ} (h0 : 0 ≤ x) (h1 : x ≤ 1) : 0 ≤ bump x ∧ bump x ≤ 1 := by
  have e : bump x = 16 * (x * (1 - x)) ^ 2 := by unfold bump; ring
  have hp : 0 ≤ x * (1 - x) := mul_nonneg h0 (by linarith)
  have hq : x * (1 - x) ≤ 1 / 4 := by nlinarith [sq_nonneg (x - 1 / 2)]
  rw [e]
  constructor
  · positivity
  · nlinarith [mul_nonneg hp (sub_nonneg.2 hq)]

theorem bump_deriv (x : ℝ) : HasDerivAt bump (32 * x * (1 - x) * (1 - 2 * x)) x := by
  have h : bump = fun y => 16 * y ^ 2 - 32 * y ^ 3 + 16 * y ^ 4 := by
    funext y; unfold bump; ring
  rw [h]
  have := (((hasDerivAt_pow 2 x).const_mul 16).sub ((hasDerivAt_pow 3 x).const_mul 32)).add
    ((hasDerivAt_pow 4 x).const_mul 16)
  convert this using 1
  push_cast
  ring

/-- Flat at both ends: it comes on and goes with no kink. -/
theorem bump_flat : (32 * 0 * (1 - 0) * (1 - 2 * 0) : ℝ) = 0 ∧
    (32 * 1 * (1 - 1) * (1 - 2 * 1) : ℝ) = 0 := by
  constructor <;> ring

/-! ## The gate's drop out of hyperspace (`hyperspace3d/reversion.js`)

Its streaks' length, the stars they shrink to, the tunnel over the page and the ride ship each
fall on the gate flare's `flare` (`flare_start`, `flare_end`, `flare_bounds`, `flare_falls`), from
its own moment; its lurch is `bump` of its clamped share (`lurch_bounds`, `lurch_still`,
`lurch_settled`); and its flash rises on the smoothstep and falls on `flare` from its peak. -/

/-- The flash: up on the smoothstep from `a` over `u`, down on the flare from its peak over `f`. -/
noncomputable def revFlash (a u f s : ℝ) : ℝ := step3 ((s - a) / u) * flare f (s - (a + u))

/-- A share all the way: never below none, never past all of it. -/
theorem revFlash_bounds (a u f s : ℝ) : 0 ≤ revFlash a u f s ∧ revFlash a u f s ≤ 1 := by
  obtain ⟨h0, h1⟩ := step3_bounds ((s - a) / u)
  obtain ⟨g0, g1⟩ := flare_bounds f (s - (a + u))
  unfold revFlash
  exact ⟨mul_nonneg h0 g0, by nlinarith [mul_nonneg (sub_nonneg.2 h1) g0]⟩

/-- All of it at its peak. -/
theorem revFlash_peak {a u f : ℝ} (hu : 0 < u) : revFlash a u f (a + u) = 1 := by
  have hu' : u ≠ 0 := ne_of_gt hu
  have e : (a + u - a) / u = 1 := by
    rw [show a + u - a = u by ring]
    exact div_self hu'
  unfold revFlash
  rw [e, sub_self, flare_start]
  unfold step3
  rw [clamp01_of_one_le le_rfl]
  norm_num

/-- The lurch, `bump` of its clamped share: a share all the way. -/
theorem lurch_bounds (x : ℝ) : 0 ≤ bump (clamp01 x) ∧ bump (clamp01 x) ≤ 1 :=
  bump_bounds (clamp01_nonneg x) (clamp01_le_one x)

/-- None before it begins. -/
theorem lurch_still {x : ℝ} (h : x ≤ 0) : bump (clamp01 x) = 0 := by
  rw [clamp01_of_nonpos h, bump_zero]

/-- And none once it is over: settled as the ship is handed over. -/
theorem lurch_settled {x : ℝ} (h : 1 ≤ x) : bump (clamp01 x) = 0 := by
  rw [clamp01_of_one_le h, bump_one]

end

end Emerge
