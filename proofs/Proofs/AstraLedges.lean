module

public import Mathlib

/-!
# The strata's ledges and their shadows, proved

`src/astra/surface/ledges.js` (and its GLSL twin `lgLedges`) builds a cliff's strata as relief: a
hard bed stands out of the face, the soft bed under it is cut back. Over the reals:

* `band_height` and `band_mono`: a ledge standing `p` out past a point under it throws its shadow
  down the face `p · rise / across` (the sun's rise over its approach to the face, both positive):
  a point that far or less under the lip is in the shadow, and the band is taller as the sun climbs
  and as the ledge stands further out;
* `share_mem`: the soft shadow's share (`clamp01 (½ + clear / (k · t))`) lies in [0, 1];
* `sky_mem`: the ambient light left under the ledges, `bounce + (1 − bounce) · s` with `s` the sine
  of the lowest angle to a lip (in [0, 1]) and `bounce` in [0, 1], lies in [bounce, 1].
-/

namespace AstraLedges

public section

/-- `x` held to [0, 1]. -/
noncomputable def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

/-- How far out of the face the sun's ray from a point is, `dz` up the face (`across / rise` a
metre up). -/
noncomputable def rayOut (across rise dz : ℝ) : ℝ := dz * across / rise

/-- The shadow band's height under a ledge standing `p` out past the point. -/
noncomputable def band (p across rise : ℝ) : ℝ := p * rise / across

/-- A point `dz` under the lip is in the ledge's shadow when the ray has not yet cleared it. -/
theorem band_height {p across rise dz : ℝ} (ha : 0 < across) (hr : 0 < rise) :
    rayOut across rise dz < p ↔ dz < band p across rise := by
  unfold rayOut band
  rw [div_lt_iff₀ hr, lt_div_iff₀ ha]

theorem band_mono {p p' across rise rise' : ℝ} (ha : 0 < across) (hp : 0 ≤ p) (hpp : p ≤ p')
    (hr : 0 ≤ rise) (hrr : rise ≤ rise') : band p across rise ≤ band p' across rise' := by
  unfold band
  apply div_le_div_of_nonneg_right _ ha.le
  exact mul_le_mul hpp hrr hr (hp.trans hpp)

theorem share_mem (x : ℝ) : 0 ≤ clamp01 x ∧ clamp01 x ≤ 1 := by
  unfold clamp01
  exact ⟨le_max_left _ _, max_le zero_le_one (min_le_left _ _)⟩

theorem sky_mem {bounce s : ℝ} (hb1 : bounce ≤ 1) (hs0 : 0 ≤ s) (hs1 : s ≤ 1) :
    bounce ≤ bounce + (1 - bounce) * s ∧ bounce + (1 - bounce) * s ≤ 1 := by
  have h := sub_nonneg.mpr hb1
  constructor
  · nlinarith [mul_nonneg h hs0]
  · nlinarith [mul_le_mul_of_nonneg_left hs1 h]

end

end AstraLedges
