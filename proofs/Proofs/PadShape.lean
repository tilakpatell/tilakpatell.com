module

public import Mathlib

/-!
# A controller's stick, its shape proved

`shapeAxis` in `src/lib/input/padShape.js`: a stick's reading `x`, held to −1 … 1, is nought inside
the dead zone `d` and past it rescaled over what is left of the stick and bent by the curve `k`,
`sign x · ((|x| − d) / (1 − d)) ^ k`. The dead zone and the curve are the visitor's settings, so
they are variables here, under what the settings allow (`LIMITS`: `0 ≤ d < 1`, `0 ≤ k`; the test
beside the file holds `LIMITS` to these). Stated over the reals and proved:

* `shape_dead`: nought inside the dead zone;
* `shape_bounds`: never outside −1 … 1;
* `shape_mono`: further pushed is never less;
* `shape_odd`: the left is the right turned over.
-/

namespace PadShape

public section

/-- How far past the dead zone, over what is left of the stick, bent: the reading's size. -/
noncomputable def mag (d k m : ℝ) : ℝ := if m < d then 0 else ((m - d) / (1 - d)) ^ k

/-- `shapeAxis`: the size, with the reading's sign put back. -/
noncomputable def shape (d k x : ℝ) : ℝ := if 0 ≤ x then mag d k x else -mag d k (-x)

theorem mag_nonneg {d k m : ℝ} (hd1 : d < 1) : 0 ≤ mag d k m := by
  unfold mag
  split_ifs with h
  · exact le_refl 0
  · rw [not_lt] at h
    exact Real.rpow_nonneg (div_nonneg (by linarith) (by linarith)) k

theorem mag_le_one {d k m : ℝ} (hd1 : d < 1) (hk : 0 ≤ k) (hm : m ≤ 1) : mag d k m ≤ 1 := by
  unfold mag
  split_ifs with h
  · norm_num
  · rw [not_lt] at h
    apply Real.rpow_le_one (div_nonneg (by linarith) (by linarith)) _ hk
    rw [div_le_one (by linarith)]
    linarith

theorem mag_mono {d k m n : ℝ} (hd1 : d < 1) (hk : 0 ≤ k) (hmn : m ≤ n) :
    mag d k m ≤ mag d k n := by
  unfold mag
  split_ifs with hm hn hn
  · exact le_refl 0
  · rw [not_lt] at hn
    exact Real.rpow_nonneg (div_nonneg (by linarith) (by linarith)) k
  · rw [not_lt] at hm
    linarith
  · rw [not_lt] at hm hn
    apply Real.rpow_le_rpow (div_nonneg (by linarith) (by linarith)) _ hk
    exact div_le_div_of_nonneg_right (by linarith) (by linarith)

/-- Nought inside the dead zone. -/
theorem shape_dead {d k x : ℝ} (hx : |x| < d) : shape d k x = 0 := by
  rw [abs_lt] at hx
  have h3 : -x < d := by linarith
  unfold shape mag
  by_cases h0 : 0 ≤ x
  · simp [h0, hx.2]
  · simp [h0, h3]

/-- Never outside −1 … 1, for a reading held to −1 … 1. -/
theorem shape_bounds {d k x : ℝ} (hd1 : d < 1) (hk : 0 ≤ k) (hlo : -1 ≤ x) (hhi : x ≤ 1) :
    -1 ≤ shape d k x ∧ shape d k x ≤ 1 := by
  unfold shape
  split_ifs with h0
  · exact ⟨by linarith [mag_nonneg (k := k) (m := x) hd1], mag_le_one hd1 hk hhi⟩
  · have := mag_le_one (k := k) hd1 hk (show -x ≤ 1 by linarith)
    exact ⟨by linarith, by linarith [mag_nonneg (k := k) (m := -x) hd1]⟩

/-- Further pushed is never less. -/
theorem shape_mono {d k x y : ℝ} (hd1 : d < 1) (hk : 0 ≤ k) (hxy : x ≤ y) :
    shape d k x ≤ shape d k y := by
  unfold shape
  split_ifs with hx hy hy
  · exact mag_mono hd1 hk hxy
  · rw [not_le] at hy
    linarith
  · linarith [mag_nonneg (k := k) (m := -x) hd1, mag_nonneg (k := k) (m := y) hd1]
  · have := mag_mono (k := k) hd1 hk (show -y ≤ -x by linarith)
    linarith

/-- The left is the right turned over. -/
theorem shape_odd {d k x : ℝ} (hx : 0 < x) : shape d k (-x) = -shape d k x := by
  unfold shape
  have h1 : ¬ (0 ≤ -x) := by linarith
  have h2 : 0 ≤ x := le_of_lt hx
  simp [h1, h2]

end

end PadShape
