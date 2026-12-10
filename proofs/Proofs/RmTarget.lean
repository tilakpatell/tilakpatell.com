module

public import Mathlib

/-!
# What E picks, proved

`src/components/rickmorty/world/rules.js`'s `targetScore`: a thing in reach (distance `d`, reach
`r > 0`, `d ≤ r`) scores `d / r + FACING (1 − a) / 2`, where `a ∈ [−1, 1]` is the cosine of the
angle between his facing and the way to it; `targets` puts the lowest first. Stated over the reals
with `FACING = 0.6`, and proved:

* `score_bounds`: a score lies in `[0, 1 + FACING]`, so a share of reach and a turn are weighed
  on one scale;
* `nearer_wins`: of two equally faced, the nearer share of its reach comes first;
* `faced_wins`: of two at the same share of their reach, the one more in front comes first;
* `ahead_beats_behind`: one straight ahead comes before one right behind him unless it is more
  than `FACING` further off, as a share of reach.
-/

namespace RmTarget

public section

/-- `rules.js`'s `FACING`. -/
noncomputable def FACING : ℝ := 0.6

/-- `targetScore`, with `k = d / r` the share of reach. -/
noncomputable def score (k a : ℝ) : ℝ := k + FACING * (1 - a) / 2

theorem score_bounds {k a : ℝ} (hk0 : 0 ≤ k) (hk1 : k ≤ 1) (ha0 : -1 ≤ a) (ha1 : a ≤ 1) :
    0 ≤ score k a ∧ score k a ≤ 1 + FACING := by
  unfold score FACING
  constructor <;> nlinarith

theorem nearer_wins {k₁ k₂ a : ℝ} (h : k₁ < k₂) : score k₁ a < score k₂ a := by
  unfold score
  linarith

theorem faced_wins {k a₁ a₂ : ℝ} (h : a₂ < a₁) : score k a₁ < score k a₂ := by
  unfold score FACING
  nlinarith

theorem ahead_beats_behind {k₁ k₂ : ℝ} (h : k₁ < k₂ + FACING) : score k₁ 1 < score k₂ (-1) := by
  unfold score
  linarith

end

end RmTarget
