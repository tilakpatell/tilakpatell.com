module

public import Mathlib

/-!
# A star's shadow edge, from its size, proved

`src/lib/three/light/starShadow.js` draws the key's shadow edge with percentage-closer soft shadows:
a star of angular radius `θ` past an edge a gap `g` in front of a face lights it through a band
`2 · g · tan θ` wide (`penumbraWidth`). Over the reals, with `0 ≤ θ < π / 2`:

* `band_nonneg`, `band_contact`: the band is never negative, and nothing where the caster touches;
* `band_mono_gap`, `band_mono_star`: it widens with the gap and with the star;
* `scale_cube`: in the box `heroShadow.js` fits (a cube: its depth is its width) the band's radius
  a unit of normalised depth is `tan θ` itself (`penumbraScale`);
* `blocker_within_search`: a blocker is between the box's near face and the pixel, so its gap is
  at most the pixel's depth from that face, and its band within the search's reach
  (`searchRadius`, before the clamps);
* `filter_within_search`, `filter_least`: the clamped filter radius (`filterRadius`) never passes
  the search's, and never falls under the least band when that is within the search.
-/

namespace StarShadow

public section

open Real

/-- The band's width: `2 · g · tan θ`. -/
noncomputable def band (g θ : ℝ) : ℝ := 2 * g * tan θ

theorem tan_nonneg_of {θ : ℝ} (h0 : 0 ≤ θ) (h1 : θ < π / 2) : 0 ≤ tan θ :=
  tan_nonneg_of_nonneg_of_le_pi_div_two h0 h1.le

theorem band_nonneg {g θ : ℝ} (hg : 0 ≤ g) (h0 : 0 ≤ θ) (h1 : θ < π / 2) :
    0 ≤ band g θ := by
  unfold band
  have := tan_nonneg_of h0 h1
  positivity

theorem band_contact (θ : ℝ) : band 0 θ = 0 := by
  simp [band]

theorem band_mono_gap {g₁ g₂ θ : ℝ} (hg : g₁ ≤ g₂) (h0 : 0 ≤ θ) (h1 : θ < π / 2) :
    band g₁ θ ≤ band g₂ θ := by
  unfold band
  have := tan_nonneg_of h0 h1
  nlinarith

theorem band_mono_star {g θ₁ θ₂ : ℝ} (hg : 0 ≤ g) (h0 : 0 ≤ θ₁) (h12 : θ₁ ≤ θ₂)
    (h2 : θ₂ < π / 2) : band g θ₁ ≤ band g θ₂ := by
  unfold band
  have hpi : 0 < π / 2 := by positivity
  have ht : tan θ₁ ≤ tan θ₂ := by
    rcases h12.lt_or_eq with h | h
    · exact le_of_lt
        (strictMonoOn_tan ⟨by linarith, by linarith⟩ ⟨by linarith, h2⟩ h)
    · rw [h]
  have : 0 ≤ 2 * g := by positivity
  exact mul_le_mul_of_nonneg_left ht this

/-- The band's radius in the map's UV a unit of normalised depth: half the band over a depth `d`,
over the box's width `w`. -/
noncomputable def scale (θ d w : ℝ) : ℝ := band d θ / 2 / w

theorem scale_cube {θ w : ℝ} (hw : w ≠ 0) : scale θ w w = tan θ := by
  unfold scale band
  field_simp

theorem blocker_within_search {gap z k : ℝ} (hk : 0 ≤ k) (hgap : gap ≤ z) :
    gap * k ≤ z * k :=
  mul_le_mul_of_nonneg_right hgap hk

/-- The clamped radii: the search's at least `least` and at most `most`; the filter's at least
`least` and at most the search's. -/
noncomputable def search (z k least most : ℝ) : ℝ := min most (max least (z * k))
noncomputable def filter (gap k least s : ℝ) : ℝ := min s (max least (gap * k))

theorem filter_within_search (gap k least s : ℝ) : filter gap k least s ≤ s :=
  min_le_left _ _

theorem filter_least {gap k least s : ℝ} (h : least ≤ s) : least ≤ filter gap k least s :=
  le_min h (le_max_left _ _)

end

end StarShadow
