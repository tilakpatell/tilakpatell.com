module

public import Mathlib

/-!
# Astra's ground layers join by height, proved

`src/astra/cover.js`'s `coverShade` lays the two strongest of six scanned ground layers over a
pixel and joins them by height: each layer's surface stands at `t` (its scanned height times its
relief, plus a lift for its share of the rule table), the band `w > 0` (`.018 + .2 · pixel`)
reaches down from the higher one, and each layer shows by how far it rises into that band:
`ba = max (ta − top) 0`, `bb = max (tb − top) 0` with `top = max ta tb − w`, and the first layer's
weight is `ba / (ba + bb)`. Over the reals:

* `sum_pos`: the two rises never both vanish, so the weight is defined;
* `weight_mem`: the weight lies in [0, 1], and the second's is one less it;
* `above_band`: a surface higher than the other by the band or more shows whole: stones stand
  through grass and snow fills hollows first;
* `half_iff`: the first layer shows at least half exactly where it stands at least as high;
* `swap`: the join does not depend on which layer is called first.
-/

namespace CoverJoin

public section

/-- How far a surface at `t` rises into the band under the higher of `ta` and `tb`. -/
noncomputable def rise (w ta tb t : ℝ) : ℝ := max (t - (max ta tb - w)) 0

/-- The first layer's share of the pixel. -/
noncomputable def weight (w ta tb : ℝ) : ℝ := rise w ta tb ta / (rise w ta tb ta + rise w ta tb tb)

theorem rise_nonneg (w ta tb t : ℝ) : 0 ≤ rise w ta tb t := le_max_right _ _

theorem sum_pos {w : ℝ} (hw : 0 < w) (ta tb : ℝ) : 0 < rise w ta tb ta + rise w ta tb tb := by
  unfold rise
  rcases le_total ta tb with h | h
  · have : max ta tb = tb := max_eq_right h
    have hb : w ≤ max (tb - (max ta tb - w)) 0 := by rw [this]; simp
    linarith [le_max_right (ta - (max ta tb - w)) 0]
  · have : max ta tb = ta := max_eq_left h
    have ha : w ≤ max (ta - (max ta tb - w)) 0 := by rw [this]; simp
    linarith [le_max_right (tb - (max ta tb - w)) 0]

theorem weight_mem {w : ℝ} (hw : 0 < w) (ta tb : ℝ) : 0 ≤ weight w ta tb ∧ weight w ta tb ≤ 1 := by
  have hs := sum_pos hw ta tb
  have ha := rise_nonneg w ta tb ta
  have hb := rise_nonneg w ta tb tb
  unfold weight
  constructor
  · exact div_nonneg ha hs.le
  · rw [div_le_one hs]; linarith

theorem second_share {w : ℝ} (hw : 0 < w) (ta tb : ℝ) :
    rise w ta tb tb / (rise w ta tb ta + rise w ta tb tb) = 1 - weight w ta tb := by
  have hs := (sum_pos hw ta tb).ne'
  unfold weight
  field_simp
  ring

theorem above_band {w : ℝ} (hw : 0 < w) {ta tb : ℝ} (h : tb + w ≤ ta) : weight w ta tb = 1 := by
  have hm : max ta tb = ta := max_eq_left (by linarith)
  have hb : rise w ta tb tb = 0 := by
    unfold rise; rw [hm]; exact max_eq_right (by linarith)
  have ha : 0 < rise w ta tb ta := by
    unfold rise; rw [hm]; simp [hw]
  unfold weight
  rw [hb, add_zero, div_self ha.ne']

theorem swap (w ta tb : ℝ) :
    rise w tb ta tb = rise w ta tb tb ∧ rise w tb ta ta = rise w ta tb ta := by
  unfold rise; rw [max_comm tb ta]; exact ⟨rfl, rfl⟩

theorem half_iff {w : ℝ} (hw : 0 < w) (ta tb : ℝ) : 1 / 2 ≤ weight w ta tb ↔ tb ≤ ta := by
  have hs := sum_pos hw ta tb
  unfold weight
  rw [le_div_iff₀ hs]
  unfold rise
  constructor
  · intro h
    by_contra hlt
    push Not at hlt
    have hm : max ta tb = tb := max_eq_right hlt.le
    rw [hm] at h
    have hB : max (tb - (tb - w)) 0 = w := by simp [hw.le]
    have hA : max (ta - (tb - w)) 0 < w := max_lt (by linarith) hw
    rw [hB] at h
    linarith
  · intro h
    have hm : max ta tb = ta := max_eq_left h
    rw [hm]
    have : max (tb - (ta - w)) 0 ≤ max (ta - (ta - w)) 0 := max_le_max (by linarith) le_rfl
    linarith

end

end CoverJoin
