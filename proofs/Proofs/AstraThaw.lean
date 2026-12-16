module

public import Mathlib

/-!
# Where Astra's snow thaws first, proved

`src/astra/surface/thaw.js`'s `thawShare` (and its GLSL twin `twThaw`) says how much of a pixel a
thinning snow pack still covers. Its snow's local depth `d` is cut against a ground-anchored noise
`n`: what is left of the snow is
`left = d · deep − stone · (scan − ½) − bump · max 0 sun · (1 − d)`,
and the share is a smoothstep of `left` across `[n − e, n + e]`; no snow is none, and a full pack
covers everything. Over the reals, with `deep`, `stone`, `bump` ≥ 0 and `e` > 0:

* `share_mem`: the share lies in [0, 1];
* `mono_depth`: a deeper pack never covers less;
* `anti_scan`: a stone (a higher scan) never holds more snow than the ground round it: melt opens
  round stones first;
* `anti_sun`: a bump facing the sun more never holds more snow: sun-facing bumps open first.
-/

namespace AstraThaw

public section

/-- `x` held to [0, 1]. -/
noncomputable def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

/-- Hermite's smooth step on [0, 1]. -/
noncomputable def poly (t : ℝ) : ℝ := t ^ 2 * (3 - 2 * t)

/-- GLSL's `smoothstep(lo, hi, x)`. -/
noncomputable def sstep (lo hi x : ℝ) : ℝ := poly (clamp01 ((x - lo) / (hi - lo)))

/-- What is left of the snow against the noise. -/
noncomputable def left (deep stone bump d scan sun : ℝ) : ℝ :=
  d * deep - stone * (scan - 1 / 2) - bump * max 0 sun * (1 - d)

/-- The share of the pixel under snow. -/
noncomputable def share (deep stone bump n e d scan sun : ℝ) : ℝ :=
  if d ≤ 0 then 0 else if 1 ≤ d then 1
  else sstep (n - e) (n + e) (left deep stone bump d scan sun)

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
  unfold poly
  have key : poly b - poly a = (b - a) * (3 * (a + b) - 2 * (a ^ 2 + a * b + b ^ 2)) := by
    unfold poly; ring
  have hq : 0 ≤ 3 * (a + b) - 2 * (a ^ 2 + a * b + b ^ 2) := by
    nlinarith [mul_nonneg ha (sub_nonneg.mpr (hab.trans hb)), mul_nonneg (ha.trans hab)
      (sub_nonneg.mpr hb), mul_nonneg ha (sub_nonneg.mpr hab), mul_nonneg ha (ha.trans hab)]
  have : 0 ≤ poly b - poly a := by rw [key]; exact mul_nonneg (sub_nonneg.mpr hab) hq
  unfold poly at this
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

theorem share_mem (deep stone bump n e d scan sun : ℝ) :
    0 ≤ share deep stone bump n e d scan sun ∧ share deep stone bump n e d scan sun ≤ 1 := by
  unfold share
  split_ifs
  · exact ⟨le_rfl, zero_le_one⟩
  · exact ⟨zero_le_one, le_rfl⟩
  · exact sstep_mem _ _ _

theorem left_mono_depth {deep stone bump : ℝ} (hd : 0 ≤ deep) (hb : 0 ≤ bump)
    {d d' : ℝ} (h : d ≤ d') (scan sun : ℝ) :
    left deep stone bump d scan sun ≤ left deep stone bump d' scan sun := by
  unfold left
  have := mul_nonneg hb (le_max_left 0 sun)
  nlinarith [mul_le_mul_of_nonneg_left h hd, mul_le_mul_of_nonneg_left h this]

theorem mono_depth {deep stone bump n e : ℝ} (hd : 0 ≤ deep) (hb : 0 ≤ bump) (he : 0 < e)
    {d d' : ℝ} (h : d ≤ d') (scan sun : ℝ) :
    share deep stone bump n e d scan sun ≤ share deep stone bump n e d' scan sun := by
  have hl : n - e < n + e := by linarith
  obtain ⟨m0, m1⟩ := share_mem deep stone bump n e d' scan sun
  by_cases h0 : d ≤ 0
  · have : share deep stone bump n e d scan sun = 0 := by simp [share, h0]
    rw [this]; exact m0
  by_cases h1' : 1 ≤ d'
  · have : share deep stone bump n e d' scan sun = 1 := by
      simp [share, h1', show ¬ d' ≤ 0 from fun c ↦ h0 (h.trans c)]
    rw [this]; exact (share_mem deep stone bump n e d scan sun).2
  have h1 : ¬ 1 ≤ d := fun c ↦ h1' (c.trans h)
  have h0' : ¬ d' ≤ 0 := fun c ↦ h0 (h.trans c)
  have e1 : share deep stone bump n e d scan sun =
      sstep (n - e) (n + e) (left deep stone bump d scan sun) := by simp [share, h0, h1]
  have e2 : share deep stone bump n e d' scan sun =
      sstep (n - e) (n + e) (left deep stone bump d' scan sun) := by simp [share, h0', h1']
  rw [e1, e2]
  exact sstep_mono hl (left_mono_depth hd hb h scan sun)

theorem anti_scan {deep stone bump n e : ℝ} (hs : 0 ≤ stone) (he : 0 < e) (d : ℝ)
    {scan scan' : ℝ} (h : scan ≤ scan') (sun : ℝ) :
    share deep stone bump n e d scan' sun ≤ share deep stone bump n e d scan sun := by
  unfold share
  split_ifs
  · exact le_rfl
  · exact le_rfl
  · apply sstep_mono (by linarith)
    unfold left
    nlinarith [mul_le_mul_of_nonneg_left h hs]

theorem anti_sun {deep stone bump n e : ℝ} (hb : 0 ≤ bump) (he : 0 < e) {d : ℝ} (scan : ℝ)
    {sun sun' : ℝ} (h : sun ≤ sun') :
    share deep stone bump n e d scan sun' ≤ share deep stone bump n e d scan sun := by
  unfold share
  split_ifs with h0 h1
  · exact le_rfl
  · exact le_rfl
  · apply sstep_mono (by linarith)
    unfold left
    have hm : max 0 sun ≤ max 0 sun' := max_le_max le_rfl h
    have hd : 0 ≤ 1 - d := by linarith [not_le.mp h1]
    nlinarith [mul_le_mul_of_nonneg_left hm hb, mul_nonneg hb hd,
      mul_le_mul_of_nonneg_right (mul_le_mul_of_nonneg_left hm hb) hd]

end

end AstraThaw
