module

public import Mathlib

/-!
# The nav map's trip, written on its course, proved

The course to the place picked carries its trip on it
(`src/components/universe/chart/NavChart.jsx`'s `tagAt`): written at `ship + (to − ship) · a`,
`a` the share of the way from the ship (`TAG_AT`, two fifths), and only where the course is at
least `room` long on the page (`TAG_ROOM`, 150 px). Stated in any normed space over the reals
(the page's plane is one), with `a` and `room` as variables:

* `tag_from_ship`, `tag_from_place`: the tag is `a · L` from the ship and `(1 − a) · L` from the
  place, `L` the course's length;
* `tag_on_course`: so it lies on the course, the two parts adding up to the whole;
* `tag_clear`: a course at least `room` long has its tag at least `a · room` from the ship and
  `(1 − a) · room` from the place;
* `tag_clear_chart`: at the chart's numbers, 60 px from the ship and 90 px from the place, past
  the ship's ring and the sight round the place picked.
-/

namespace NavMap

public section

variable {V : Type*} [NormedAddCommGroup V] [NormedSpace ℝ V]

/-- `NavChart.jsx`'s `tagAt`: `ship + (to − ship) · a`, each of the page's coordinates. -/
def tag (s t : V) (a : ℝ) : V := s + a • (t - s)

theorem tag_from_ship (s t : V) {a : ℝ} (h0 : 0 ≤ a) :
    ‖tag s t a - s‖ = a * ‖t - s‖ := by
  have e : tag s t a - s = a • (t - s) := by
    unfold tag
    abel
  rw [e, norm_smul, Real.norm_eq_abs, abs_of_nonneg h0]

theorem tag_from_place (s t : V) {a : ℝ} (h1 : a ≤ 1) :
    ‖t - tag s t a‖ = (1 - a) * ‖t - s‖ := by
  have e : t - tag s t a = (1 - a) • (t - s) := by
    unfold tag
    rw [sub_smul, one_smul]
    abel
  rw [e, norm_smul, Real.norm_eq_abs, abs_of_nonneg (sub_nonneg.mpr h1)]

theorem tag_on_course (s t : V) {a : ℝ} (h0 : 0 ≤ a) (h1 : a ≤ 1) :
    ‖tag s t a - s‖ + ‖t - tag s t a‖ = ‖t - s‖ := by
  rw [tag_from_ship s t h0, tag_from_place s t h1]
  ring

theorem tag_clear (s t : V) {a room : ℝ} (h0 : 0 ≤ a) (h1 : a ≤ 1)
    (hL : room ≤ ‖t - s‖) :
    a * room ≤ ‖tag s t a - s‖ ∧ (1 - a) * room ≤ ‖t - tag s t a‖ := by
  rw [tag_from_ship s t h0, tag_from_place s t h1]
  exact ⟨mul_le_mul_of_nonneg_left hL h0, mul_le_mul_of_nonneg_left hL (sub_nonneg.mpr h1)⟩

theorem tag_clear_chart (s t : V) (hL : 150 ≤ ‖t - s‖) :
    60 ≤ ‖tag s t (2 / 5) - s‖ ∧ 90 ≤ ‖t - tag s t (2 / 5)‖ := by
  obtain ⟨h₁, h₂⟩ := tag_clear s t (a := 2 / 5) (by norm_num) (by norm_num) hL
  constructor <;> linarith

end

end NavMap
