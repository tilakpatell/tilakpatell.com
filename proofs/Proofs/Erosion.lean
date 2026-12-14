module

public import Mathlib

/-!
# Astra's erosion field on the flight's ground, proved

`src/components/expanse/flight/astraErosion.js` lays Astra's eroded tile on a planet's sphere and
leans the ground's light by its height. Three sums in its GLSL are maths enough to get wrong.
Stated over the reals, and proved:

* the smooth filter (`asReliefTap`, a cubic B-spline in four bilinear taps). For a place `f` of
  the way across a texel, `0 ≤ f ≤ 1`: the four weights are never below nought and make one
  (`weights_nonneg`, `weights_sum`), so the height read is a mean of the sixteen texels round it and
  never outside the tile's own range (`mean_le`, `le_mean`); each pair of them is read with one
  bilinear tap, placed between its two texels (`tap0_mem`, `tap1_mem`), and that one tap gives the
  pair's two weights exactly (`tap0_pair`, `tap1_pair`);
* a fragment's place on the sphere (`asErosion`): `up · cos t + (east · x − north · z) · sin t / d`
  for an orthonormal frame, `d` the way from the chart's spot and `t` that way in radii, is a unit
  vector (`place_unit`), the same point `lib/land/flight/sphere.js`'s `chartOf` walks to;
* the lean (`asWorn`): a slope `g` softened to `g / √(1 + g² / 4)` is never over 2, whatever the
  field, and for a slope uphill never over the slope itself (`lean_lt_two`, `lean_le`);
* the footprint the field is read at, the mean `√(a b)` of a pixel's two axes, lies between them
  (`footprint_between`).
-/

namespace Erosion

public section

/-- The B-spline's four weights at `f` of the way across a texel (`asReliefTap`'s `w0 … w3`). -/
noncomputable def w0 (f : ℝ) : ℝ := (1 - f) ^ 3 / 6
noncomputable def w1 (f : ℝ) : ℝ := (3 * f ^ 3 - 6 * f ^ 2 + 4) / 6
noncomputable def w3 (f : ℝ) : ℝ := f ^ 3 / 6
/-- The shader's `w2 = 1 − w0 − w1 − w3`. -/
noncomputable def w2 (f : ℝ) : ℝ := 1 - w0 f - w1 f - w3 f

theorem w2_eq (f : ℝ) : w2 f = (-3 * f ^ 3 + 3 * f ^ 2 + 3 * f + 1) / 6 := by
  unfold w2 w0 w1 w3
  ring

theorem weights_sum (f : ℝ) : w0 f + w1 f + w2 f + w3 f = 1 := by
  unfold w2
  ring

theorem w0_nonneg {f : ℝ} (h1 : f ≤ 1) : 0 ≤ w0 f := by
  unfold w0
  have : 0 ≤ 1 - f := by linarith
  positivity

theorem w3_nonneg {f : ℝ} (h0 : 0 ≤ f) : 0 ≤ w3 f := by
  unfold w3
  positivity

theorem w1_pos {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) : 0 < w1 f := by
  unfold w1
  have : 0 ≤ f ^ 2 * (1 - f) := mul_nonneg (sq_nonneg f) (by linarith)
  have : 0 ≤ f ^ 3 := by positivity
  nlinarith [sq_nonneg f, mul_nonneg h0 (sub_nonneg.mpr h1)]

theorem w2_pos {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) : 0 < w2 f := by
  rw [w2_eq]
  have : 0 ≤ f ^ 2 * (1 - f) := mul_nonneg (sq_nonneg f) (by linarith)
  nlinarith [sq_nonneg f, mul_nonneg h0 (sub_nonneg.mpr h1)]

theorem weights_nonneg {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) :
    0 ≤ w0 f ∧ 0 ≤ w1 f ∧ 0 ≤ w2 f ∧ 0 ≤ w3 f :=
  ⟨w0_nonneg h1, (w1_pos h0 h1).le, (w2_pos h0 h1).le, w3_nonneg h0⟩

