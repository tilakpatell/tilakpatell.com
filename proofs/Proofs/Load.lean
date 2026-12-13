module

public import Mathlib

/-!
# The loading bar, proved

Dickansh's world's front door (`src/components/dickansh/loadplan.js`) fills one bar from the
stages of its load, each with its own stretch: a stage starting at `a`, the next at `b`, puts
`k` of the way through at `place a b k = a + (b − a) · clamp01 k`. The bar shown is held from
going back, `rise was now = max was (clamp01 now)`. The kolam is drawn a stroke at a time,
stroke `i` of `n` filled `clamp01 (v · n − i)`. Stated over the reals, the stages' starts as
variables, and proved:

* `place_bounds`, `place_start`, `place_end`, `place_mono`: a stage's share stays in its own
  stretch, starts at its start, ends where the next begins and never falls as the stage goes on;
* `place_next`: so every stage's place lies at or past the one before's;
* `rise_ge`, `rise_bounds`: the bar never goes back, and stays in [0, 1];
* `stroke_bounds`, `stroke_mono`, `stroke_order`: each stroke's fill lies in [0, 1], fills
  as the bar does, and a later stroke is never more drawn than an earlier one.

`loadplan.js`'s `unit` is `Math.min(1, Math.max(0, k))`, `clamp01` here (its own copy: a
`module`'s bodies are its own).
-/

namespace Load

public section

/-- `loadplan.js`'s `unit(k)`, `Math.min(1, Math.max(0, k))`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

/-- `loadplan.js`'s `place`: stage from `a` to `b` (the next's start), `k` of the way. -/
def place (a b k : ℝ) : ℝ := a + (b - a) * clamp01 k

theorem place_bounds {a b : ℝ} (hab : a ≤ b) (k : ℝ) : a ≤ place a b k ∧ place a b k ≤ b := by
  unfold place
  have h0 := clamp01_nonneg k
  have h1 := clamp01_le_one k
  have hd : 0 ≤ b - a := sub_nonneg.mpr hab
  constructor
  · nlinarith
  · nlinarith

theorem place_start (a b : ℝ) : place a b 0 = a := by
  simp [place, clamp01]

theorem place_end (a b : ℝ) : place a b 1 = b := by
  simp [place, clamp01]

theorem place_mono {a b : ℝ} (hab : a ≤ b) {k l : ℝ} (hkl : k ≤ l) : place a b k ≤ place a b l := by
  unfold place
  have := clamp01_mono hkl
  have hd : 0 ≤ b - a := sub_nonneg.mpr hab
  nlinarith

/-- A stage from `a` to `b` and the next from `b` to `c`: wherever each is, the next is no
further back. -/
theorem place_next {a b c : ℝ} (hab : a ≤ b) (hbc : b ≤ c) (k l : ℝ) :
    place a b k ≤ place b c l :=
  le_trans (place_bounds hab k).2 (place_bounds hbc l).1

/-- `loadplan.js`'s `rise`: the bar, never back. -/
def rise (was now : ℝ) : ℝ := max was (clamp01 now)

theorem rise_ge (was now : ℝ) : was ≤ rise was now := le_max_left _ _

theorem rise_bounds {was : ℝ} (h0 : 0 ≤ was) (h1 : was ≤ 1) (now : ℝ) :
    0 ≤ rise was now ∧ rise was now ≤ 1 :=
  ⟨le_trans h0 (le_max_left _ _), max_le h1 (clamp01_le_one now)⟩

/-- `loadplan.js`'s `kolamFills`: stroke `i` of `n`, with the bar at `v`. -/
def stroke (n i v : ℝ) : ℝ := clamp01 (clamp01 v * n - i)

theorem stroke_bounds (n i v : ℝ) : 0 ≤ stroke n i v ∧ stroke n i v ≤ 1 :=
  ⟨clamp01_nonneg _, clamp01_le_one _⟩

theorem stroke_mono {n : ℝ} (hn : 0 ≤ n) (i : ℝ) {v w : ℝ} (hvw : v ≤ w) :
    stroke n i v ≤ stroke n i w := by
  unfold stroke
  apply clamp01_mono
  have := clamp01_mono hvw
  nlinarith

theorem stroke_order (n v : ℝ) {i j : ℝ} (hij : i ≤ j) : stroke n j v ≤ stroke n i v := by
  unfold stroke
  apply clamp01_mono
  linarith

end

end Load
