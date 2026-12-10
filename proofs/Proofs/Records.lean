module

public import Mathlib

/-!
# A place's record, proved

The stars, par and best of the Rick and Morty places' games
(`src/components/rickmorty/world/dimensions/records.js`), stated over the reals and proved:

* `stars_bounds`: a won run has between one star and three (`starsOf`);
* `stars_anti`, `stars_clean`: a faster run never has fewer stars, nor a clean one;
* `stars_three`: three stars is exactly a clean run at or under par;
* `par_inside`: a clocked game's par, `PAR_SHARE` (3/5) of its clock, is above nothing and
  under the clock, so a par run can be won before the clock runs out;
* `better_irrefl`, `better_trans`, `better_total`: `better` is a strict order, and of two runs
  that differ in stars or time one beats the other, so a kept best is never swapped for its equal;
* `tally_step`: a frame adds between nothing and a tenth of a second to a run (`tallyRun`'s
  `FRAME`), so a hidden tab or a slow frame is never a long run;
* `memory_bounds`, `memory_mono`, `memory_step`: a replayed sequence's running order
  (`games/sequence.js`'s `memoryLength`) is never shorter than the place's own nor longer than its
  sets, grows with each win, and by at most one set a win;
* `mult_bounds`, `mult_mono`: the song's multiplier (`games/rhythm.js`'s `multOf`) is between one
  and its cap, and never falls as a streak grows; `points_le`: so a hit scores at most a great's
  points times the cap;
* `grade_order`: the grades' thresholds stand in order, so a better share never grades lower;
* `drain_bounds`, `drain_anti`: a replay's drain (`games/power.js`'s `drainRate`) is between one and
  1 + ramp a second a second, and never slower as the charge runs down;
* `hold_bounds`, `hold_in_up`: a ring's fill (`games/hold.js`'s `stepHold`) stays between empty and
  full, and never falls while Morty stands in it; `hold_par_above`: its par is above its fill time;
* `rift_streak`, `rift_short`, `rift_pace`: the Rift of the day's streak (`dimensions/rift.js`'s
  `winRift`) is at least one after a win and its best never below it, and its twists only ever make
  a game harder: a short clock is under the game's own, a ring's hunters out no later.
-/

namespace Records

public section

/-! ## Stars -/

/-- `starsOf`: one for the win, one at or under par, one for a clean run. -/
noncomputable def stars (t par : ℝ) (clean : Bool) : ℕ :=
  1 + (if t ≤ par then 1 else 0) + (if clean then 1 else 0)

theorem stars_bounds (t par : ℝ) (c : Bool) : 1 ≤ stars t par c ∧ stars t par c ≤ 3 := by
  unfold stars
  constructor <;> split_ifs <;> simp

theorem stars_anti {t u par : ℝ} (htu : t ≤ u) (c : Bool) : stars u par c ≤ stars t par c := by
  unfold stars
  by_cases hu : u ≤ par
  · have ht : t ≤ par := le_trans htu hu
    simp [hu, ht]
  · simp only [hu, ite_false]
    split_ifs <;> omega

theorem stars_clean (t par : ℝ) (c : Bool) : stars t par c ≤ stars t par true := by
  unfold stars
  cases c <;> simp

theorem stars_three (t par : ℝ) (c : Bool) : stars t par c = 3 ↔ t ≤ par ∧ c = true := by
  unfold stars
  by_cases h : t ≤ par <;> cases c <;> simp [h]

/-! ## Par -/

/-- `PAR_SHARE`. -/
noncomputable def share : ℝ := 3 / 5

theorem par_inside {s : ℝ} (hs : 0 < s) : 0 < share * s ∧ share * s < s := by
  unfold share
  constructor <;> nlinarith

/-! ## The best -/

/-- `better`: more stars, or as many and faster. -/
def better (s t : ℕ × ℝ) : Prop := s.1 > t.1 ∨ (s.1 = t.1 ∧ s.2 < t.2)