/-- Four texels read by the filter's weights. -/
noncomputable def mean (f a b c d : ℝ) : ℝ := w0 f * a + w1 f * b + w2 f * c + w3 f * d

/-- The read is never over the highest of the texels it reads. -/
theorem mean_le {f a b c d m : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1)
    (ha : a ≤ m) (hb : b ≤ m) (hc : c ≤ m) (hd : d ≤ m) : mean f a b c d ≤ m := by
  obtain ⟨p0, p1, p2, p3⟩ := weights_nonneg h0 h1
  have hm : w0 f * m + w1 f * m + w2 f * m + w3 f * m = m := by
    linear_combination m * weights_sum f
  unfold mean
  linarith [mul_le_mul_of_nonneg_left ha p0, mul_le_mul_of_nonneg_left hb p1,
    mul_le_mul_of_nonneg_left hc p2, mul_le_mul_of_nonneg_left hd p3]

/-- Nor under the lowest. -/
theorem le_mean {f a b c d m : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1)
    (ha : m ≤ a) (hb : m ≤ b) (hc : m ≤ c) (hd : m ≤ d) : m ≤ mean f a b c d := by
  obtain ⟨p0, p1, p2, p3⟩ := weights_nonneg h0 h1
  have hm : w0 f * m + w1 f * m + w2 f * m + w3 f * m = m := by
    linear_combination m * weights_sum f
  unfold mean
  linarith [mul_le_mul_of_nonneg_left ha p0, mul_le_mul_of_nonneg_left hb p1,
    mul_le_mul_of_nonneg_left hc p2, mul_le_mul_of_nonneg_left hd p3]

/-- The first tap's place between its two texels: `w1 / (w0 + w1)`. -/
noncomputable def tap0 (f : ℝ) : ℝ := w1 f / (w0 f + w1 f)
/-- The second's: `w3 / (w2 + w3)`. -/
noncomputable def tap1 (f : ℝ) : ℝ := w3 f / (w2 f + w3 f)

theorem tap0_mem {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) : 0 ≤ tap0 f ∧ tap0 f ≤ 1 := by
  have p0 := w0_nonneg h1
  have p1 := w1_pos h0 h1
  have hg : 0 < w0 f + w1 f := by linarith
  unfold tap0
  exact ⟨div_nonneg p1.le hg.le, (div_le_one hg).mpr (by linarith)⟩

theorem tap1_mem {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) : 0 ≤ tap1 f ∧ tap1 f ≤ 1 := by
  have p2 := w2_pos h0 h1
  have p3 := w3_nonneg h0
  have hg : 0 < w2 f + w3 f := by linarith
  unfold tap1
  exact ⟨div_nonneg p3 hg.le, (div_le_one hg).mpr (by linarith)⟩

/-- One bilinear read at `tap0`, weighed by the pair's sum, is the pair's own two weights. -/
theorem tap0_pair {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) (a b : ℝ) :
    (w0 f + w1 f) * ((1 - tap0 f) * a + tap0 f * b) = w0 f * a + w1 f * b := by
  have hg : w0 f + w1 f ≠ 0 := by
    have := w0_nonneg h1
    have := w1_pos h0 h1
    linarith
  unfold tap0
  field_simp
  ring

theorem tap1_pair {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) (c d : ℝ) :
    (w2 f + w3 f) * ((1 - tap1 f) * c + tap1 f * d) = w2 f * c + w3 f * d := by
  have hg : w2 f + w3 f ≠ 0 := by
    have := w2_pos h0 h1
    have := w3_nonneg h0
    linarith
  unfold tap1
  field_simp
  ring

