module

public import Mathlib

/-!
# The ground's relief per pixel, proved

`src/components/expanse/flight/astraParallax.js` follows the eye's ray down into a scan's own
height (`asDig`) and a second ray from the point seen toward the sun, and
`astraStone.js`'s patch says how deep the relief is. Stated over the reals, and proved:

* the crossing (`hit = mix(before, t, gapBefore / (gapBefore − gap))`): with the ray over the
  surface at the step before (`0 < gapBefore`) and at or under it at this one (`gap ≤ 0`), the
  share is in `(0, 1]` (`share_mem`), the point lies between the two steps (`hit_between`), so it
  is never past the relief's floor (`hit_mem`), and it is where the straight line through the two
  gaps is nought (`crossing`);
* the depth (`min(asDeep.x, asDeep.y * scale)`, a share of a tile, with `scale` tiles a metre):
  in metres it is never over the most the scan allows (`depth_capped`);
* the run (`-lean * deep * hit`): with the eye's direction a unit vector and the surface's lean
  toward it held at `least` or more, a ray's run along the ground is never over the depth
  divided by `least` (`run_le`);
* the sun's ray (`up = here + (1 − here) · s`): it rises from the point seen and never past the
  top (`sun_ray_mem`);
* the shadow (`lit = 1 − clamp(shade · k, 0, 1)`): in `[0, 1]` (`lit_mem`).
-/

namespace Parallax

public section

/-- The share of the last step at which the ray meets the surface. -/
noncomputable def share (gb g : ℝ) : ℝ := gb / (gb - g)

theorem share_mem {gb g : ℝ} (hb : 0 < gb) (hg : g ≤ 0) : 0 < share gb g ∧ share gb g ≤ 1 := by
  have hd : 0 < gb - g := by linarith
  unfold share
  exact ⟨div_pos hb hd, (div_le_one hd).mpr (by linarith)⟩

/-- GLSL's `mix`. -/
def mix (a b u : ℝ) : ℝ := a + (b - a) * u

theorem hit_between {before t gb g : ℝ} (ht : before ≤ t) (hb : 0 < gb) (hg : g ≤ 0) :
    before ≤ mix before t (share gb g) ∧ mix before t (share gb g) ≤ t := by
  obtain ⟨h0, h1⟩ := share_mem hb hg
  unfold mix
  constructor
  · nlinarith [mul_nonneg (sub_nonneg.mpr ht) h0.le]
  · nlinarith [mul_le_mul_of_nonneg_left h1 (sub_nonneg.mpr ht)]

theorem hit_mem {before t gb g : ℝ} (h0 : 0 ≤ before) (ht : before ≤ t) (h1 : t ≤ 1)
    (hb : 0 < gb) (hg : g ≤ 0) :
    0 ≤ mix before t (share gb g) ∧ mix before t (share gb g) ≤ 1 := by
  obtain ⟨hl, hu⟩ := hit_between ht hb hg
  exact ⟨le_trans h0 hl, le_trans hu h1⟩

/-- The crossing is where the line through the two gaps is nought. -/
theorem crossing {gb g : ℝ} (hb : 0 < gb) (hg : g ≤ 0) : mix gb g (share gb g) = 0 := by
  have hd : gb - g ≠ 0 := by
    have : 0 < gb - g := by linarith
    exact this.ne'
  unfold mix share
  field_simp
  ring

/-- The relief's depth in metres is never over the most the scan allows. -/
theorem depth_capped {amount most scale : ℝ} (hs : 0 < scale) :
    min amount (most * scale) / scale ≤ most := by
  rw [div_le_iff₀ hs]
  exact min_le_right _ _

/-- A ray's run along the ground: the eye's direction along the ground is no longer than one, the
surface leans toward the eye by `least` or more, and the ray stops `hit` of the way down. -/
theorem run_le {v nv least deep hit : ℝ} (hv : |v| ≤ 1) (hl : 0 < least) (hnv : least ≤ nv)
    (hd : 0 ≤ deep) (h0 : 0 ≤ hit) (h1 : hit ≤ 1) : |v / nv * deep * hit| ≤ deep / least := by
  have hnv0 : 0 < nv := lt_of_lt_of_le hl hnv
  have hlean : |v / nv| ≤ 1 / least := by
    rw [abs_div, abs_of_pos hnv0]
    calc |v| / nv ≤ 1 / nv := div_le_div_of_nonneg_right hv hnv0.le
      _ ≤ 1 / least := one_div_le_one_div_of_le hl hnv
  rw [abs_mul, abs_mul, abs_of_nonneg hd, abs_of_nonneg h0]
  calc |v / nv| * deep * hit ≤ 1 / least * deep * 1 := by
        apply mul_le_mul _ h1 h0 (by positivity)
        exact mul_le_mul_of_nonneg_right hlean hd
    _ = deep / least := by ring

/-- The sun's ray rises from the point seen and never past the top. -/
theorem sun_ray_mem {here s : ℝ} (hh : here ≤ 1) (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    here ≤ here + (1 - here) * s ∧ here + (1 - here) * s ≤ 1 := by
  have hr : 0 ≤ 1 - here := by linarith
  constructor
  · nlinarith [mul_nonneg hr h0]
  · nlinarith [mul_le_mul_of_nonneg_left h1 hr]

/-- GLSL's `clamp(x, 0, 1)`. -/
noncomputable def clamp01 (x : ℝ) : ℝ := min (max x 0) 1

/-- The share of the sun that reaches the point seen. -/
theorem lit_mem (x : ℝ) : 0 ≤ 1 - clamp01 x ∧ 1 - clamp01 x ≤ 1 := by
  unfold clamp01
  constructor
  · linarith [min_le_right (max x 0) 1]
  · have : 0 ≤ min (max x 0) 1 := le_min (le_max_right _ _) (by norm_num)
    linarith

end

end Parallax
