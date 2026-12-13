module

public import Mathlib

/-!
# The runtime's pace, proved

`src/lib/three/pace.js` softens a world a step at a time when its frames run late and, on the
world runtime, climbs back a step after a clean wait. Its rule, stated over the reals (the levels
over the integers), its constants as variables, and proved:

* `hold_grows`, `hold_le`, `hold_fixed`: a climb that the late frames followed straight back makes
  the next wait `nextHold h L = min (2 * h) L` (the JS's `nextHold`), never shorter than it was,
  never past the longest `L`, and held there once it is reached;
* `hold_iter`: after `k` such climbs the wait is `min (2 ^ k * h) L`: it doubles, bounded, so the
  climbs only ever come more rarely and a see-saw dies away;
* `climb_waits`, `climb_stays`: the pace climbs (`climbs`) only once its clean time has reached
  its wait, and a climb lands one step sharper, never past its ceiling;
* `softer_between`, `sharper_between`, `softer_one`, `sharper_one`: a step down or up stays
  between the ceiling and the last step, and moves one step at most;
* `falls_ge_floor`, `falls_le_first`: steps that only fall end on their floor and start at their
  sharpest, so every step lies between the two;
* `runtime_between`, `runtime_falls`: the runtime's own steps (`RUNTIME_STEPS`: 1, 0.85, 0.78,
  0.72, 0.67) only fall, and lie between 0.67 and 1;
* `start_between`, `start_nonneg`: the calibration's retry (`calibrate.js`'s `startOf`) starts a
  visit's walk at the step kept or one sharper, never past the sharpest.
-/

namespace Pace

public section

/-- `pace.js`'s `nextHold(hold, longest)`. -/
noncomputable def nextHold (h L : ℝ) : ℝ := min (2 * h) L

theorem hold_grows {h L : ℝ} (hh : 0 ≤ h) (hL : h ≤ L) : h ≤ nextHold h L :=
  le_min (by linarith) hL

theorem hold_le (h L : ℝ) : nextHold h L ≤ L := min_le_right _ _

theorem hold_fixed {L : ℝ} (hL : 0 ≤ L) : nextHold L L = L :=
  min_eq_right (by linarith)

/-- `k` failed climbs in a row from a wait `h` within the longest `L`. -/
theorem hold_iter {h L : ℝ} (hh : 0 ≤ h) (hL : 0 ≤ L) :
    ∀ k : ℕ, (fun w => nextHold w L)^[k] (min h L) = min (2 ^ k * h) L := by
  intro k
  induction k with
  | zero => simp
  | succ k ih =>
    rw [Function.iterate_succ_apply', ih]
    unfold nextHold
    have h2 : (0 : ℝ) ≤ 2 ^ k * h := mul_nonneg (pow_nonneg (by norm_num) k) hh
    rw [pow_succ]
    rcases le_total (2 ^ k * h) L with hk | hk
    · rw [min_eq_left hk]
      ring_nf
    · rw [min_eq_right hk]
      have : L ≤ 2 ^ k * 2 * h := by nlinarith
      rw [min_eq_right (by linarith), min_eq_right this]

/-- `pace.js`'s `climbs({ climb, level, ceiling, clean, hold })`. -/
def climbs (climb : Prop) (level ceiling : ℤ) (clean hold : ℝ) : Prop :=
  climb ∧ ceiling < level ∧ hold ≤ clean

/-- `pace.js`'s `softer(level, last)`. -/
def softer (level last : ℤ) : ℤ := min (level + 1) last

/-- `pace.js`'s `sharper(level, ceiling)`. -/
def sharper (level ceiling : ℤ) : ℤ := max (level - 1) ceiling

theorem climb_waits {climb : Prop} {l c : ℤ} {clean hold : ℝ} (h : climbs climb l c clean hold) :
    hold ≤ clean :=
  h.2.2

theorem climb_stays {climb : Prop} {l c : ℤ} {clean hold : ℝ} (h : climbs climb l c clean hold) :
    c ≤ sharper l c ∧ sharper l c = l - 1 := by
  have hc := h.2.1
  unfold sharper
  exact ⟨le_max_right _ _, max_eq_left (by omega)⟩

theorem softer_between {l c last : ℤ} (hc : c ≤ l) (hl : l ≤ last) :
    c ≤ softer l last ∧ softer l last ≤ last := by
  unfold softer
  constructor
  · exact le_min (by omega) (by omega)
  · exact min_le_right _ _

theorem sharper_between {l c last : ℤ} (hc : c ≤ l) (hl : l ≤ last) :
    c ≤ sharper l c ∧ sharper l c ≤ last := by
  unfold sharper
  constructor
  · exact le_max_right _ _
  · exact max_le (by omega) (by omega)

theorem softer_one (l last : ℤ) : softer l last ≤ l + 1 := min_le_left _ _

theorem sharper_one (l c : ℤ) : l - 1 ≤ sharper l c := le_max_left _ _

/-- Steps that only fall end on their floor: every step is at or over the last. -/
theorem falls_ge_floor {s : ℕ → ℝ} {n : ℕ} (hs : Antitone s) {i : ℕ} (hi : i ≤ n) : s n ≤ s i :=
  hs hi

/-- … and at or under the first, the sharpest. -/
theorem falls_le_first {s : ℕ → ℝ} (hs : Antitone s) (i : ℕ) : s i ≤ s 0 :=
  hs (Nat.zero_le i)

/-- `pace.js`'s `RUNTIME_STEPS`. -/
noncomputable def runtimeSteps : Fin 5 → ℝ := ![1, 0.85, 0.78, 0.72, 0.67]

theorem runtime_between (i : Fin 5) : 0.67 ≤ runtimeSteps i ∧ runtimeSteps i ≤ 1 := by
  fin_cases i <;> norm_num [runtimeSteps]

theorem runtime_falls (i : Fin 4) : runtimeSteps i.succ < runtimeSteps i.castSucc := by
  fin_cases i <;> norm_num [runtimeSteps]

/-- `calibrate.js`'s `startOf`: a step sharper when a retry is due (and the step kept isn't the
sharpest), else the step kept. -/
def startOf (l : ℤ) (due : Prop) [Decidable due] : ℤ := if due ∧ 0 < l then l - 1 else l

theorem start_between (l : ℤ) (due : Prop) [Decidable due] :
    l - 1 ≤ startOf l due ∧ startOf l due ≤ l := by
  unfold startOf
  split_ifs <;> omega

theorem start_nonneg {l : ℤ} (hl : 0 ≤ l) (due : Prop) [Decidable due] : 0 ≤ startOf l due := by
  unfold startOf
  split_ifs with h
  · omega
  · exact hl

end

end Pace