/-- A fragment's place on the unit sphere, by coordinates: the frame's three axes are unit and
square to each other, `(x, z)` its place on the chart, `d` its way from the spot. -/
theorem place_unit {ux uy uz ex ey ez nx ny nz x z d t : ℝ}
    (hu : ux ^ 2 + uy ^ 2 + uz ^ 2 = 1) (he : ex ^ 2 + ey ^ 2 + ez ^ 2 = 1)
    (hn : nx ^ 2 + ny ^ 2 + nz ^ 2 = 1)
    (hue : ux * ex + uy * ey + uz * ez = 0) (hun : ux * nx + uy * ny + uz * nz = 0)
    (hen : ex * nx + ey * ny + ez * nz = 0)
    (hd : 0 < d) (hxz : x ^ 2 + z ^ 2 = d ^ 2) :
    (ux * Real.cos t + (ex * x - nx * z) * (Real.sin t / d)) ^ 2
      + (uy * Real.cos t + (ey * x - ny * z) * (Real.sin t / d)) ^ 2
      + (uz * Real.cos t + (ez * x - nz * z) * (Real.sin t / d)) ^ 2 = 1 := by
  have hcs := Real.sin_sq_add_cos_sq t
  have hk : (Real.sin t / d) ^ 2 * d ^ 2 = Real.sin t ^ 2 := by
    field_simp
  set k := Real.sin t / d with hkdef
  set c := Real.cos t
  have expand :
      (ux * c + (ex * x - nx * z) * k) ^ 2 + (uy * c + (ey * x - ny * z) * k) ^ 2
        + (uz * c + (ez * x - nz * z) * k) ^ 2
      = (ux ^ 2 + uy ^ 2 + uz ^ 2) * c ^ 2
        + 2 * c * k * (x * (ux * ex + uy * ey + uz * ez) - z * (ux * nx + uy * ny + uz * nz))
        + k ^ 2 * (x ^ 2 * (ex ^ 2 + ey ^ 2 + ez ^ 2) + z ^ 2 * (nx ^ 2 + ny ^ 2 + nz ^ 2)
          - 2 * x * z * (ex * nx + ey * ny + ez * nz)) := by
    ring
  rw [expand, hu, he, hn, hue, hun, hen]
  have : k ^ 2 * (x ^ 2 * 1 + z ^ 2 * 1 - 2 * x * z * 0) = Real.sin t ^ 2 := by
    rw [← hk, ← hxz]
    ring
  nlinarith [this, hcs]

/-- The lean: a slope softened by its own size. -/
noncomputable def lean (g : ℝ) : ℝ := g / Real.sqrt (1 + g ^ 2 / 4)

theorem lean_le {g : ℝ} (hg : 0 ≤ g) : lean g ≤ g := by
  unfold lean
  have h1 : (1 : ℝ) ≤ Real.sqrt (1 + g ^ 2 / 4) := by
    rw [show (1 : ℝ) = Real.sqrt 1 by simp]
    exact Real.sqrt_le_sqrt (by nlinarith [sq_nonneg g])
  exact div_le_self hg h1

theorem lean_lt_two (g : ℝ) : lean g < 2 := by
  unfold lean
  have hpos : 0 < Real.sqrt (1 + g ^ 2 / 4) := Real.sqrt_pos.mpr (by nlinarith [sq_nonneg g])
  rw [div_lt_iff₀ hpos]
  have h : g / 2 < Real.sqrt (1 + g ^ 2 / 4) := by
    apply Real.lt_sqrt_of_sq_lt
    nlinarith [sq_nonneg g]
  linarith

/-- The footprint the field is read at, between a pixel's two axes. -/
theorem footprint_between {a b : ℝ} (ha : 0 ≤ a) (hab : a ≤ b) :
    a ≤ Real.sqrt (a * b) ∧ Real.sqrt (a * b) ≤ b := by
  have hb : 0 ≤ b := le_trans ha hab
  constructor
  · apply Real.le_sqrt_of_sq_le
    nlinarith
  · rw [Real.sqrt_le_left hb]
    nlinarith

end

end Erosion
