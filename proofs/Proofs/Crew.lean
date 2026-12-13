module

public import Mathlib

/-!
# Two to a ship, and the cabin's light, proved

The gunner's seat (`docs/superpowers/specs/2026-12-09-ship-interiors-and-crewed-ships-design.md`):
riding in the pilot's ship (`src/lib/flight/ride.js`), the turret's law (`src/lib/flight/turret.js`)
and the cabin's exposure (`src/components/cockpit/rig.js`), stated over the reals with their
constants as variables, and proved:

* `hermite_zero`, `hermite_one`, `hermite_hasDerivAt`, `hermiteVel_zero`, `hermiteVel_one`: the
  cubic between two poses `T` seconds apart (`hermite`) starts on the first and ends on the
  second, and its velocity (`hermiteVel`, its slope over `T`) is each pose's own at its end, so
  the ride's path and its speed run on across every pose;
* `clamp_bounds`, `clamp_id`, `clamp_lipschitz`: a value held between a floor and a ceiling
  lies between them, one already there is left alone, and two values are clamped no further
  apart than they were
  (`fitDelay`, `clampAim`'s pitch and a held yaw, the exposure);
* `ease_step_le`, `ease_toward_up`, `ease_toward_down`: easing by a capped step (`stepRide`'s
  `back`, `stepAim`'s `toward`, the exposure's `adapt`) moves no more than its cap, and never
  past what it eases to;
* `heat_bounds`, `vent_latch`: the guns' heat (`stepHeat`) stays in [0, 1], and a lock only opens
  under the vent mark;
* `fade_le`, `fade_factor_bounds`: a correction held in the camera (`follow`) is faded by
  `e^(−dt / τ)`, which lies in (0, 1] for any frame, so what is held never grows past the step
  that made it;
* `adapt_bounds`, `adapt_step_le`: the exposure eased toward what the key wants stays between its
  floor and ceiling and moves no more than its rate allows in a frame;
* `range_hasDerivAt`, `closing_iff`: the gunner's warning (`rideRules.js`'s `behindOf`) counts
  one as coming on by `closing`, minus its way relative to the ship along the line to it, which
  is exactly how fast the range between them falls, so a positive `closing` is a shrinking gap;
* `clockOf_bounds`: and the warning's bearing, a turn's twelfths from the nose, lies in 1 to 12.
-/

open Real

namespace Crew

public section

/-! ## The ride between two poses (`hermite`, `hermiteVel`) -/

/-- `ride.js`'s `hermite(p0, v0, p1, v1, T, s)`: the Hermite cubic, `s` from 0 to 1. -/
def hermite (p0 v0 p1 v1 T s : ℝ) : ℝ :=
  (2 * s ^ 3 - 3 * s ^ 2 + 1) * p0 + (s ^ 3 - 2 * s ^ 2 + s) * T * v0 +
    (-2 * s ^ 3 + 3 * s ^ 2) * p1 + (s ^ 3 - s ^ 2) * T * v1

/-- `ride.js`'s `hermiteVel`: its slope in `s`, over `T`, the velocity in time. -/
noncomputable def hermiteVel (p0 v0 p1 v1 T s : ℝ) : ℝ :=
  ((6 * s ^ 2 - 6 * s) * p0 + (3 * s ^ 2 - 4 * s + 1) * T * v0 +
    (-6 * s ^ 2 + 6 * s) * p1 + (3 * s ^ 2 - 2 * s) * T * v1) / T

theorem hermite_zero (p0 v0 p1 v1 T : ℝ) : hermite p0 v0 p1 v1 T 0 = p0 := by
  unfold hermite; ring

theorem hermite_one (p0 v0 p1 v1 T : ℝ) : hermite p0 v0 p1 v1 T 1 = p1 := by
  unfold hermite; ring

