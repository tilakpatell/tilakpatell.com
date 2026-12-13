module

public import Mathlib

/-!
# The great portals' crossings, proved

The owner's ask (2026-12-10): through the Star Wars gate and the Curve Rift, the portal sucks the
ship through, and its own picture plays, not hyperspace's; ships come out of it the other way.
`src/components/hyperspace3d/crossing.js`'s maths, stated over the reals with its constants as
variables, and proved:

* `shot_le_cover`, `pull_start`, `pull_end`, `pull_mono`, `cover_corner`, `past_mono`: the pull's
  zoom `s (c / s) ^ (p ^ k)` starts at the size the map's shot leaves the mouth (`s`, never more
  than the cover `c`), ends at the cover as the page changes, only ever grows on the way, and the
  cover is past the view's corners; after it, `c (1 + x / 120) ^ 2` only grows too;
* `eye_start`, `eye_end`, `eye_nearer`: the mouth's eye starts where the map's shot has it, is in
  the middle as the page is covered, and only ever comes nearer the middle;
* `chase_far`, `chase_near`, `chase_between`, `chase_anti`: the ship caught up with, `F (N / F) ^ e`
  ahead, is `F` off (a spark in the eye) at the start, at its ride place `N` at the end, between
  the two all the way, and only ever comes nearer;
* `place_start`, `place_past`, `place_mono`, `fade_bounds`: a ship of the traffic comes from `FAR`
  ahead, ends past the camera by more than its length, comes on at one speed, and fades in by a
  share in `[0, 1]`;
* `round_bounds`: the time into a ship's latest round, `s − at − ⌊(s − at) / every⌋ every`, is in
  `[0, every)`, so with its pass shorter than `every` one copy of a ship is enough.
-/

open Real

namespace Crossing

public section

/-! ## The pull (`mouthAt`) -/

/-- Any portal's shot mouth, `s min(1, a)` half-heights with `s` at most one and a half (`MOUTH`'s
are 0.46 to 1.5: Rick's portal home takes up the Curve's, past the page's top and bottom), is
inside the cover, `1.12 √(a² + 1)`: `min(1, a)²` is at most `(1 + a²) / 2`, so the mouth squared
is at most `1.125 (a² + 1)`, under the cover's `1.2544 (a² + 1)`. -/
theorem shot_le_cover {a s : ℝ} (ha : 0 < a) (hs : s ≤ 3 / 2) :
    s * min 1 a ≤ 1.12 * √(a ^ 2 + 1) := by
  set m := min 1 a with hm
  have h0 : 0 ≤ m := le_min zero_le_one ha.le
  have h1 : m ≤ 1 := min_le_left _ _
  have h2 : m ≤ a := min_le_right _ _
  have hr0 : 0 ≤ √(a ^ 2 + 1) := Real.sqrt_nonneg _
  have hss : √(a ^ 2 + 1) ^ 2 = a ^ 2 + 1 := Real.sq_sqrt (by positivity)
  have hmm : 3 / 2 * m ≤ 1.12 * √(a ^ 2 + 1) := by
    nlinarith [mul_le_mul h1 h1 h0 zero_le_one, mul_le_mul h2 h2 h0 ha.le,
      sq_nonneg (3 / 2 * m - 1.12 * √(a ^ 2 + 1)), mul_nonneg h0 hr0]
  calc s * m ≤ 3 / 2 * m := mul_le_mul_of_nonneg_right hs h0
    _ ≤ 1.12 * √(a ^ 2 + 1) := hmm

/-- The mouth's eye, `e (1 − x)` off the middle as the pull's eased share `x` runs `0 … 1`, is
where the shot has it at the start, in the middle at the end, and only ever nearer the middle on
the way. -/
theorem eye_start (e : ℝ) : e * (1 - 0) = e := by ring

theorem eye_end (e : ℝ) : e * (1 - 1) = 0 := by ring

theorem eye_nearer {e x y : ℝ} (hxy : x ≤ y) (hy : y ≤ 1) :
    |e * (1 - y)| ≤ |e * (1 - x)| := by
  rw [abs_mul, abs_mul]
  apply mul_le_mul_of_nonneg_left _ (abs_nonneg e)
  rw [abs_of_nonneg (by linarith), abs_of_nonneg (by linarith)]
  linarith

/-- The mouth `p` of the way through the pull (its share to the power `k`). -/
noncomputable def pull (s c k p : ℝ) : ℝ := s * (c / s) ^ (p ^ k)

