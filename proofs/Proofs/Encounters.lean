module

public import Proofs.Arrive

/-!
# The paths and timing of encounters

The centre chosen by `events/herds.js` reserves a sphere in the gas for the shoal's
birthplaces, current and bob. The gap in `director.js` is spent more quickly during
cruise. Only the time actually spent cruising earns that extra progress.
The worksite bounds describe the salvage tow and calibration tender. The same circular
path gives port traffic a fixed holding radius and a tangential velocity.
-/

namespace Encounters

public section

/-- The spawn offsets measured in the shoal's orthonormal frame, in units of its spread. -/
theorem spawn_radius {x y z : ℝ} (hx : |x| ≤ 0.65) (hy : |y| ≤ 0.2) (hz : |z| ≤ 0.175) :
    Real.sqrt (x ^ 2 + y ^ 2 + z ^ 2) ≤ 0.71 := by
  apply (Real.sqrt_le_iff).2
  constructor
  · norm_num
  · have coord {a b : ℝ} (h : |a| ≤ b) : a ^ 2 ≤ b ^ 2 := by
      simpa only [sq_abs] using pow_le_pow_left₀ (abs_nonneg a) h 2
    linarith [coord hx, coord hy, coord hz]

/-- A shared current with a slight rise travels at most 1.01 times its axial distance. -/
theorem current_length {slope : ℝ} (h : |slope| ≤ 0.08) :
    Real.sqrt (1 + slope ^ 2) ≤ 1.01 := by
  have hs : slope ^ 2 ≤ (0.08 : ℝ) ^ 2 := by
    simpa only [sq_abs] using pow_le_pow_left₀ (abs_nonneg slope) h 2
  exact (Real.sqrt_le_iff).2 ⟨by norm_num, by linarith⟩

/-- At the bloom's spread, lifetime and speed, the current and bob fit inside the reserve. -/
theorem drift_room : (0.71 : ℝ) * 160 + 1.01 * 0.95 * 0.6 * 60 + 2 ≤ 160 := by
  norm_num

/-- The unperturbed current stays in the gas when the reserved sphere fits the host. -/
theorem inside_host {Point : Type*} [PseudoMetricSpace Point] (jelly centre host : Point)
    {spread reach : ℝ} (hj : dist jelly centre ≤ spread)
    (hh : dist centre host + spread ≤ reach) : dist jelly host ≤ reach := by
  linarith [dist_triangle jelly centre host]

/-- Time left until the next eligible pick, after elapsed time and its cruising portion. -/
def remaining (gap elapsed cruise extra : ℝ) : ℝ := gap - elapsed - cruise * extra

/-- Flight frames may be split or joined without changing how much of a gap is spent. -/
theorem remaining_split (gap t u c d extra : ℝ) :
    remaining (remaining gap t c extra) u d extra = remaining gap (t + u) (c + d) extra := by
  unfold remaining
  ring

/-- A whole gap spent in cruise is consumed once at its boosted rate. -/
theorem cruise_gap (gap extra : ℝ) (he : 0 ≤ extra) :
    remaining gap (gap / (1 + extra)) (gap / (1 + extra)) extra = 0 := by
  unfold remaining
  have spent := div_mul_cancel₀ gap (show 1 + extra ≠ 0 by linarith)
  linarith

/-- The tow places its cargo astern on its unit XZ heading. The squared distance
    to the tug is independent of its current position. -/
theorem tow_separation (x z dx dz length : ℝ) (hdir : dx ^ 2 + dz ^ 2 = 1) :
    (x - (x - length * dx)) ^ 2 + (z - (z - length * dz)) ^ 2 = length ^ 2 := by
  linear_combination length ^ 2 * hdir

/-- The tender around its buoy and a visitor around its port keep the chosen radius. -/
theorem holding_radius (x z radius angle : ℝ) :
    ((x + radius * Real.cos angle) - x) ^ 2 + ((z + radius * Real.sin angle) - z) ^ 2 =
      radius ^ 2 := by
  linear_combination radius ^ 2 * Real.cos_sq_add_sin_sq angle

