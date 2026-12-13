module

public import Mathlib
public import Proofs.Curve

/-!
# The Central Finite Curve's traffic and the Gazorpians' hunt, proved

The Curve's people and ships (`src/components/curve/traffic.js` and `hunt.js`), stated over the
reals with their constants as variables (`TRIP`'s `open`, `shut` and `lead`, a trip's length,
speed and course, `HUNT.top`), and proved:

* `inK_bounds`, `inK_start`, `inK_meets`: a trip's first portal (`tripAt`'s `inK`) lies in
  [0, 1], is shut as the trip starts, and is whole where its opening hands over to its shutting,
  so it never jumps;
* `outK_bounds`, `outK_starts`, `outK_meets`: the second portal (`outK`) lies in [0, 1], starts
  from shut, and is whole where its opening hands over to its shutting, so long as the ship gets
  in no sooner than a portal takes to open;
* `shown_bounds`: how much of a ship shows lies in [0, 1];
* `along_lip`: a ship along its course moves no further than its speed times the time between
  two frames, so it never jumps;
* `step_le_top`, `step_le_gap`: a hunter's step is no more than its best speed allows, and never
  past the place it means to be;
* `ring_on_circle`, `ring_along`: a saucer on a ring round the Citadel is the ring's radius from
  it, whatever its angle and the ring's tilt, and flies along the ring, square to the way in.

`smooth` and its lemmas are `Proofs/Curve.lean`'s (`rules.js`'s `smooth`, as `traffic.js` and
`hunt.js` keep it).
-/

namespace CurveTraffic

open Curve

public section

/-! ## The portals of a trip -/

/-- `tripAt`'s `inK`: open over `o` from the start, held till `p` (the age the ship is through),
then shut over `s`. -/
noncomputable def inK (o s p age : ℝ) : ℝ :=
  if age < p then smooth (age / o) else 1 - smooth ((age - p) / s)

theorem inK_bounds (o s p age : ℝ) : 0 ≤ inK o s p age ∧ inK o s p age ≤ 1 := by
  unfold inK
  split_ifs
  · exact smooth_bounds _
  · obtain ⟨h0, h1⟩ := smooth_bounds ((age - p) / s)
    exact ⟨by linarith, by linarith⟩

theorem inK_start {o s p : ℝ} (hp : 0 < p) : inK o s p 0 = 0 := by
  simp only [inK, hp, ↓reduceIte, zero_div]
  exact smooth_zero (le_refl 0)

/-- At the handover the opening has finished (`p` is at least `o`: the ship starts only as the
portal is open) and the shutting has not begun. -/
theorem inK_meets {o s p : ℝ} (ho : 0 < o) (hp : o ≤ p) :
    smooth (p / o) = 1 - smooth ((p - p) / s) := by
  rw [smooth_one ((le_div_iff₀ ho).mpr (by linarith)), sub_self, zero_div, smooth_zero (le_refl 0)]
  ring

/-- `tripAt`'s `outK`: shut till `b` (`lead` and `open` before the ship gets there), opening
over `o`, held till `g` (the ship is in), then shut over `s`. -/
noncomputable def outK (o s b g age : ℝ) : ℝ :=
  if age < b then 0 else if age < g then smooth ((age - b) / o) else 1 - smooth ((age - g) / s)

theorem outK_bounds (o s b g age : ℝ) : 0 ≤ outK o s b g age ∧ outK o s b g age ≤ 1 := by
  unfold outK
  split_ifs
  · exact ⟨le_refl 0, zero_le_one⟩
  · exact smooth_bounds _
  · obtain ⟨h0, h1⟩ := smooth_bounds ((age - g) / s)
    exact ⟨by linarith, by linarith⟩

/-- It starts from shut: where it begins to open, its opening is nothing. -/
theorem outK_starts (o b : ℝ) : smooth ((b - b) / o) = 0 := by
  rw [sub_self, zero_div]
  exact smooth_zero (le_refl 0)

theorem outK_meets {o s b g : ℝ} (ho : 0 < o) (hg : o ≤ g - b) :
    smooth ((g - b) / o) = 1 - smooth ((g - g) / s) := by
  rw [smooth_one ((le_div_iff₀ ho).mpr (by linarith)), sub_self, zero_div, smooth_zero (le_refl 0)]
  ring

