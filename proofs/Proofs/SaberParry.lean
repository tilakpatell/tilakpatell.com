module

public import Mathlib

/-!
# The parry window, and why a mashed guard cannot parry

`src/lib/combat/sevenForms.js`'s `parryWindow`: the window is `max floor (base · parry) · k`,
the form's parry factor `parry` and the difficulty's scale `k` (`PARRY_SCALE`). It is never
under `floor · k` (`window_ge`) and never over the widest form's (`window_le`). A guard raised
again within `rearm` of the last raise opens no window (`raiseGuard`'s `parryOpen`), so two
windows that do open start at least `rearm` apart; with every window shorter than `rearm` they
never touch (`windows_apart`), and no rate of raising the guard covers a strike's whole
approach. The site's numbers: the widest window, Makashi's (parry 1.5) at easy (1.5), is
0.22 · 1.5 · 1.5 = 0.495 s, under the 0.5 s rearm (`widest_under_rearm`).
-/

namespace SaberParry

public section

/-- `parryWindow(form, k)`. -/
def window (floor base parry k : ℝ) : ℝ := max floor (base * parry) * k

theorem window_ge {floor base parry k : ℝ} (hk : 0 ≤ k) :
    floor * k ≤ window floor base parry k := by
  unfold window
  exact mul_le_mul_of_nonneg_right (le_max_left _ _) hk

theorem window_le {floor base parry pmax k : ℝ} (hb : 0 ≤ base) (hp : parry ≤ pmax) (hk : 0 ≤ k) :
    window floor base parry k ≤ max floor (base * pmax) * k := by
  unfold window
  apply mul_le_mul_of_nonneg_right _ hk
  exact max_le_max le_rfl (mul_le_mul_of_nonneg_left hp hb)

/-- Two open windows, the second raised at least `rearm` after the first, each shorter than
`rearm`: the first is over before the second starts. -/
theorem windows_apart {a b w rearm : ℝ} (hab : rearm ≤ b - a) (hw : w < rearm) : a + w < b := by
  linarith

theorem widest_under_rearm : max (0.15 : ℝ) (0.22 * 1.5) * 1.5 < 0.5 := by norm_num

end

end SaberParry
