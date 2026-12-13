module

public import Mathlib

/-!
# How the Red Book is bound, proved

`src/components/middleearth/redbook/binding.js`, over the reals, its constants as variables:

* `split f` shares the block `T` between the halves, the left `a + (T − 2a) f` for `f` in `[0, 1]`:
  `split_sum` (the halves make the whole block, whatever page is open), `split_left_ge` and
  `split_right_ge` (neither side is ever thinner than the endpaper and its leaf `a`), and
  `split_mono` (the left grows as the book is read);
* `gutter x` is `d (1 − x / g)²` inside `g` and nothing beyond: `gutter_at_spine` (it falls to the
  dip at the spine), `gutter_at_edge` (it meets the flat at `g`), `gutter_nonneg` and
  `gutter_le_dip` (the page lies between its face and the dip), and `gutter_anti` (it only falls
  toward the spine);
* `rise t` is `t − T / 2`: `rise_opposite` (the halves rise and fall equally, so both pages
  meet level in the gutter and nothing standing across it steps there) and `rise_reaches`
  (from the gutter's height, half the block, a half's rise reaches its own thickness at the
  fore edge).
-/

namespace Binding

public section

/-- `split`'s left half. -/
noncomputable def left (T a f : ℝ) : ℝ := a + (T - 2 * a) * f

/-- `split`'s right half. -/
noncomputable def right (T a f : ℝ) : ℝ := T - left T a f

theorem split_sum (T a f : ℝ) : left T a f + right T a f = T := by
  unfold right; ring

theorem split_left_ge {T a f : ℝ} (ha : 2 * a ≤ T) (hf : 0 ≤ f) : a ≤ left T a f := by
  unfold left; nlinarith

theorem split_right_ge {T a f : ℝ} (ha : 2 * a ≤ T) (hf : f ≤ 1) : a ≤ right T a f := by
  unfold right left; nlinarith

theorem split_mono {T a f e : ℝ} (ha : 2 * a ≤ T) (hfe : f ≤ e) : left T a f ≤ left T a e := by
  unfold left; nlinarith

/-- `gutter`, inside `g` (for `0 ≤ x ≤ g`). -/
noncomputable def gutter (d g x : ℝ) : ℝ := d * (1 - x / g) ^ 2

theorem gutter_at_spine (d g : ℝ) : gutter d g 0 = d := by
  unfold gutter; simp

theorem gutter_at_edge {d g : ℝ} (hg : 0 < g) : gutter d g g = 0 := by
  unfold gutter; rw [div_self hg.ne']; ring

theorem gutter_nonneg {d g x : ℝ} (hd : 0 ≤ d) : 0 ≤ gutter d g x := by
  unfold gutter; positivity

theorem gutter_le_dip {d g x : ℝ} (hd : 0 ≤ d) (hg : 0 < g) (hx : 0 ≤ x) (hxg : x ≤ g) :
    gutter d g x ≤ d := by
  unfold gutter
  have h0 : 0 ≤ 1 - x / g := by rw [sub_nonneg, div_le_one hg]; exact hxg
  have h1 : 1 - x / g ≤ 1 := by have : 0 ≤ x / g := div_nonneg hx hg.le; linarith
  have : (1 - x / g) ^ 2 ≤ 1 := by nlinarith
  nlinarith

theorem gutter_anti {d g x y : ℝ} (hd : 0 ≤ d) (hg : 0 < g) (hxy : x ≤ y)
    (hyg : y ≤ g) : gutter d g y ≤ gutter d g x := by
  unfold gutter
  have hy0 : 0 ≤ 1 - y / g := by rw [sub_nonneg, div_le_one hg]; exact hyg
  have hle : 1 - y / g ≤ 1 - x / g := by
    have : x / g ≤ y / g := div_le_div_of_nonneg_right hxy hg.le
    linarith
  have : (1 - y / g) ^ 2 ≤ (1 - x / g) ^ 2 := pow_le_pow_left₀ hy0 hle 2
  exact mul_le_mul_of_nonneg_left this hd

/-- `rise`: how far a half's page rises from the gutter to its fore edge. -/
noncomputable def rise (T t : ℝ) : ℝ := t - T / 2

/-- The two halves' rises are equal and opposite, so both pages meet level in the gutter. -/
theorem rise_opposite (T a f : ℝ) : rise T (left T a f) + rise T (right T a f) = 0 := by
  unfold rise right; ring

/-- From the gutter's height, half the block, a half's rise reaches its own thickness. -/
theorem rise_reaches (T t : ℝ) : T / 2 + rise T t = t := by
  unfold rise; ring

end

end Binding
