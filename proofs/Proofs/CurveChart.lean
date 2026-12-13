module

public import Mathlib

/-!
# The Central Finite Curve's chart, proved

The plan a Citadel console shows (`src/components/curve/chart.js`), stated over the reals with
its constants as variables (`CHART.r`, the Curve's edge), and proved:

* `plan_inside`: whatever a place's or a ship's x and z, its point on the plan lies on the dial or
  inside it: a point past the wall is held on the rim, never drawn off the console;
* `plan_held`: a point already inside the wall is drawn where it is, only scaled;
* `clock_bounds`: the clock a place is called at is a whole hour from 1 to 12, so long as the
  angle handed to `round` lies in [0, 12] (as `((a % 12) + 12) % 12` keeps it).
-/

namespace CurveChart

public section

/-! ## The plan -/

/-- `plan`'s x on the dial, before it is held on the rim. -/
noncomputable def px (r edge x : ℝ) : ℝ := x / edge * r

/-- `plan`'s point: scaled, then held on the rim (`r`) when it lies past it. -/
noncomputable def plan (r edge x z : ℝ) : ℝ × ℝ :=
  if r < Real.sqrt (px r edge x ^ 2 + px r edge z ^ 2) then
    (px r edge x / Real.sqrt (px r edge x ^ 2 + px r edge z ^ 2) * r,
      px r edge z / Real.sqrt (px r edge x ^ 2 + px r edge z ^ 2) * r)
  else (px r edge x, px r edge z)

theorem plan_inside {r : ℝ} (hr : 0 < r) (edge x z : ℝ) :
    (plan r edge x z).1 ^ 2 + (plan r edge x z).2 ^ 2 ≤ r ^ 2 := by
  unfold plan
  set a := px r edge x
  set b := px r edge z
  have hs : Real.sqrt (a ^ 2 + b ^ 2) ^ 2 = a ^ 2 + b ^ 2 :=
    Real.sq_sqrt (by positivity)
  split_ifs with h
  · have hl : 0 < Real.sqrt (a ^ 2 + b ^ 2) := lt_trans hr h
    have hne : Real.sqrt (a ^ 2 + b ^ 2) ≠ 0 := ne_of_gt hl
    have : (a / Real.sqrt (a ^ 2 + b ^ 2) * r) ^ 2 + (b / Real.sqrt (a ^ 2 + b ^ 2) * r) ^ 2
        = r ^ 2 := by
      field_simp
      rw [hs]
    exact le_of_eq this
  · have hle : Real.sqrt (a ^ 2 + b ^ 2) ≤ r := not_lt.mp h
    have h0 : 0 ≤ Real.sqrt (a ^ 2 + b ^ 2) := Real.sqrt_nonneg _
    nlinarith [mul_le_mul hle hle h0 hr.le]

theorem plan_held {r edge x z : ℝ}
    (h : Real.sqrt (px r edge x ^ 2 + px r edge z ^ 2) ≤ r) :
    plan r edge x z = (px r edge x, px r edge z) := by
  unfold plan
  simp only [not_lt.mpr h, ↓reduceIte]

/-! ## The clock -/

/-- `clockOf`'s last step: the angle in hours, rounded, with 0 called 12. -/
noncomputable def clock (t : ℝ) : ℤ :=
  if round t = 0 then 12 else round t

theorem clock_bounds {t : ℝ} (h0 : 0 ≤ t) (h12 : t ≤ 12) : 1 ≤ clock t ∧ clock t ≤ 12 := by
  have hr := abs_sub_round t
  rw [abs_le] at hr
  obtain ⟨hlo, hhi⟩ := hr
  have lo : (-1 : ℝ) < (round t : ℝ) := by linarith
  have hi : (round t : ℝ) < 13 := by linarith
  have lo' : (-1 : ℤ) < round t := by exact_mod_cast lo
  have hi' : round t < (13 : ℤ) := by exact_mod_cast hi
  unfold clock
  split_ifs with hz
  · exact ⟨by norm_num, le_refl _⟩
  · exact ⟨by omega, by omega⟩

end

end CurveChart
