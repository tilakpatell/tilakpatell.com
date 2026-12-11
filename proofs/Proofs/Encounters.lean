module

public import Mathlib

/-!
# Lantern shoals and the wait between encounters

The centre chosen by `events/herds.js` reserves a sphere in the gas for the shoal's
birthplaces, current and bob. The gap in `director.js` is spent more quickly during
cruise. Only the time actually spent cruising earns that extra progress.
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

end

end Encounters
