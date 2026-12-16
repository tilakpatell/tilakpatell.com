module

public import Mathlib

/-!
# Where water stays on Astra's wet ground, proved

`src/astra/surface/wetmottle.js`'s `mottleAt` (and its GLSL twin `wmMottle`) says how much of a
pixel
of wet ground still holds water, and how much of it glints. The water stands to a level that rises
with the wetness, `level = wet · (1 + lift) − lift / 2`, against the surface's height there,
`q = scan + k · n + shed · steep` (`n` a ground noise); the share wet is a smoothstep falling across
`[level − e, level + e]` as `q` rises, and the share that glints is the water times a smoothstep of
the
scan's smoothness. Over the reals, with `lift`, `shed` ≥ 0 and `e` > 0:

* `water_mem`: the share wet lies in [0, 1];
* `film_le_water`: no more of the pixel glints than is wet, and the glint lies in [0, 1];
* `anti_scan`: a higher spot of the scan never holds more water: the high spots dry first;
* `anti_steep`: a steeper slope never holds more: it sheds water;
* `mono_wet`: wetter ground never holds less.
-/

namespace AstraWetMottle

public section

/-- `x` held to [0, 1]. -/
noncomputable def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

/-- Hermite's smooth step on [0, 1]. -/
noncomputable def poly (t : ℝ) : ℝ := t ^ 2 * (3 - 2 * t)

/-- GLSL's `smoothstep(lo, hi, x)` for `lo < hi`. -/
noncomputable def sstep (lo hi x : ℝ) : ℝ := poly (clamp01 ((x - lo) / (hi - lo)))

/-- The water's level at a wetness. -/
noncomputable def level (lift wet : ℝ) : ℝ := wet * (1 + lift) - lift / 2

/-- The share wet: `smoothstep(level + e, level − e, q)`, written as one less the rising step. -/
noncomputable def water (lift e wet q : ℝ) : ℝ :=
  1 - sstep (level lift wet - e) (level lift wet + e) q

/-- The surface's height against the water. -/
noncomputable def height (k shed scan n steep : ℝ) : ℝ := scan + k * n + shed * steep

/-- The share that glints. -/
noncomputable def film (lift e wet q g0 g1 smooth : ℝ) : ℝ :=
  water lift e wet q * sstep g0 g1 smooth

theorem clamp01_mem (x : ℝ) : 0 ≤ clamp01 x ∧ clamp01 x ≤ 1 := by
  unfold clamp01
  exact ⟨le_max_left _ _, max_le zero_le_one (min_le_left _ _)⟩

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y := by
  unfold clamp01
  exact max_le_max le_rfl (min_le_min le_rfl h)

