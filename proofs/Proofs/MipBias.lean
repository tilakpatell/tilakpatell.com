module

public import Mathlib

/-!
# The map's mip bias under its spatial upscaler, proved

The classic map draws its picture at a scale `s` of the screen and brings it up with FSR1
(`src/components/universe/post.js`). Drawn at `s`, a texel's footprint on the picture is `1 / s`
times what it is on the screen, so the GPU samples a mip `log₂ (1 / s)` higher, blurrier, than the
screen wants. `src/lib/three/mipBias.js`'s `spatialBias(s)` is the bias the classic shaders add
at their samples: `max SPATIAL_FLOOR (log₂ s)` for `0 < s < 1`, else nothing. Stated over the
reals, and proved:

* `footprint_restored`: a footprint drawn at `s`, its mip plus `log₂ s`, is the screen's mip again;
* `bias_below_native`: below native the bias is `max floor (log₂ s)`, which is that `log₂ s` until
  the floor holds it;
* `bias_nonpos`, `bias_ge_floor`: the bias only ever sharpens, and never past the floor;
* `bias_native`: at native or above there is none;
* `bias_mono`: the further down the picture is drawn, the sharper the bias, never the other way.
-/

namespace MipBias

public section

/-- `mipBias.js`'s `SPATIAL_FLOOR`. -/
def floor : ℝ := -2

/-- `mipBias.js`'s `spatialBias(scale)`. -/
noncomputable def spatialBias (s : ℝ) : ℝ :=
  if 0 < s ∧ s < 1 then max floor (Real.logb 2 s) else 0

theorem footprint_restored {f s : ℝ} (hf : 0 < f) (hs : 0 < s) :
    Real.logb 2 (f / s) + Real.logb 2 s = Real.logb 2 f := by
  rw [Real.logb_div hf.ne' hs.ne']
  ring

theorem bias_below_native {s : ℝ} (h0 : 0 < s) (h1 : s < 1) :
    spatialBias s = max floor (Real.logb 2 s) := by
  simp [spatialBias, h0, h1]

theorem bias_native {s : ℝ} (h : 1 ≤ s) : spatialBias s = 0 := by
  have : ¬ (0 < s ∧ s < 1) := fun hs => absurd hs.2 (not_lt.mpr h)
  simp [spatialBias, this]

theorem logb_nonpos_of {s : ℝ} (h0 : 0 < s) (h1 : s < 1) : Real.logb 2 s ≤ 0 :=
  Real.logb_nonpos (by norm_num) h0.le h1.le

theorem bias_nonpos (s : ℝ) : spatialBias s ≤ 0 := by
  unfold spatialBias
  split_ifs with h
  · exact max_le (by norm_num [floor]) (logb_nonpos_of h.1 h.2)
  · exact le_refl 0

theorem bias_ge_floor (s : ℝ) : floor ≤ spatialBias s := by
  unfold spatialBias
  split_ifs
  · exact le_max_left _ _
  · norm_num [floor]

theorem bias_mono {s t : ℝ} (hs : 0 < s) (hst : s ≤ t) : spatialBias s ≤ spatialBias t := by
  by_cases ht : t < 1
  · have h1 : s < 1 := lt_of_le_of_lt hst ht
    rw [bias_below_native hs h1, bias_below_native (lt_of_lt_of_le hs hst) ht]
    have ht0 : 0 < t := lt_of_lt_of_le hs hst
    exact max_le_max (le_refl _) ((Real.logb_le_logb (by norm_num) hs ht0).mpr hst)
  · rw [bias_native (not_lt.mp ht)]
    exact bias_nonpos s

end

end MipBias
