module

public import Mathlib

/-!
# A world's night side, lit by the sky, proved

`src/lib/three/nightSide.js` gives a world's night side a little starlight of its own and rings a
world with its star behind it in light. `nightOf(ndl)` is how much night light a point takes from
its `n·l`: `1 − smoothstep(deep, day, ndl)` (the JS's `NIGHT.deep` −0.35 and `NIGHT.day` 0.12, the
GLSL the same); `backlitOf(c)` is how much a limb glows, `max(c, 0) ^ forward` (`NIGHT.forward` 6)
from the cosine `c` between the view and the way to the star. Stated over the reals, with the
edges and the power as variables, and proved:

* `step_bounds`, `step_mono`: GLSL's smoothstep cubic, `t² (3 − 2t)`, lies in `[0, 1]` over
  `[0, 1]` and only rises there;
* `night_bounds`: the night light lies in `[0, 1]`;
* `night_day`: nought by day (at or above `day`);
* `night_deep`: all of it in the deep night (at or below `deep`);
* `night_anti`: it never rises into the day: the more a point faces its star, the less night light;
* `backlit_bounds`: the backlit glow lies in `[0, 1]` for a cosine at most one;
* `backlit_ahead`: nought with the star ahead (or square to the view);
* `backlit_mono`: the nearer the star is to dead behind, the brighter;
* `night_numbers`: the JS's edges are the right way round and its power is a whole one above
  nought, so each theorem holds of them.
-/

namespace Night

public section

/-! ## The ease (GLSL's `smoothstep`) -/

/-- Clamped to `[0, 1]`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono : Monotone clamp01 := fun _ _ h => max_le_max le_rfl (min_le_min le_rfl h)

theorem clamp01_of_nonpos {x : ℝ} (h : x ≤ 0) : clamp01 x = 0 := by
  unfold clamp01
  exact max_eq_left (le_trans (min_le_right _ _) h)

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h, max_eq_right zero_le_one]

/-- smoothstep's cubic, `t² (3 − 2t)`. -/
def step (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem step_zero : step 0 = 0 := by unfold step; ring

theorem step_one : step 1 = 1 := by unfold step; norm_num

/-- Over `[0, 1]` it only rises. -/
theorem step_mono {a b : ℝ} (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ 1) : step a ≤ step b := by
  unfold step
  have haa : a * a ≤ a * 1 := mul_le_mul_of_nonneg_left (by linarith) ha
  have hbb : b * b ≤ b * 1 := mul_le_mul_of_nonneg_left hb (by linarith)
  have hab1 : a * b ≤ 1 * b := mul_le_mul_of_nonneg_right (by linarith) (by linarith)
  have hab2 : a * b ≤ a * 1 := mul_le_mul_of_nonneg_left hb ha
  have hk : 0 ≤ 3 * (a + b) - 2 * (a * a + a * b + b * b) := by linarith
  have key : b * b * (3 - 2 * b) - a * a * (3 - 2 * a) =
      (b - a) * (3 * (a + b) - 2 * (a * a + a * b + b * b)) := by ring
  have : 0 ≤ b * b * (3 - 2 * b) - a * a * (3 - 2 * a) := by
    rw [key]
    exact mul_nonneg (sub_nonneg.mpr hab) hk
  linarith

theorem step_bounds {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ step t ∧ step t ≤ 1 := by
  constructor
  · simpa [step_zero] using step_mono le_rfl h0 h1
  · simpa [step_one] using step_mono h0 h1 le_rfl

/-- `smoothstep(e0, e1, x)`, its edges the right way round. -/
noncomputable def smoothstep (e0 e1 x : ℝ) : ℝ := step (clamp01 ((x - e0) / (e1 - e0)))

/-! ## The night light (`nightOf`) -/

/-- `nightOf(ndl)`: one less the day's share, `deep` and `day` the edges. -/
noncomputable def nightOf (deep day ndl : ℝ) : ℝ := 1 - smoothstep deep day ndl

theorem night_bounds (deep day ndl : ℝ) : 0 ≤ nightOf deep day ndl ∧ nightOf deep day ndl ≤ 1 := by
  unfold nightOf smoothstep
  have h := step_bounds (clamp01_nonneg ((ndl - deep) / (day - deep)))
    (clamp01_le_one ((ndl - deep) / (day - deep)))
  constructor <;> linarith [h.1, h.2]

theorem night_day {deep day ndl : ℝ} (hw : deep < day) (h : day ≤ ndl) :
    nightOf deep day ndl = 0 := by
  unfold nightOf smoothstep
  have hd : 0 < day - deep := by linarith
  have : 1 ≤ (ndl - deep) / (day - deep) := by rw [le_div_iff₀ hd]; linarith
  rw [clamp01_of_one_le this, step_one]
  ring

theorem night_deep {deep day ndl : ℝ} (hw : deep < day) (h : ndl ≤ deep) :
    nightOf deep day ndl = 1 := by
  unfold nightOf smoothstep
  have : (ndl - deep) / (day - deep) ≤ 0 :=
    div_nonpos_of_nonpos_of_nonneg (by linarith) (by linarith)
  rw [clamp01_of_nonpos this, step_zero]
  ring

/-- Never rising into the day: a point facing its star more takes no more night light. -/
theorem night_anti {deep day : ℝ} (hw : deep < day) : Antitone (nightOf deep day) := by
  intro x y hxy
  unfold nightOf smoothstep
  have hd : 0 ≤ day - deep := by linarith
  have hr : (x - deep) / (day - deep) ≤ (y - deep) / (day - deep) :=
    div_le_div_of_nonneg_right (by linarith) hd
  have := step_mono (clamp01_nonneg _) (clamp01_mono hr) (clamp01_le_one _)
  linarith

/-! ## The backlit ring (`backlitOf`) -/

/-- `backlitOf(c)`: `max(c, 0) ^ forward`. -/
def backlitOf (forward : ℕ) (c : ℝ) : ℝ := max c 0 ^ forward

theorem backlit_bounds (forward : ℕ) {c : ℝ} (hc : c ≤ 1) :
    0 ≤ backlitOf forward c ∧ backlitOf forward c ≤ 1 := by
  unfold backlitOf
  exact ⟨pow_nonneg (le_max_right _ _) _, pow_le_one₀ (le_max_right _ _) (max_le hc zero_le_one)⟩

theorem backlit_ahead {forward : ℕ} (hf : forward ≠ 0) {c : ℝ} (hc : c ≤ 0) :
    backlitOf forward c = 0 := by
  unfold backlitOf
  rw [max_eq_right hc]
  exact zero_pow hf

theorem backlit_mono (forward : ℕ) : Monotone (backlitOf forward) := by
  intro x y hxy
  unfold backlitOf
  exact pow_le_pow_left₀ (le_max_right _ _) (max_le_max hxy le_rfl) forward

/-! ## The numbers (`NIGHT`) -/

/-- `NIGHT.deep` −0.35 under `NIGHT.day` 0.12, and `NIGHT.forward` 6 a whole power above nought. -/
theorem night_numbers : (-0.35 : ℝ) < 0.12 ∧ (6 : ℕ) ≠ 0 := by norm_num

end

end Night
