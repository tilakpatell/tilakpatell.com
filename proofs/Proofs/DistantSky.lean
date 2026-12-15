module

public import Mathlib
public import Proofs.Sky

/-!
# The size of a disc as a ship approaches

`skyRadius` in `src/lib/space/apparent.js` gives a disc a fraction `s` of its radius in the
distance and its full radius up close. The near share `k` lies in [0, 1] by
`Sky.smooth_bounds`. The bounds hold for every distant scale from zero to one.
-/

namespace DistantSky

public section

/-- `skyRadius` with body radius `r`, distant scale `s` and near share `k`. -/
noncomputable def radius (r s k : ℝ) : ℝ := r * (s + (1 - s) * k)

theorem radius_far (r s : ℝ) : radius r s 0 = r * s := by
  simp [radius]

theorem radius_near (r s : ℝ) : radius r s 1 = r := by
  unfold radius
  ring

theorem radius_mono {r s k l : ℝ} (hr : 0 ≤ r) (hs : s ≤ 1) (h : k ≤ l) :
    radius r s k ≤ radius r s l :=
  mul_le_mul_of_nonneg_left
    (add_le_add_right (mul_le_mul_of_nonneg_left h (sub_nonneg.mpr hs)) s) hr

theorem radius_bounds {r s k : ℝ} (hr : 0 ≤ r) (hs : s ≤ 1) (hk : 0 ≤ k) (hk' : k ≤ 1) :
    r * s ≤ radius r s k ∧ radius r s k ≤ r := by
  constructor
  · rw [← radius_far]
    exact radius_mono hr hs hk
  · exact (radius_mono hr hs hk').trans_eq (radius_near r s)

/-- `skyRadius(r, d, near, s)` never grows as the ship moves away. -/
theorem radius_anti {r s d e near : ℝ} (hr : 0 ≤ r) (hs : s ≤ 1) (hn : 0 < near) (h : d ≤ e) :
    radius r s (1 - Sky.smooth near (2 * near) e) ≤
      radius r s (1 - Sky.smooth near (2 * near) d) :=
  radius_mono hr hs (sub_le_sub_left (Sky.smooth_mono (by linarith) h) 1)

/-- At a fixed distance, the area of the disc grows with its near share. -/
theorem area_mono {r s k l : ℝ} (hr : 0 ≤ r) (hs : 0 ≤ s) (hs' : s ≤ 1) (hk : 0 ≤ k)
    (h : k ≤ l) :
    Real.pi * radius r s k ^ 2 ≤ Real.pi * radius r s l ^ 2 := by
  have h₀ : 0 ≤ radius r s k :=
    mul_nonneg hr (add_nonneg hs (mul_nonneg (sub_nonneg.mpr hs') hk))
  exact mul_le_mul_of_nonneg_left (pow_le_pow_left₀ h₀ (radius_mono hr hs' h) 2) Real.pi_pos.le

end

end DistantSky