/-- Relative to its port, a visitor's absolute-clock orbit gives its flight velocity. -/
theorem holding_velocity (x z radius speed phase t : ℝ) (hr : radius ≠ 0) :
    HasDerivAt (fun u : ℝ => x + radius * Real.cos (u * speed / radius + phase))
      (-speed * Real.sin (t * speed / radius + phase)) t ∧
    HasDerivAt (fun u : ℝ => z + radius * Real.sin (u * speed / radius + phase))
      (speed * Real.cos (t * speed / radius + phase)) t := by
  have ha : HasDerivAt (fun u : ℝ => u * speed / radius + phase) (speed / radius) t := by
    simpa using (((hasDerivAt_id t).mul_const speed).div_const radius).add_const phase
  constructor
  · convert (ha.cos.const_mul radius).const_add x using 1
    field_simp
  · convert (ha.sin.const_mul radius).const_add z using 1
    field_simp

/-- `portWatch.room` checks the radial gap in the horizontal plane. With the common height
    difference added, this lower bound protects the entire circuit against a solid. -/
theorem holding_clearance {Plane : Type*} [PseudoMetricSpace Plane] (solid host craft : Plane)
    (height : ℝ) : (dist solid host - dist craft host) ^ 2 + height ^ 2 ≤
      dist solid craft ^ 2 + height ^ 2 := by
  have gap : |dist solid host - dist craft host| ≤ dist solid craft := by
    exact abs_sub_le_iff.mpr ⟨by linarith [dist_triangle solid craft host],
      by linarith [dist_triangle craft solid host, dist_comm craft solid]⟩
  have hs := pow_le_pow_left₀ (abs_nonneg _) gap 2
  simpa only [sq_abs, add_le_add_iff_right] using hs

/-- If the site clears the top of a spherical host, every horizontal location at that
    height clears it by at least the reserved padding. -/
theorem worksite_clearance (dx dy dz reach pad : ℝ) (hreach : 0 ≤ reach) (hpad : 0 ≤ pad)
    (h : reach + pad ≤ dy) : (reach + pad) ^ 2 ≤ dx ^ 2 + dy ^ 2 + dz ^ 2 := by
  have hh := pow_le_pow_left₀ (add_nonneg hreach hpad) h 2
  linarith [sq_nonneg dx, sq_nonneg dz]

/-- `workPose` darkens the outward tow continuously at both ends of the repeating shift. -/
theorem tow_light (shift rise fall : ℝ) :
    let light := fun t : ℝ => Arrive.fadeIn rise t * Arrive.fadeIn fall (shift - t)
    Continuous light ∧ light 0 = 0 ∧ light shift = 0 := by
  dsimp only
  refine ⟨(Arrive.fadeIn_continuous rise).mul
    ((Arrive.fadeIn_continuous fall).comp (continuous_const.sub continuous_id)), ?_, ?_⟩
  · simp [Arrive.fadeIn_start]
  · simp [Arrive.fadeIn_start]

/-- A civilian accepted by the distress call has at least its required travel time left. -/
theorem distress_time {progress total speed minimum : ℝ} (hs : 0 < speed)
    (h : minimum * speed ≤ (1 - progress) * total) :
    minimum ≤ (1 - progress) * total / speed := (le_div_iff₀ hs).2 h

/-- Along the unit normal, the seconds left cross zero exactly when the front has passed
    the pilot by two slab depths. Either direction of travel has squared sign one. -/
theorem storm_passed {speed side : ℝ} (hspeed : 0 < speed) (hside : side ^ 2 = 1)
    (projection depth age : ℝ) :
    (projection * side + 2 * depth) / speed - age < 0 ↔
      (projection - speed * side * age) * side < -2 * depth := by
  have advance : (projection - speed * side * age) * side = projection * side - speed * age := by
    linear_combination -(speed * age) * hside
  rw [advance, sub_neg, div_lt_iff₀ hspeed]
  constructor <;> intro h <;> linarith

/-- When either the time limit or distance limit is reached, a storm's material is dark. -/
theorem storm_light_out {fade lifetimeLeft passageLeft : ℝ} (age : ℝ) (hf : 0 < fade)
    (finished : lifetimeLeft ≤ 0 ∨ passageLeft ≤ 0) :
    Arrive.fadeIn fade (min age (min lifetimeLeft passageLeft)) = 0 := by
  have done : min lifetimeLeft passageLeft ≤ 0 := min_le_iff.mpr finished
  have dark := Arrive.fadeIn_mono hf ((min_le_right age _).trans done)
  rw [Arrive.fadeIn_start] at dark
  exact le_antisymm dark (Arrive.fadeIn_bounds _ _).1

end

end Encounters