/-- `hermiteVel` is the true slope of the path in `s`, over `T`. -/
theorem hermite_hasDerivAt (p0 v0 p1 v1 T s : ℝ) (hT : T ≠ 0) :
    HasDerivAt (fun u => hermite p0 v0 p1 v1 T u) (T * hermiteVel p0 v0 p1 v1 T s) s := by
  have h : HasDerivAt (fun u => hermite p0 v0 p1 v1 T u)
      ((6 * s ^ 2 - 6 * s) * p0 + (3 * s ^ 2 - 4 * s + 1) * T * v0 +
        (-6 * s ^ 2 + 6 * s) * p1 + (3 * s ^ 2 - 2 * s) * T * v1) s := by
    have h1 := hasDerivAt_id s
    have h2 := (hasDerivAt_pow 2 s)
    have h3 := (hasDerivAt_pow 3 s)
    have e : (fun u => hermite p0 v0 p1 v1 T u) = fun u =>
        (2 * p0 + T * v0 - 2 * p1 + T * v1) * u ^ 3 +
          (-3 * p0 - 2 * T * v0 + 3 * p1 - T * v1) * u ^ 2 + (T * v0) * id u + p0 := by
      funext u; unfold hermite; simp only [id]; ring
    rw [e]
    have := ((((h3.const_mul (2 * p0 + T * v0 - 2 * p1 + T * v1)).add
      (h2.const_mul (-3 * p0 - 2 * T * v0 + 3 * p1 - T * v1))).add
        (h1.const_mul (T * v0))).add_const p0)
    convert this using 1
    push_cast
    ring
  convert h using 1
  unfold hermiteVel
  field_simp

theorem hermiteVel_zero (p0 v0 p1 v1 T : ℝ) (hT : T ≠ 0) : hermiteVel p0 v0 p1 v1 T 0 = v0 := by
  unfold hermiteVel; field_simp; ring

theorem hermiteVel_one (p0 v0 p1 v1 T : ℝ) (hT : T ≠ 0) : hermiteVel p0 v0 p1 v1 T 1 = v1 := by
  unfold hermiteVel; field_simp; ring

/-! ## Held between a floor and a ceiling (`clamp`) -/

/-- The JS `clamp(v, lo, hi)`: `v < lo ? lo : v > hi ? hi : v`, which is this for `lo ≤ hi`. -/
def clamp (lo hi v : ℝ) : ℝ := max lo (min hi v)

theorem clamp_bounds {lo hi : ℝ} (h : lo ≤ hi) (v : ℝ) :
    lo ≤ clamp lo hi v ∧ clamp lo hi v ≤ hi :=
  ⟨le_max_left _ _, max_le h (min_le_left _ _)⟩

theorem clamp_id {lo hi v : ℝ} (h0 : lo ≤ v) (h1 : v ≤ hi) : clamp lo hi v = v := by
  unfold clamp; rw [min_eq_right h1, max_eq_right h0]

/-- What a clamp gives: its floor (for a value under it), its ceiling (over it), or the value. -/
theorem clamp_cases {lo hi : ℝ} (h : lo ≤ hi) (v : ℝ) :
    (clamp lo hi v = lo ∧ v ≤ lo) ∨ (clamp lo hi v = hi ∧ hi ≤ v) ∨
      clamp lo hi v = v := by
  unfold clamp
  rcases le_total v lo with h1 | h1
  · left; exact ⟨by rw [min_eq_right (by linarith), max_eq_left h1], h1⟩
  · rcases le_total hi v with h2 | h2
    · right; left; exact ⟨by rw [min_eq_left h2, max_eq_right h], h2⟩
    · right; right; rw [min_eq_right h2, max_eq_right h1]

/-- A clamp moves two values no further apart than they were. -/
theorem clamp_lipschitz {lo hi : ℝ} (h : lo ≤ hi) (a b : ℝ) :
    |clamp lo hi a - clamp lo hi b| ≤ |a - b| := by
  obtain ⟨a0, a1⟩ := clamp_bounds h a
  obtain ⟨b0, b1⟩ := clamp_bounds h b
  have e1 := le_abs_self (a - b)
  have e2 := neg_abs_le (a - b)
  rw [abs_le]
  rcases clamp_cases h a with ⟨ha, ha'⟩ | ⟨ha, ha'⟩ | ha <;>
    rcases clamp_cases h b with ⟨hb, hb'⟩ | ⟨hb, hb'⟩ | hb <;>
    · rw [ha] at a0 a1 ⊢
      rw [hb] at b0 b1 ⊢
      constructor <;> linarith

/-! ## A capped step (`stepRide`, `stepAim`'s `toward`, `adapt`) -/

/-- One step from `x` toward `x + d` by no more than `m`: `x + clamp(d, −m, m)`. -/
def ease (x d m : ℝ) : ℝ := x + clamp (-m) m d

theorem ease_step_le {m : ℝ} (hm : 0 ≤ m) (x d : ℝ) : |ease x d m - x| ≤ m := by
  unfold ease
  rw [add_sub_cancel_left, abs_le]
  exact clamp_bounds (by linarith) d

