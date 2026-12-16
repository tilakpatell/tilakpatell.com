module

public import Mathlib

/-!
# A crater's profile joins at its rim and stays within its floor and rim, proved

`src/astra/landforms.js`'s `craterProfile` (and the shader's `trCraterProfile`) gives a crater's
height over its width at `x` rim radii from its centre. Inside the rim it is a bowl over a flat
floor of radius `a`: `-F + (F + L) · ((x − a)/(1 − a))²`, with `F ≥ 0` the floor's depth under the
old ground and `L ≥ 0` the rim's height over it. Outside it is ejecta, thinning as the cube of the
distance: `L / x³` (McGetchin 1973), which a fade then takes to nothing. Age wears the rim to
`L · (1 − ⅘ w)` for a wear `w` in [0, 1]. Each octave of the lattice holds craters half the size of
the last, and a ray's march keeps clear of every rim stacked on the next. Over the reals:

* `bowl_at_floor`, `bowl_at_rim`, `ejecta_at_rim`: the bowl starts at the floor and meets the
  ejecta at the rim's height, so there is no step at the rim;
* `bowl_mem`: between the floor's edge and the rim the bowl lies between the floor and the rim;
* `ejecta_mem`: outside the rim the ejecta lies between the old ground and the rim's height;
* `crest_at_wall`, `crest_at_ejecta`, `crest_leaves_wall`, `crest_meets_ejecta`: the rounded crest,
  a cubic between the wall's end and the ejecta's start, meets each in height and, to second
  order, in slope: no step and no crease where it joins;
* `worn_lip`: a worn rim keeps between a fifth of its height and all of it, never negative;
* `stacked_le`: rims of height `c`, `c/2`, `c/4`, … stacked through any number of octaves stand
  no higher than `2c`: the bound the march is given (`formBound`).
-/

namespace CraterProfile

public section

/-- Inside the rim: a bowl over a flat floor of radius `a`. -/
noncomputable def bowl (F L a x : ℝ) : ℝ := -F + (F + L) * ((x - a) / (1 - a)) ^ 2

/-- Outside the rim: ejecta thinning as the cube of the distance. -/
noncomputable def ejecta (L x : ℝ) : ℝ := L / x ^ 3

theorem bowl_at_floor (F L a : ℝ) : bowl F L a a = -F := by
  unfold bowl; simp

theorem bowl_at_rim {a : ℝ} (ha : a < 1) (F L : ℝ) : bowl F L a 1 = L := by
  unfold bowl
  have h : (1 - a) ≠ 0 := by linarith
  rw [div_self h]; ring

theorem ejecta_at_rim (L : ℝ) : ejecta L 1 = L := by
  unfold ejecta; simp

theorem bowl_mem {F L a x : ℝ} (hF : 0 ≤ F) (hL : 0 ≤ L) (ha : a < 1) (hx0 : a ≤ x)
    (hx1 : x ≤ 1) : -F ≤ bowl F L a x ∧ bowl F L a x ≤ L := by
  unfold bowl
  have hd : 0 < 1 - a := by linarith
  have hs0 : 0 ≤ (x - a) / (1 - a) := div_nonneg (by linarith) hd.le
  have hs1 : (x - a) / (1 - a) ≤ 1 := by rw [div_le_one hd]; linarith
  have hsq0 : 0 ≤ ((x - a) / (1 - a)) ^ 2 := sq_nonneg _
  have hsq1 : ((x - a) / (1 - a)) ^ 2 ≤ 1 := by nlinarith
  have hFL : 0 ≤ F + L := by linarith
  constructor
  · nlinarith [mul_nonneg hFL hsq0]
  · nlinarith [mul_le_mul_of_nonneg_left hsq1 hFL]

theorem ejecta_mem {L x : ℝ} (hL : 0 ≤ L) (hx : 1 ≤ x) :
    0 ≤ ejecta L x ∧ ejecta L x ≤ L := by
  unfold ejecta
  have hx3 : 1 ≤ x ^ 3 := one_le_pow₀ hx
  have hpos : 0 < x ^ 3 := by linarith
  constructor
  · exact div_nonneg hL hpos.le
  · rw [div_le_iff₀ hpos]; nlinarith

theorem worn_lip {L w : ℝ} (hL : 0 ≤ L) (hw0 : 0 ≤ w) (hw1 : w ≤ 1) :
    L / 5 ≤ L * (1 - 4 / 5 * w) ∧ L * (1 - 4 / 5 * w) ≤ L := by
  constructor <;> nlinarith [mul_nonneg hL hw0, mul_nonneg hL (sub_nonneg.mpr hw1)]

theorem stacked_le {c : ℝ} (hc : 0 ≤ c) (n : ℕ) :
    ∑ k ∈ Finset.range n, c / 2 ^ k ≤ 2 * c := by
  have h : ∑ k ∈ Finset.range n, c / 2 ^ k = c * ∑ k ∈ Finset.range n, (1 / 2 : ℝ) ^ k := by
    rw [Finset.mul_sum]
    apply Finset.sum_congr rfl
    intro k _
    rw [one_div, inv_pow]; ring
  rw [h]
  have hg : ∑ k ∈ Finset.range n, (1 / 2 : ℝ) ^ k ≤ 2 := sum_geometric_two_le n
  nlinarith

/-- The crest: a cubic over `t` in [0, 1] from the wall's end (height `a`, slope `da`) to the
ejecta's start (height `b`, slope `db`), `w` the crest's width. -/
noncomputable def crest (a da b db w t : ℝ) : ℝ :=
  (2 * t ^ 3 - 3 * t ^ 2 + 1) * a + (t ^ 3 - 2 * t ^ 2 + t) * w * da
    + (3 * t ^ 2 - 2 * t ^ 3) * b + (t ^ 3 - t ^ 2) * w * db

theorem crest_at_wall (a da b db w : ℝ) : crest a da b db w 0 = a := by
  unfold crest; ring

theorem crest_at_ejecta (a da b db w : ℝ) : crest a da b db w 1 = b := by
  unfold crest; ring

/-- Leaving the wall the crest is the wall's own line to second order: it has the wall's slope. -/
theorem crest_leaves_wall (a da b db w t : ℝ) :
    crest a da b db w t
      = a + w * da * t + t ^ 2 * ((2 * t - 3) * a + (t - 2) * w * da + (3 - 2 * t) * b
          + (t - 1) * w * db) := by
  unfold crest; ring

/-- Reaching the ejecta the crest is the ejecta's own line to second order: it has its slope. -/
theorem crest_meets_ejecta (a da b db w t : ℝ) :
    crest a da b db w t
      = b + w * db * (t - 1) + (t - 1) ^ 2 * ((2 * t + 1) * (a - b) + t * w * da
          + (t + 1) * w * db) := by
  unfold crest; ring

end

end CraterProfile