/-- `tripAt`'s `shown`: out of the first portal, times not yet into the second. -/
theorem shown_bounds (a b : ℝ) : 0 ≤ clamp01 a * clamp01 b ∧ clamp01 a * clamp01 b ≤ 1 := by
  refine ⟨mul_nonneg (clamp01_nonneg a) (clamp01_nonneg b), ?_⟩
  calc clamp01 a * clamp01 b ≤ 1 * 1 :=
        mul_le_mul (clamp01_le_one a) (clamp01_le_one b) (clamp01_nonneg b) zero_le_one
    _ = 1 := one_mul 1

/-! ## Along the course -/

/-- How far a ship's middle is along its course at `age`: it starts a length `L` behind the
first portal as it opens (`o`) and flies at `v`. -/
noncomputable def along (o v L age : ℝ) : ℝ := max 0 (age - o) * v - L

theorem along_lip {o v L : ℝ} (hv : 0 ≤ v) (a b : ℝ) :
    |along o v L a - along o v L b| ≤ v * |a - b| := by
  unfold along
  have key : |max 0 (a - o) - max 0 (b - o)| ≤ |a - b| := by
    rw [max_comm 0 (a - o), max_comm 0 (b - o)]
    calc |max (a - o) 0 - max (b - o) 0| ≤ |a - o - (b - o)| := abs_max_sub_max_le_abs _ _ _
      _ = |a - b| := by ring_nf
  have split : max 0 (a - o) * v - L - (max 0 (b - o) * v - L)
      = (max 0 (a - o) - max 0 (b - o)) * v := by ring
  calc |max 0 (a - o) * v - L - (max 0 (b - o) * v - L)|
        = |max 0 (a - o) - max 0 (b - o)| * v := by rw [split, abs_mul, abs_of_nonneg hv]
    _ ≤ |a - b| * v := mul_le_mul_of_nonneg_right key hv
    _ = v * |a - b| := mul_comm _ _

/-! ## The hunt -/

/-- `hunt.js`'s `toward`: a hunter `d` from its place, allowed `top * dt` this frame, goes the
lesser of the two along the way there. -/
theorem step_le_top (d top dt : ℝ) : min d (top * dt) ≤ top * dt := min_le_right _ _

theorem step_le_gap (d top dt : ℝ) : min d (top * dt) ≤ d := min_le_left _ _

/-! ## The Citadel's rings -/

/-- `ringAt`'s place: the flat circle's point turned up by the ring's tilt `τ`. -/
theorem ring_on_circle (r a τ : ℝ) :
    (r * Real.cos a) ^ 2 + (r * Real.sin a * Real.sin τ) ^ 2
      + (r * Real.sin a * Real.cos τ) ^ 2 = r ^ 2 := by
  have ha := Real.sin_sq_add_cos_sq a
  have ht := Real.sin_sq_add_cos_sq τ
  calc (r * Real.cos a) ^ 2 + (r * Real.sin a * Real.sin τ) ^ 2
        + (r * Real.sin a * Real.cos τ) ^ 2
      = r ^ 2 * (Real.cos a ^ 2 + Real.sin a ^ 2 * (Real.sin τ ^ 2 + Real.cos τ ^ 2)) := by ring
    _ = r ^ 2 := by rw [ht, mul_one, add_comm, ha, mul_one]

/-- Its way (before it's made a unit long, and turning either way, `w`): square to the way in. -/
theorem ring_along (r a τ w : ℝ) :
    r * Real.cos a * (-Real.sin a * w)
      + r * Real.sin a * Real.sin τ * (Real.cos a * w * Real.sin τ)
      + r * Real.sin a * Real.cos τ * (Real.cos a * w * Real.cos τ) = 0 := by
  have ht := Real.sin_sq_add_cos_sq τ
  calc r * Real.cos a * (-Real.sin a * w)
        + r * Real.sin a * Real.sin τ * (Real.cos a * w * Real.sin τ)
        + r * Real.sin a * Real.cos τ * (Real.cos a * w * Real.cos τ)
      = r * Real.sin a * Real.cos a * w * ((Real.sin τ ^ 2 + Real.cos τ ^ 2) - 1) := by ring
    _ = 0 := by rw [ht, sub_self, mul_zero]

end

end CurveTraffic