theorem pull_start {s c k : ℝ} (hk : 0 < k) : pull s c k 0 = s := by
  unfold pull
  rw [Real.zero_rpow hk.ne', Real.rpow_zero, mul_one]

theorem pull_end {s c k : ℝ} (hs : 0 < s) : pull s c k 1 = c := by
  unfold pull
  rw [Real.one_rpow, Real.rpow_one]
  field_simp

/-- Drawn in, the mouth only ever grows. -/
theorem pull_mono {s c k p q : ℝ} (hs : 0 < s) (hc : s ≤ c) (hk : 0 < k) (hp : 0 ≤ p)
    (hpq : p ≤ q) :
    pull s c k p ≤ pull s c k q := by
  unfold pull
  have hcs : 1 ≤ c / s := by rw [le_div_iff₀ hs]; linarith
  have he : p ^ k ≤ q ^ k := Real.rpow_le_rpow hp hpq hk.le
  exact mul_le_mul_of_nonneg_left (Real.rpow_le_rpow_of_exponent_le hcs he) hs.le

/-- The cover, `1.12` of the way to the corner, is past the corner. -/
theorem cover_corner {r : ℝ} (hr : 0 ≤ r) : r ≤ 1.12 * r := by linarith

/-- After the page has changed under it, the mouth swells on and never back. -/
theorem past_mono {c x y : ℝ} (hc : 0 ≤ c) (hx : 0 ≤ x) (hxy : x ≤ y) :
    c * (1 + x / 120) ^ 2 ≤ c * (1 + y / 120) ^ 2 := by
  apply mul_le_mul_of_nonneg_left _ hc
  have : 1 + x / 120 ≤ 1 + y / 120 := by linarith
  have h0 : 0 ≤ 1 + x / 120 := by positivity
  nlinarith

/-! ## The ship caught up with (`chaseAt`) -/

/-- How far ahead the ship is, `e` of the way (eased) from a spark `F` off to its place `N`. -/
noncomputable def chase (F N e : ℝ) : ℝ := F * (N / F) ^ e

theorem chase_far {F N : ℝ} : chase F N 0 = F := by
  unfold chase
  rw [Real.rpow_zero, mul_one]

theorem chase_near {F N : ℝ} (hF : 0 < F) : chase F N 1 = N := by
  unfold chase
  rw [Real.rpow_one]
  field_simp

theorem chase_between {F N e : ℝ} (hN : 0 < N) (hNF : N ≤ F) (he0 : 0 ≤ e) (he1 : e ≤ 1) :
    N ≤ chase F N e ∧ chase F N e ≤ F := by
  have hF : 0 < F := hN.trans_le hNF
  have hr0 : 0 < N / F := div_pos hN hF
  have hr1 : N / F ≤ 1 := (div_le_one hF).mpr hNF
  unfold chase
  constructor
  · have : N / F ≤ (N / F) ^ e := by
      have := Real.rpow_le_rpow_of_exponent_ge hr0 hr1 he1
      rwa [Real.rpow_one] at this
    calc N = F * (N / F) := by field_simp
      _ ≤ F * (N / F) ^ e := mul_le_mul_of_nonneg_left this hF.le
  · have : (N / F) ^ e ≤ 1 := Real.rpow_le_one hr0.le hr1 he0
    calc F * (N / F) ^ e ≤ F * 1 := mul_le_mul_of_nonneg_left this hF.le
      _ = F := mul_one F

/-- It only ever comes nearer. -/
theorem chase_anti {F N e f : ℝ} (hN : 0 < N) (hNF : N ≤ F) (hef : e ≤ f) :
    chase F N f ≤ chase F N e := by
  have hF : 0 < F := hN.trans_le hNF
  unfold chase
  exact mul_le_mul_of_nonneg_left
    (Real.rpow_le_rpow_of_exponent_ge (div_pos hN hF) ((div_le_one hF).mpr hNF) hef) hF.le

/-! ## The traffic (`placeOf`, `passOf`) -/

/-- Where a ship `len` long is, `u` along its pass: `FAR` ahead to past the camera. -/
def place (far len u : ℝ) : ℝ := -far + (far + len + 4) * u

theorem place_start {far len : ℝ} : place far len 0 = -far := by unfold place; ring

/-- At the end of its pass it is past the camera by more than its length (its tail behind the
lens). -/
theorem place_past {far len : ℝ} : len < place far len 1 := by unfold place; linarith

/-- It comes on, at one speed. -/
theorem place_mono {far len u v : ℝ} (h : 0 ≤ far + len + 4) (huv : u ≤ v) :
    place far len u ≤ place far len v := by
  unfold place
  nlinarith

/-- Its fade, `clamp(u / 0.1)`, is a share. -/
theorem fade_bounds (u : ℝ) : 0 ≤ max 0 (min 1 (u / 0.1)) ∧ max 0 (min 1 (u / 0.1)) ≤ 1 :=
  ⟨le_max_left _ _, max_le zero_le_one (min_le_left _ _)⟩

/-- The time into a ship's latest round is in `[0, every)`. -/
theorem round_bounds {t every : ℝ} (he : 0 < every) :
    0 ≤ t - ⌊t / every⌋ * every ∧ t - ⌊t / every⌋ * every < every := by
  have h1 : (⌊t / every⌋ : ℝ) ≤ t / every := Int.floor_le _
  have h2 : t / every < ⌊t / every⌋ + 1 := Int.lt_floor_add_one _
  constructor
  · have := mul_le_mul_of_nonneg_right h1 he.le
    rw [div_mul_cancel₀ t he.ne'] at this
    linarith
  · have := mul_lt_mul_of_pos_right h2 he
    rw [div_mul_cancel₀ t he.ne'] at this
    linarith

end

end Crossing