theorem better_irrefl (s : ℕ × ℝ) : ¬ better s s := by
  unfold better
  rintro (h | ⟨-, h⟩) <;> exact lt_irrefl _ h

theorem better_trans {r s t : ℕ × ℝ} (hrs : better r s) (hst : better s t) : better r t := by
  unfold better at *
  rcases hrs with h1 | ⟨e1, h1⟩ <;> rcases hst with h2 | ⟨e2, h2⟩
  · exact Or.inl (lt_trans h2 h1)
  · exact Or.inl (by omega)
  · exact Or.inl (by omega)
  · exact Or.inr ⟨e1.trans e2, lt_trans h1 h2⟩

theorem better_total (s t : ℕ × ℝ) (h : s ≠ t) : better s t ∨ better t s := by
  unfold better
  rcases lt_trichotomy s.1 t.1 with h1 | h1 | h1
  · exact Or.inr (Or.inl h1)
  · rcases lt_trichotomy s.2 t.2 with h2 | h2 | h2
    · exact Or.inl (Or.inr ⟨h1, h2⟩)
    · exact absurd (Prod.ext h1 h2) h
    · exact Or.inr (Or.inr ⟨h1.symm, h2⟩)
  · exact Or.inl (Or.inl h1)

/-! ## A run's time -/

/-- `tallyRun`'s step: a frame's time, at least nothing and at most `FRAME`, a tenth. -/
noncomputable def step (dt : ℝ) : ℝ := min (max dt 0) (1 / 10)

theorem tally_step (dt : ℝ) : 0 ≤ step dt ∧ step dt ≤ 1 / 10 := by
  unfold step
  exact ⟨le_min (le_max_right _ _) (by norm_num), min_le_right _ _⟩

/-! ## A replayed sequence's length -/

/-- `memoryLength`: the place's `need` and a set a win, never past its `items`. -/
def memory (need items wins : ℕ) : ℕ := min items (need + wins)

theorem memory_bounds {need items : ℕ} (h : need ≤ items) (wins : ℕ) :
    need ≤ memory need items wins ∧ memory need items wins ≤ items := by
  unfold memory
  exact ⟨le_min h (Nat.le_add_right _ _), min_le_left _ _⟩

theorem memory_mono (need items : ℕ) {w v : ℕ} (h : w ≤ v) :
    memory need items w ≤ memory need items v := by
  unfold memory
  exact min_le_min (le_refl _) (by omega)

theorem memory_step (need items wins : ℕ) :
    memory need items (wins + 1) ≤ memory need items wins + 1 := by
  unfold memory
  omega

/-! ## The song's multiplier and grades -/

/-- `multOf`: one more for every `every` hits in a row, held to `cap`. -/
def mult (every cap streak : ℕ) : ℕ := min cap (1 + streak / every)

theorem mult_bounds {every cap : ℕ} (hc : 1 ≤ cap) (streak : ℕ) :
    1 ≤ mult every cap streak ∧ mult every cap streak ≤ cap := by
  unfold mult
  exact ⟨le_min hc (Nat.le_add_right _ _), min_le_left _ _⟩

theorem mult_mono (every cap : ℕ) {s t : ℕ} (h : s ≤ t) :
    mult every cap s ≤ mult every cap t := by
  unfold mult
  exact min_le_min (le_refl _) (Nat.add_le_add_left (Nat.div_le_div_right h) _)

/-- A hit's points: its grade's (a good's no more than a great's) times the multiplier. -/
theorem points_le {good great every cap streak : ℕ} (hg : good ≤ great) (p : ℕ)
    (hp : p = good ∨ p = great) :
    p * mult every cap streak ≤ great * cap := by
  have hm := min_le_left cap (1 + streak / every)
  have : p ≤ great := by rcases hp with rfl | rfl <;> omega
  exact Nat.mul_le_mul this hm

