module

public import Mathlib

/-!
# The visitors of a home station: a turn and a walker’s pace, proved

Who stands in a home station turns to you as you come up, and who walks slows for whoever is
ahead (`src/components/universe/places/homeCast.js`). Over the reals:

* `easeYaw yaw delta k = yaw + delta * k`: a turn `k` of the way round, `delta` the shorter way to
  where it should face (the code’s `wrap(want - yaw)`). With `k` in [0, 1] (the code clamps it) it
  never turns past where it is going (`ease_same_side`), is never further from it than it was
  (`ease_never_further`), turns nothing at `k = 0` and all of it at `k = 1` (`ease_none`,
  `ease_all`).
* `yieldTo near clear d`: the share of its pace a walker keeps with someone `d` metres ahead,
  the smoothstep of how far `d` is from `near` to `clear` (`NEAR` 0.9 m, `CLEAR` 2.2 m). It is a
  share (`yield_bounds`), nothing within `near` (`yield_stopped`), all of it from `clear` on
  (`yield_free`), and never less for more room (`yield_mono`).
* `atLevel n share`: how many of a room's crowd a quality level draws, `share` of Ultra's `n`
  rounded up (`crowdShare.js`). Somebody wherever Ultra has somebody (`crowd_level_some`),
  never more than Ultra (`crowd_level_le`), and never under a third of it for a share of a third
  or more (`crowd_level_third`).
-/

namespace HomeCast

public section

/-- A turn `k` of the way from `yaw` round by `delta`. -/
def easeYaw (yaw delta k : ℝ) : ℝ := yaw + delta * k

theorem ease_none (yaw delta : ℝ) : easeYaw yaw delta 0 = yaw := by
  unfold easeYaw; ring

theorem ease_all (yaw delta : ℝ) : easeYaw yaw delta 1 = yaw + delta := by
  unfold easeYaw; ring

/-- What is left to turn is the share not yet turned. -/
theorem ease_left (yaw delta k : ℝ) : yaw + delta - easeYaw yaw delta k = delta * (1 - k) := by
  unfold easeYaw; ring

/-- It never turns past where it is going: what is left is on `delta`’s side. -/
theorem ease_same_side {yaw delta k : ℝ} (h1 : k ≤ 1) :
    0 ≤ delta * (yaw + delta - easeYaw yaw delta k) := by
  rw [ease_left]
  have e : delta * (delta * (1 - k)) = delta * delta * (1 - k) := by ring
  rw [e]
  exact mul_nonneg (mul_self_nonneg delta) (by linarith)

/-- And it is never further from there than it was. -/
theorem ease_never_further {yaw delta k : ℝ} (h0 : 0 ≤ k) (h1 : k ≤ 1) :
    |yaw + delta - easeYaw yaw delta k| ≤ |delta| := by
  rw [ease_left, abs_mul]
  have hk : |1 - k| ≤ 1 := by
    rw [abs_le]
    constructor <;> linarith
  calc |delta| * |1 - k| ≤ |delta| * 1 := mul_le_mul_of_nonneg_left hk (abs_nonneg delta)
    _ = |delta| := by ring

/-- A number held to [0, 1]. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

/-- GLSL’s smoothstep on a share. -/
def smooth (u : ℝ) : ℝ := u * u * (3 - 2 * u)

/-- The share of its pace a walker keeps with someone `d` metres ahead. -/
noncomputable def yieldTo (near clear d : ℝ) : ℝ := smooth (clamp01 ((d - near) * (clear - near)⁻¹))

