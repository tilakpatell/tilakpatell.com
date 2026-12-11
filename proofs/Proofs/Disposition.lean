module

public import Mathlib

/-!
# The crowd's disposition and memory bounds

The scalar rules in `src/lib/ai/disposition.js`, stated over the reals. Clamping keeps a
trait in `[0, 1]`; recovery never raises stress or grievance, and a saturating stimulus never
lowers either. Personality and stress change the length of a reaction within fixed bounds.
Keeping the latest diary entries also keeps its retained storage bounded by its limit.

The arithmetic parameters stay variables. The two duration theorems instantiate the reaction
factors used by the JavaScript. These are real-number guarantees; invalid input and floating
point behaviour remain the responsibility of the adjacent JavaScript tests.
-/

namespace Disposition

public section

/-- The finite scalar branch of `unit`: `Math.min(1, Math.max(0, x))`. -/
def unit (x : ℝ) : ℝ := min 1 (max 0 x)

theorem unit_bounds (x : ℝ) : 0 ≤ unit x ∧ unit x ≤ 1 :=
  ⟨le_min zero_le_one (le_max_left _ _), min_le_left _ _⟩

theorem unit_same {x : ℝ} (h0 : 0 ≤ x) (h1 : x ≤ 1) : unit x = x := by
  simp only [unit, max_eq_right h0, min_eq_right h1]

/-- A recovery step in `createDisposition.step`, with nonnegative rate and elapsed time. -/
def decay (x rate dt : ℝ) : ℝ := max 0 (x - rate * dt)

theorem decay_nonincreasing {x rate dt : ℝ} (hx : 0 ≤ x) (hr : 0 ≤ rate)
    (ht : 0 ≤ dt) : decay x rate dt ≤ x :=
  max_le hx (sub_le_self _ (mul_nonneg hr ht))

theorem decay_bounds {x rate dt : ℝ} (h0 : 0 ≤ x) (h1 : x ≤ 1) (hr : 0 ≤ rate)
    (ht : 0 ≤ dt) : 0 ≤ decay x rate dt ∧ decay x rate dt ≤ 1 :=
  ⟨le_max_left _ _, (decay_nonincreasing h0 hr ht).trans h1⟩

/-- Saturating familiarity and grievance increases in `createDisposition.notice`. -/
def increase (x gain : ℝ) : ℝ := min 1 (x + gain)

theorem increase_nondecreasing {x gain : ℝ} (hx : x ≤ 1) (hg : 0 ≤ gain) :
    x ≤ increase x gain :=
  le_min hx (le_add_of_nonneg_right hg)

theorem increase_bounds {x gain : ℝ} (hx : 0 ≤ x) (hg : 0 ≤ gain) :
    0 ≤ increase x gain ∧ increase x gain ≤ 1 :=
  ⟨le_min zero_le_one (add_nonneg hx hg), min_le_left _ _⟩

/-- The personality term of `createDisposition.view`, with base and weight left variable. -/
def temperament (base weight trait : ℝ) : ℝ := base + weight * (1 - trait)

theorem temperament_bounds {base weight trait : ℝ} (hw : 0 ≤ weight)
    (h0 : 0 ≤ trait) (h1 : trait ≤ 1) :
    base ≤ temperament base weight trait ∧ temperament base weight trait ≤ base + weight := by
  unfold temperament
  have hl : 0 ≤ weight * (1 - trait) := mul_nonneg hw (sub_nonneg.mpr h1)
  have hu : weight * (1 - trait) ≤ weight := by nlinarith
  constructor <;> linarith

/-- The stress term added to the personality factor by `createDisposition.view`. -/
def stressed (base weight stressWeight trait stress : ℝ) : ℝ :=
  temperament base weight trait + stressWeight * stress

theorem stressed_bounds {base weight stressWeight trait stress : ℝ} (hw : 0 ≤ weight)
    (hsw : 0 ≤ stressWeight) (ht0 : 0 ≤ trait) (ht1 : trait ≤ 1) (hs0 : 0 ≤ stress)
    (hs1 : stress ≤ 1) : base ≤ stressed base weight stressWeight trait stress ∧
    stressed base weight stressWeight trait stress ≤ base + weight + stressWeight := by
  have ht := temperament_bounds (base := base) hw ht0 ht1
  have hl : 0 ≤ stressWeight * stress := mul_nonneg hsw hs0
  have hu : stressWeight * stress ≤ stressWeight := by nlinarith
  unfold stressed
  constructor <;> linarith

