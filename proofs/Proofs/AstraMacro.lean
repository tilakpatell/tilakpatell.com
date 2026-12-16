module

public import Mathlib

/-!
# The flats' clumps keep their dark far off, proved

`src/astra/surface/macro.js`'s `macroAt` (and its GLSL twin `mcMacro`) darkens the lows between the
cover's clumps by how low they are: a clump's height is `s · scan + (1 − s) · c` (the scan's own
height and the clumps' noise `c`, both in [0, 1], `s` in [0, 1]), the low is the square of one less
it, and the cover's tone and sky are `1 − dark · low` and `1 − sky · low`. Under the pixel the
scan's height is no longer seen, so the low is its mean over the scan's heights,
`a² − s · a + s² / 3` with `a = 1 − (1 − s) · c`. Over the reals:

* `far_mean`: that mean is the low averaged over a scan height uniform on [0, 1], so far turf keeps
  the darkness near turf has on average, and is not brighter;
* `low_mem`: the low lies in [0, 1];
* `tone_mem`: with `dark` in [0, 1], the tone lies in [0, 1] (the same for the sky's share);
* `tone_mono`: a higher clump is never darker.
-/

namespace AstraMacro

public section

open intervalIntegral

/-- How low a point is between the clumps. -/
noncomputable def low (s c scan : ℝ) : ℝ := (1 - s * scan - (1 - s) * c) ^ 2

/-- The same, averaged over the scan's heights. -/
noncomputable def farLow (s c : ℝ) : ℝ :=
  (1 - (1 - s) * c) ^ 2 - s * (1 - (1 - s) * c) + s ^ 2 / 3

theorem far_mean (s c : ℝ) : ∫ h in (0 : ℝ)..1, low s c h = farLow s c := by
  unfold low farLow
  have : (fun h : ℝ ↦ (1 - s * h - (1 - s) * c) ^ 2) =
      fun h ↦ (1 - (1 - s) * c) ^ 2 - 2 * (1 - (1 - s) * c) * s * h + s ^ 2 * h ^ 2 := by
    funext h; ring
  rw [this, integral_add, integral_sub, integral_const_mul, integral_const_mul, integral_pow,
    integral_id, integral_const]
  · norm_num; ring
  all_goals first
    | exact intervalIntegrable_const
    | exact (continuous_const.mul continuous_id).intervalIntegrable _ _
    | exact (continuous_const.mul (continuous_pow 2)).intervalIntegrable _ _
    | exact (continuous_const.sub (continuous_const.mul continuous_id)).intervalIntegrable _ _

theorem low_mem {s c scan : ℝ} (hs0 : 0 ≤ s) (hs1 : s ≤ 1) (hc0 : 0 ≤ c) (hc1 : c ≤ 1)
    (h0 : 0 ≤ scan) (h1 : scan ≤ 1) : 0 ≤ low s c scan ∧ low s c scan ≤ 1 := by
  unfold low
  have a : 0 ≤ s * scan + (1 - s) * c := by
    have := mul_nonneg hs0 h0; have := mul_nonneg (sub_nonneg.mpr hs1) hc0; linarith
  have b : s * scan + (1 - s) * c ≤ 1 := by
    nlinarith [mul_le_mul_of_nonneg_left h1 hs0, mul_le_mul_of_nonneg_left hc1 (sub_nonneg.mpr hs1)]
  constructor
  · positivity
  · nlinarith

theorem tone_mem {s c scan dark : ℝ} (hs0 : 0 ≤ s) (hs1 : s ≤ 1) (hc0 : 0 ≤ c) (hc1 : c ≤ 1)
    (h0 : 0 ≤ scan) (h1 : scan ≤ 1) (hd0 : 0 ≤ dark) (hd1 : dark ≤ 1) :
    0 ≤ 1 - dark * low s c scan ∧ 1 - dark * low s c scan ≤ 1 := by
  obtain ⟨l0, l1⟩ := low_mem hs0 hs1 hc0 hc1 h0 h1
  constructor
  · nlinarith [mul_le_mul hd1 l1 l0 zero_le_one]
  · nlinarith [mul_nonneg hd0 l0]

theorem tone_mono {s c dark : ℝ} (hs0 : 0 ≤ s) (hs1 : s ≤ 1) (hc1 : c ≤ 1)
    (hd : 0 ≤ dark) {scan scan' : ℝ} (h : scan ≤ scan') (h1 : scan' ≤ 1) :
    1 - dark * low s c scan ≤ 1 - dark * low s c scan' := by
  have hl : low s c scan' ≤ low s c scan := by
    unfold low
    have a : 0 ≤ 1 - s * scan' - (1 - s) * c := by
      nlinarith [mul_le_mul_of_nonneg_left h1 hs0,
        mul_le_mul_of_nonneg_left hc1 (sub_nonneg.mpr hs1)]
    have b : 1 - s * scan' - (1 - s) * c ≤ 1 - s * scan - (1 - s) * c := by
      nlinarith [mul_le_mul_of_nonneg_left h hs0]
    exact pow_le_pow_left₀ a b 2
  nlinarith [mul_le_mul_of_nonneg_left hl hd]

end

end AstraMacro