theorem clamp01_bounds (x : ℝ) : 0 ≤ clamp01 x ∧ clamp01 x ≤ 1 := by
  unfold clamp01
  constructor
  · exact le_max_left _ _
  · exact max_le (by norm_num) (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y := by
  unfold clamp01
  exact max_le_max le_rfl (min_le_min le_rfl h)

theorem smooth_bounds {u : ℝ} (h0 : 0 ≤ u) (h1 : u ≤ 1) : 0 ≤ smooth u ∧ smooth u ≤ 1 := by
  unfold smooth
  constructor
  · exact mul_nonneg (mul_nonneg h0 h0) (by linarith)
  · have h : 0 ≤ (1 - u) * (1 - u) * (1 + 2 * u) :=
      mul_nonneg (mul_self_nonneg (1 - u)) (by linarith)
    nlinarith [h]

theorem smooth_mono {u v : ℝ} (h0 : 0 ≤ u) (huv : u ≤ v) (h1 : v ≤ 1) : smooth u ≤ smooth v := by
  have hv : 0 ≤ v := le_trans h0 huv
  have hu : u ≤ 1 := le_trans huv h1
  have e : smooth v - smooth u = (v - u) * (3 * (u + v) - 2 * (u * u + u * v + v * v)) := by
    unfold smooth; ring
  have a : u * u ≤ u := by nlinarith [mul_nonneg h0 (sub_nonneg.mpr hu)]
  have b : v * v ≤ v := by nlinarith [mul_nonneg hv (sub_nonneg.mpr h1)]
  have c : u * v ≤ u := by nlinarith [mul_nonneg h0 (sub_nonneg.mpr h1)]
  have d : u * v ≤ v := by nlinarith [mul_nonneg hv (sub_nonneg.mpr hu)]
  have key : 0 ≤ 3 * (u + v) - 2 * (u * u + u * v + v * v) := by linarith
  have := mul_nonneg (sub_nonneg.mpr huv) key
  linarith

/-- A walker’s pace is a share of its own. -/
theorem yield_bounds (near clear d : ℝ) : 0 ≤ yieldTo near clear d ∧ yieldTo near clear d ≤ 1 := by
  unfold yieldTo
  exact smooth_bounds (clamp01_bounds _).1 (clamp01_bounds _).2

/-- More room ahead never slows it. -/
theorem yield_mono {near clear d e : ℝ} (hc : near < clear) (hde : d ≤ e) :
    yieldTo near clear d ≤ yieldTo near clear e := by
  unfold yieldTo
  have hi : 0 ≤ (clear - near)⁻¹ := inv_nonneg.mpr (by linarith)
  have hx : (d - near) * (clear - near)⁻¹ ≤ (e - near) * (clear - near)⁻¹ :=
    mul_le_mul_of_nonneg_right (by linarith) hi
  exact smooth_mono (clamp01_bounds _).1 (clamp01_mono hx) (clamp01_bounds _).2

/-- Within `near` it stops. -/
theorem yield_stopped {near clear d : ℝ} (hc : near < clear) (hd : d ≤ near) :
    yieldTo near clear d = 0 := by
  unfold yieldTo
  have hi : 0 ≤ (clear - near)⁻¹ := inv_nonneg.mpr (by linarith)
  have hx : (d - near) * (clear - near)⁻¹ ≤ 0 := by
    nlinarith [mul_nonneg (sub_nonneg.mpr hd) hi]
  have hz : clamp01 ((d - near) * (clear - near)⁻¹) = 0 := by
    unfold clamp01
    exact max_eq_left (le_trans (min_le_right _ _) hx)
  rw [hz]
  unfold smooth
  ring

/-- From `clear` on it is at its pace. -/
theorem yield_free {near clear d : ℝ} (hc : near < clear) (hd : clear ≤ d) :
    yieldTo near clear d = 1 := by
  unfold yieldTo
  have hpos : 0 < clear - near := by linarith
  have hi : 0 ≤ (clear - near)⁻¹ := inv_nonneg.mpr hpos.le
  have hone : (clear - near) * (clear - near)⁻¹ = 1 := mul_inv_cancel₀ (ne_of_gt hpos)
  have hx : 1 ≤ (d - near) * (clear - near)⁻¹ := by
    have := mul_le_mul_of_nonneg_right (by linarith : clear - near ≤ d - near) hi
    linarith
  have hz : clamp01 ((d - near) * (clear - near)⁻¹) = 1 := by
    unfold clamp01
    rw [min_eq_left hx]
    exact max_eq_right (by norm_num)
  rw [hz]
  unfold smooth
  ring

/-- A quality level's share of a room's crowd: `share` of Ultra's `n`, rounded up, and never more
than `n` (`crowdShare.js`'s `atLevel`). -/
noncomputable def atLevel (n : ℤ) (share : ℝ) : ℤ := min n ⌈(n : ℝ) * share⌉

/-- A level draws somebody wherever Ultra draws somebody. -/
theorem crowd_level_some {n : ℤ} {share : ℝ} (hn : 0 < n) (hs : 0 < share) :
    0 < atLevel n share := by
  unfold atLevel
  have h1 : (0 : ℝ) < (n : ℝ) * share := mul_pos (by exact_mod_cast hn) hs
  exact lt_min hn (Int.ceil_pos.mpr h1)

/-- And never more than Ultra. -/
theorem crowd_level_le (n : ℤ) (share : ℝ) : atLevel n share ≤ n := min_le_left _ _

/-- With a share of a third or more (Low's is 0.4), never under a third of Ultra's crowd. -/
theorem crowd_level_third {n : ℤ} {share : ℝ} (hn : 0 ≤ n) (hs : 1 / 3 ≤ share) :
    (n : ℝ) / 3 ≤ (atLevel n share : ℝ) := by
  unfold atLevel
  rw [Int.cast_min]
  have hn' : (0 : ℝ) ≤ n := by exact_mod_cast hn
  apply le_min
  · linarith
  · calc (n : ℝ) / 3 = (n : ℝ) * (1 / 3) := by ring
      _ ≤ (n : ℝ) * share := mul_le_mul_of_nonneg_left hs hn'
      _ ≤ ⌈(n : ℝ) * share⌉ := Int.le_ceil _

end

end HomeCast