/-- The startle multiplier: `0.8 + 0.4 * (1 - nerve)`, between 0.8 and 1.2. -/
theorem startle_bounds {nerve : ℝ} (h0 : 0 ≤ nerve) (h1 : nerve ≤ 1) :
    0.8 ≤ temperament 0.8 0.4 nerve ∧ temperament 0.8 0.4 nerve ≤ 1.2 := by
  have h := temperament_bounds (base := (0.8 : ℝ)) (by norm_num : (0 : ℝ) ≤ 0.4) h0 h1
  norm_num at h ⊢
  exact h

/-- The recovery multiplier: `0.85 + 0.4 * (1 - forgiving) + 0.25 * stress`, at most 1.5. -/
theorem recovery_bounds {forgiving stress : ℝ} (hf0 : 0 ≤ forgiving) (hf1 : forgiving ≤ 1)
    (hs0 : 0 ≤ stress) (hs1 : stress ≤ 1) :
    0.85 ≤ stressed 0.85 0.4 0.25 forgiving stress ∧
    stressed 0.85 0.4 0.25 forgiving stress ≤ 1.5 := by
  have h := stressed_bounds (base := (0.85 : ℝ)) (by norm_num : (0 : ℝ) ≤ 0.4)
    (by norm_num : (0 : ℝ) ≤ 0.25) hf0 hf1 hs0 hs1
  norm_num at h ⊢
  exact h

/-- A nonnegative base duration preserves the factor's lower and upper bounds. -/
theorem duration_bounds {duration factor lo hi : ℝ} (hd : 0 ≤ duration)
    (hl : lo ≤ factor) (hh : factor ≤ hi) :
    duration * lo ≤ duration * factor ∧ duration * factor ≤ duration * hi :=
  ⟨mul_le_mul_of_nonneg_left hl hd, mul_le_mul_of_nonneg_left hh hd⟩

/-- `notice` raises stress to at least the clamped stimulus without leaving the unit interval. -/
theorem stress_bounds {stress stimulus : ℝ} (h0 : 0 ≤ stress) (h1 : stress ≤ 1) :
    0 ≤ max stress (unit stimulus) ∧ max stress (unit stimulus) ≤ 1 :=
  ⟨h0.trans (le_max_left _ _), max_le h1 (unit_bounds stimulus).2⟩

/-- A nonnegative base and weight make the personality-dependent recovery rate nonnegative. -/
theorem rate_nonnegative {base weight trait : ℝ} (hb : 0 ≤ base) (hw : 0 ≤ weight)
    (ht : 0 ≤ trait) : 0 ≤ base + weight * trait :=
  add_nonneg hb (mul_nonneg hw ht)

/-- `notice` charges only the severity not yet witnessed in the current incident. -/
def extra (witnessed severity : ℝ) : ℝ := max 0 (severity - witnessed)

theorem extra_eq_change (witnessed severity : ℝ) :
    extra witnessed severity = max witnessed severity - witnessed := by
  by_cases h : witnessed ≤ severity
  · rw [extra, max_eq_right (sub_nonneg.mpr h), max_eq_right h]
  · have h' : severity ≤ witnessed := le_of_not_ge h
    rw [extra, max_eq_left (sub_nonpos.mpr h'), max_eq_left h']
    ring

theorem extra_repeat {witnessed severity : ℝ} (h : severity ≤ witnessed) :
    extra witnessed severity = 0 :=
  max_eq_left (sub_nonpos.mpr h)

/-- The maximum witnessed severity stays below the largest possible incident severity. -/
theorem witnessed_cap {witnessed severity cap : ℝ} (hw : witnessed ≤ cap)
    (hs : severity ≤ cap) : max witnessed severity ≤ cap :=
  max_le hw hs

/-- Incremental charges telescope, so alternating incident kinds cannot multiply the cap. -/
theorem extra_pair (witnessed first second : ℝ) :
    extra witnessed first + extra (max witnessed first) second =
    max witnessed (max first second) - witnessed := by
  rw [extra_eq_change, extra_eq_change, max_assoc]
  ring

/-- A witnessed increment is never larger than the unused severity allowance. -/
theorem extra_cap {witnessed severity cap : ℝ} (hw : witnessed ≤ cap)
    (hs : severity ≤ cap) : extra witnessed severity ≤ cap - witnessed := by
  rw [extra_eq_change]
  exact sub_le_sub_right (witnessed_cap hw hs) witnessed

/-- The diary's oldest entries are dropped when its length exceeds the fixed limit. -/
def latest {α : Type*} (limit : ℕ) (entries : List α) : List α :=
  entries.drop (entries.length - limit)

theorem latest_length {α : Type*} (limit : ℕ) (entries : List α) :
    (latest limit entries).length ≤ limit := by
  simp only [latest, List.length_drop]
  omega

end

end Disposition