/-- The grades' thresholds: S at 0.95, A at 0.85, B at 0.7, C below. -/
noncomputable def gradeRank (share : ℝ) : ℕ :=
  if 0.95 ≤ share then 3 else if 0.85 ≤ share then 2 else if 0.7 ≤ share then 1 else 0

theorem grade_order {a b : ℝ} (h : a ≤ b) : gradeRank a ≤ gradeRank b := by
  unfold gradeRank
  split_ifs <;> first | omega | linarith

/-! ## A replay's quickening drain -/

/-- `drainRate`: one, and `ramp` more as the charge's share runs out (the share held to [0, 1]). -/
noncomputable def drain (ramp share : ℝ) : ℝ := 1 + ramp * (1 - min 1 (max 0 share))

theorem drain_bounds {ramp : ℝ} (hr : 0 ≤ ramp) (share : ℝ) :
    1 ≤ drain ramp share ∧ drain ramp share ≤ 1 + ramp := by
  unfold drain
  have h0 : 0 ≤ min 1 (max 0 share) := le_min zero_le_one (le_max_left _ _)
  have h1 : min 1 (max 0 share) ≤ 1 := min_le_left _ _
  constructor <;> nlinarith

theorem drain_anti {ramp : ℝ} (hr : 0 ≤ ramp) {a b : ℝ} (h : a ≤ b) :
    drain ramp b ≤ drain ramp a := by
  unfold drain
  have : min 1 (max 0 a) ≤ min 1 (max 0 b) := min_le_min (le_refl _) (max_le_max (le_refl _) h)
  nlinarith

/-! ## A ring to hold -/

/-- `stepHold`'s fill: a step `k` (the frame's share of the fill time) up in the ring, `d · k`
down out of it, held to [0, 1]. -/
noncomputable def holdStep (d k fill : ℝ) (inside : Bool) : ℝ :=
  min 1 (max 0 (fill + if inside then k else -(d * k)))

theorem hold_bounds (d k fill : ℝ) (inside : Bool) :
    0 ≤ holdStep d k fill inside ∧ holdStep d k fill inside ≤ 1 := by
  unfold holdStep
  exact ⟨le_min zero_le_one (le_max_left _ _), min_le_left _ _⟩

theorem hold_in_up {d k fill : ℝ} (hk : 0 ≤ k) (h1 : fill ≤ 1) :
    fill ≤ holdStep d k fill true := by
  unfold holdStep
  simp only [ite_true]
  exact le_min h1 (le_max_of_le_right (by linarith))

/-- `parOf` for a ring: a quarter more than its fill time. -/
theorem hold_par_above {s : ℝ} (hs : 0 < s) : s < 5 / 4 * s := by linarith

/-! ## The Rift of the day -/

/-- `winRift`: a win the day after the last goes on from its streak, else starts at one. -/
def riftStreak (yesterday : Bool) (streak : ℕ) : ℕ := if yesterday then streak + 1 else 1

theorem rift_streak (yesterday : Bool) (streak best : ℕ) :
    1 ≤ riftStreak yesterday streak ∧
      riftStreak yesterday streak ≤ max best (riftStreak yesterday streak) := by
  unfold riftStreak
  constructor
  · split_ifs <;> omega
  · exact le_max_right _ _

/-- `CLOCK_SHARE`, seven tenths: a short clock is under the game's own. -/
theorem rift_short {s : ℝ} (hs : 0 < s) : 7 / 10 * s < s := by linarith

/-- `RELEASE_PACE`, two: the fill a hunter's released at is reached no later. -/
theorem rift_pace {fill : ℝ} (h : 0 ≤ fill) : fill ≤ min 1 (2 * fill) ∨ 1 ≤ fill := by
  by_cases h1 : 1 ≤ fill
  · exact Or.inr h1
  · left; exact le_min (by linarith) (by linarith)

end

end Records