/-- Going up, the step lands between where it was and where it was going: never past. -/
theorem ease_toward_up {m : ℝ} (hm : 0 ≤ m) (x : ℝ) {d : ℝ} (hd : 0 ≤ d) :
    x ≤ ease x d m ∧ ease x d m ≤ x + d := by
  unfold ease clamp
  rcases le_total m d with h | h
  · rw [min_eq_left h, max_eq_right (by linarith)]; constructor <;> linarith
  · rw [min_eq_right h, max_eq_right (by linarith)]; constructor <;> linarith

/-- And going down. -/
theorem ease_toward_down {m : ℝ} (hm : 0 ≤ m) (x : ℝ) {d : ℝ} (hd : d ≤ 0) :
    x + d ≤ ease x d m ∧ ease x d m ≤ x := by
  unfold ease clamp
  rw [min_eq_right (by linarith : d ≤ m)]
  rcases le_total (-m) d with h | h
  · rw [max_eq_right h]; constructor <;> linarith
  · rw [max_eq_left h]; constructor <;> linarith

/-! ## The guns' heat (`stepHeat`) -/

/-- `turret.js`'s `stepHeat`'s level: what the shots add, held to [0, 1], then cooled, held. -/
def heatAfter (v shots per cool dt : ℝ) : ℝ :=
  clamp 0 1 (clamp 0 1 (v + shots * per) - cool * dt)

/-- And its lock: locked before, or at the top once the shots are in; open again under `vent`. -/
def lockedAfter (locked : Prop) [Decidable locked] (v shots per cool dt vent : ℝ) : Prop :=
  (locked ∨ 1 ≤ clamp 0 1 (v + shots * per)) ∧ vent < heatAfter v shots per cool dt

theorem heat_bounds (v shots per cool dt : ℝ) :
    0 ≤ heatAfter v shots per cool dt ∧ heatAfter v shots per cool dt ≤ 1 :=
  clamp_bounds zero_le_one _

/-- The latch: a gun that was locked (or hit the top) and now isn't has cooled under the mark. -/
theorem vent_latch (locked : Prop) [Decidable locked] {v shots per cool dt vent : ℝ}
    (was : locked ∨ 1 ≤ clamp 0 1 (v + shots * per))
    (open_ : ¬ lockedAfter locked v shots per cool dt vent) :
    heatAfter v shots per cool dt ≤ vent := by
  unfold lockedAfter at open_
  exact le_of_not_gt fun hv => open_ ⟨was, hv⟩

/-! ## The camera's correction (`follow`) -/

/-- The fade over a frame of `dt` with the time constant `τ`. -/
noncomputable def fadeFactor (dt τ : ℝ) : ℝ := exp (-dt / τ)

theorem fade_factor_bounds {dt τ : ℝ} (hdt : 0 ≤ dt) (hτ : 0 < τ) :
    0 < fadeFactor dt τ ∧ fadeFactor dt τ ≤ 1 := by
  refine ⟨exp_pos _, ?_⟩
  unfold fadeFactor
  rw [exp_le_one_iff]
  exact div_nonpos_of_nonpos_of_nonneg (by linarith) hτ.le

/-- What the camera holds after a frame is no more than what it held and the new step. -/
theorem fade_le {dt τ : ℝ} (hdt : 0 ≤ dt) (hτ : 0 < τ) (held step : ℝ) :
    |(held + step) * fadeFactor dt τ| ≤ |held| + |step| := by
  obtain ⟨h0, h1⟩ := fade_factor_bounds hdt hτ
  rw [abs_mul, abs_of_pos h0]
  calc |held + step| * fadeFactor dt τ ≤ |held + step| * 1 :=
        mul_le_mul_of_nonneg_left h1 (abs_nonneg _)
    _ = |held + step| := mul_one _
    _ ≤ |held| + |step| := abs_add_le _ _

/-! ## The cabin's exposure (`rig.js`'s `adapt`) -/

/-- `adapt(want, was, dt)`: a capped step toward what the key wants, held to [least, most]. -/
def adapt (least most rate want was dt : ℝ) : ℝ :=
  clamp least most (ease was (want - was) (rate * dt))

theorem adapt_bounds {least most : ℝ} (h : least ≤ most) (rate want was dt : ℝ) :
    least ≤ adapt least most rate want was dt ∧ adapt least most rate want was dt ≤ most :=
  clamp_bounds h _