theorem poly_mem {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ poly t ∧ poly t ≤ 1 := by
  unfold poly
  constructor
  · have : 0 ≤ 3 - 2 * t := by linarith
    positivity
  · nlinarith [sq_nonneg (t - 1), mul_nonneg h0 (sub_nonneg.mpr h1)]

theorem poly_mono {a b : ℝ} (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ 1) : poly a ≤ poly b := by
  have key : poly b - poly a = (b - a) * (3 * (a + b) - 2 * (a ^ 2 + a * b + b ^ 2)) := by
    unfold poly; ring
  have hq : 0 ≤ 3 * (a + b) - 2 * (a ^ 2 + a * b + b ^ 2) := by
    nlinarith [mul_nonneg ha (sub_nonneg.mpr (hab.trans hb)), mul_nonneg (ha.trans hab)
      (sub_nonneg.mpr hb), mul_nonneg ha (sub_nonneg.mpr hab), mul_nonneg ha (ha.trans hab)]
  have : 0 ≤ poly b - poly a := by rw [key]; exact mul_nonneg (sub_nonneg.mpr hab) hq
  linarith

theorem sstep_mem (lo hi x : ℝ) : 0 ≤ sstep lo hi x ∧ sstep lo hi x ≤ 1 := by
  obtain ⟨h0, h1⟩ := clamp01_mem ((x - lo) / (hi - lo))
  exact poly_mem h0 h1

theorem sstep_mono {lo hi x y : ℝ} (hl : lo < hi) (h : x ≤ y) : sstep lo hi x ≤ sstep lo hi y := by
  unfold sstep
  have hd : 0 < hi - lo := by linarith
  have hc := clamp01_mono (div_le_div_of_nonneg_right (by linarith : x - lo ≤ y - lo) hd.le)
  obtain ⟨h0, _⟩ := clamp01_mem ((x - lo) / (hi - lo))
  obtain ⟨_, h1⟩ := clamp01_mem ((y - lo) / (hi - lo))
  exact poly_mono h0 hc h1

/-- Moving the step's window down (both ends by the same amount) never lowers it. -/
theorem sstep_shift {lo hi x c : ℝ} (hl : lo < hi) (hc : 0 ≤ c) :
    sstep lo hi x ≤ sstep (lo - c) (hi - c) x := by
  unfold sstep
  have hd : 0 < hi - lo := by linarith
  have he : hi - c - (lo - c) = hi - lo := by ring
  rw [he]
  have hc' := clamp01_mono (div_le_div_of_nonneg_right (by linarith : x - lo ≤ x - (lo - c)) hd.le)
  obtain ⟨h0, _⟩ := clamp01_mem ((x - lo) / (hi - lo))
  obtain ⟨_, h1⟩ := clamp01_mem ((x - (lo - c)) / (hi - lo))
  exact poly_mono h0 hc' h1

theorem water_mem (lift e wet q : ℝ) : 0 ≤ water lift e wet q ∧ water lift e wet q ≤ 1 := by
  unfold water
  obtain ⟨h0, h1⟩ := sstep_mem (level lift wet - e) (level lift wet + e) q
  constructor <;> linarith

theorem film_le_water (lift e wet q g0 g1 smooth : ℝ) :
    film lift e wet q g0 g1 smooth ≤ water lift e wet q ∧ 0 ≤ film lift e wet q g0 g1 smooth := by
  unfold film
  obtain ⟨w0, _⟩ := water_mem lift e wet q
  obtain ⟨s0, s1⟩ := sstep_mem g0 g1 smooth
  exact ⟨mul_le_of_le_one_right w0 s1, mul_nonneg w0 s0⟩

theorem anti_q {lift e : ℝ} (he : 0 < e) (wet : ℝ) {q q' : ℝ} (h : q ≤ q') :
    water lift e wet q' ≤ water lift e wet q := by
  unfold water
  have := sstep_mono (by linarith : level lift wet - e < level lift wet + e) h
  linarith

theorem anti_scan {lift e k shed : ℝ} (he : 0 < e) (wet n steep : ℝ) {scan scan' : ℝ}
    (h : scan ≤ scan') :
    water lift e wet (height k shed scan' n steep) ≤
      water lift e wet (height k shed scan n steep) :=
  anti_q he wet (by unfold height; linarith)

theorem anti_steep {lift e k shed : ℝ} (he : 0 < e) (hs : 0 ≤ shed) (wet scan n : ℝ)
    {steep steep' : ℝ} (h : steep ≤ steep') :
    water lift e wet (height k shed scan n steep') ≤
      water lift e wet (height k shed scan n steep) :=
  anti_q he wet (by unfold height; nlinarith [mul_le_mul_of_nonneg_left h hs])

theorem mono_wet {lift e : ℝ} (hl : 0 ≤ lift) (he : 0 < e) {wet wet' : ℝ} (h : wet ≤ wet')
    (q : ℝ) : water lift e wet q ≤ water lift e wet' q := by
  unfold water
  have hc : 0 ≤ level lift wet' - level lift wet := by
    unfold level; nlinarith [mul_le_mul_of_nonneg_right h (by linarith : (0 : ℝ) ≤ 1 + lift)]
  have hs := sstep_shift (x := q) (by linarith : level lift wet' - e < level lift wet' + e) hc
  have e1 : level lift wet' - e - (level lift wet' - level lift wet) = level lift wet - e := by ring
  have e2 : level lift wet' + e - (level lift wet' - level lift wet) = level lift wet + e := by ring
  rw [e1, e2] at hs
  linarith

end

end AstraWetMottle
