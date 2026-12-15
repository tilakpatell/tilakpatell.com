module

public import Mathlib

/-!
# A footprint's seat on a slope, proved

`src/lib/land/flight/seat.js`'s `seatOn` reads the ground at a footprint's middle and at `n` points
round its rim of radius `r`, and puts the foot at the lowest found less `gap`, where `c` is
`cos (π / n)`, the rise found is `R` (highest found less lowest found) and
`gap = R / (2 c) · (1 − c)`.

On a plane of slope `s` (the ground `mid + s · d` at a signed distance `d` along the fall line), the
lowest point under the rim is `mid − r · s`. Round the rim some point lies within `π / n` of the
fall line both ways, so the lowest found is at most `mid − r · s · c` and the rise found at least
`2 · r · s · c`. Stated with those as hypotheses, its constants as variables:

* `gap_nonneg`: the foot only ever goes deeper than the lowest found, never up;
* `seat_le_lowest`: the foot is at or under the plane's lowest point under the footprint, so no
  edge of it hangs in the air, however the rim's points fall.
-/

namespace SeatGap

public section

/-- `seatOn`'s gap for a rise found `R` and `c = cos (π / n)`. -/
noncomputable def gap (R c : ℝ) : ℝ := R / (2 * c) * (1 - c)

theorem gap_nonneg {R c : ℝ} (hR : 0 ≤ R) (hc : 0 < c) (hc1 : c ≤ 1) : 0 ≤ gap R c := by
  unfold gap
  exact mul_nonneg (div_nonneg hR (by linarith)) (by linarith)

theorem seat_le_lowest {mid r s c low R : ℝ} (hc : 0 < c) (hc1 : c ≤ 1)
    (hlow : low ≤ mid - r * s * c) (hR : 2 * r * s * c ≤ R) :
    low - gap R c ≤ mid - r * s := by
  unfold gap
  have h2c : 0 < 2 * c := by linarith
  have hrs : r * s ≤ R / (2 * c) := by
    rw [le_div_iff₀ h2c]
    linarith
  have h1c : 0 ≤ 1 - c := by linarith
  have : r * s * (1 - c) ≤ R / (2 * c) * (1 - c) := mul_le_mul_of_nonneg_right hrs h1c
  nlinarith
end

end SeatGap