theorem adapt_step_le {least most rate dt : ℝ} (h : least ≤ most) (hr : 0 ≤ rate)
    (hdt : 0 ≤ dt) {want was : ℝ} (h0 : least ≤ was) (h1 : was ≤ most) :
    |adapt least most rate want was dt - was| ≤ rate * dt := by
  unfold adapt
  calc |clamp least most (ease was (want - was) (rate * dt)) - was|
      = |clamp least most (ease was (want - was) (rate * dt)) - clamp least most was| := by
        rw [clamp_id h0 h1]
    _ ≤ |ease was (want - was) (rate * dt) - was| := clamp_lipschitz h _ _
    _ ≤ rate * dt := ease_step_le (mul_nonneg hr hdt) _ _

/-! ## Closing from behind (`rideRules.js`'s `behindOf`) -/

/-- The range to one `t` seconds on: its offset now `(dx, dy, dz)` plus its way relative to the
ship's `(vx, vy, vz)`, each second. -/
noncomputable def rangeAt (dx dy dz vx vy vz t : ℝ) : ℝ :=
  √((dx + vx * t) ^ 2 + (dy + vy * t) ^ 2 + (dz + vz * t) ^ 2)

/-- `behindOf`'s `closing`: minus the relative way along the line to it. -/
noncomputable def closing (dx dy dz vx vy vz : ℝ) : ℝ :=
  -(dx * vx + dy * vy + dz * vz) / √(dx ^ 2 + dy ^ 2 + dz ^ 2)

/-- The range's rate now is minus `closing`: what `behindOf` counts is how fast the gap falls. -/
theorem range_hasDerivAt {dx dy dz : ℝ} (vx vy vz : ℝ) (h : 0 < dx ^ 2 + dy ^ 2 + dz ^ 2) :
    HasDerivAt (rangeAt dx dy dz vx vy vz) (-closing dx dy dz vx vy vz) 0 := by
  have e : (fun t => (dx + vx * t) ^ 2 + (dy + vy * t) ^ 2 + (dz + vz * t) ^ 2) = fun t =>
      (vx ^ 2 + vy ^ 2 + vz ^ 2) * t ^ 2 + (2 * (dx * vx + dy * vy + dz * vz)) * id t +
        (dx ^ 2 + dy ^ 2 + dz ^ 2) := by
    funext t; simp only [id]; ring
  have hf : HasDerivAt (fun t => (dx + vx * t) ^ 2 + (dy + vy * t) ^ 2 + (dz + vz * t) ^ 2)
      (2 * (dx * vx + dy * vy + dz * vz)) 0 := by
    rw [e]
    have := (((hasDerivAt_pow 2 (0 : ℝ)).const_mul (vx ^ 2 + vy ^ 2 + vz ^ 2)).add
      ((hasDerivAt_id (0 : ℝ)).const_mul (2 * (dx * vx + dy * vy + dz * vz)))).add_const
        (dx ^ 2 + dy ^ 2 + dz ^ 2)
    convert this using 1
    simp
  have hne : (dx + vx * 0) ^ 2 + (dy + vy * 0) ^ 2 + (dz + vz * 0) ^ 2 ≠ 0 := by
    simpa using h.ne'
  have hs : 0 < √(dx ^ 2 + dy ^ 2 + dz ^ 2) := Real.sqrt_pos.mpr h
  unfold rangeAt closing
  convert hf.sqrt hne using 1
  simp only [mul_zero, add_zero]
  field_simp

/-- So `closing` is positive exactly while the range is falling. -/
theorem closing_iff {dx dy dz : ℝ} (vx vy vz : ℝ) (h : 0 < dx ^ 2 + dy ^ 2 + dz ^ 2) :
    0 < closing dx dy dz vx vy vz ↔ dx * vx + dy * vy + dz * vz < 0 := by
  have hs : 0 < √(dx ^ 2 + dy ^ 2 + dz ^ 2) := Real.sqrt_pos.mpr h
  unfold closing
  rw [div_pos_iff_of_pos_right hs]
  constructor <;> intro k <;> linarith

/-- `behindOf`'s bearing: `((k % 12) + 12) % 12 || 12`, the JS remainder truncated, then the
whole turn's twelfths with 12 for none. -/
def clockOf (k : ℤ) : ℤ := if (k.tmod 12 + 12) % 12 = 0 then 12 else (k.tmod 12 + 12) % 12

theorem clockOf_bounds (k : ℤ) : 1 ≤ clockOf k ∧ clockOf k ≤ 12 := by
  unfold clockOf
  have h0 := Int.emod_nonneg (k.tmod 12 + 12) (by norm_num : (12 : ℤ) ≠ 0)
  have h1 := Int.emod_lt_of_pos (k.tmod 12 + 12) (by norm_num : (0 : ℤ) < 12)
  split_ifs with h <;> omega

end

end Crew
