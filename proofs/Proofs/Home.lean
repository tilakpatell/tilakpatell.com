module

public import Mathlib

/-!
# The home system grown about its sun, proved

The home sun grew past the biggest world, and the whole home system with it by one factor,
`k` (`src/components/universe/scale.js`'s `SUN_SCALE`): the stations' ring and the stations, the
belt, the edge, the ceiling and the high lanes (`layout.js`, `universes.js`, `ship.js`,
`lanes.js`; the phone too, till it left the home system for the Vault on 2026-12-13). The rules
the sun was held by (`scale.test.js`), and what the growth changes, stated over the reals and
proved:

* `ratio_kept`, `past_kept`: a share of one home length in another, and a rule that one is past
  so many of another (the ring past 1.8 of the sun's radius, the sun past 3.5 stations), are as
  they were;
* `over_world_kept`: a sun that out-sized a world that is not grown still does, grown;
* `room_kept`: the ceiling's room over the sun (`SUN.r < SHIP.ceiling − 20`) only widens;
* `lane_kept`: the arrival's crossing, at `lane.at / k` of a park `k` times further
  (`arrival/parks.js`), is the same way off the ship;
* `belt_kept`: the belt sown `k²` times more over its band grown `k` times across
  (`scene.js`'s `createBelt` count) is as thick with rocks;
* `year_scaled`, `speed_scaled`, `speed_slower`: by the year's law (`lib/space/year.js`'s
  `yearAt`, Kepler's 3/2), a ring `k` times wider takes `k ^ 3/2` times as long a turn, at
  `1 / √k` the speed: the stations go round slower on their wider ring.
-/

open Real

namespace Home

public section

theorem ratio_kept {k a b : ℝ} (hk : k ≠ 0) : k * a / (k * b) = a / b :=
  mul_div_mul_left a b hk

theorem past_kept {k a b c : ℝ} (hk : 0 < k) : c * (k * b) < k * a ↔ c * b < a := by
  constructor <;> intro h <;> nlinarith

theorem over_world_kept {k s w c : ℝ} (hk : 1 ≤ k) (hs : 0 ≤ s) (h : c * w < s) :
    c * w < k * s := by
  nlinarith

theorem room_kept {k r ceil gap : ℝ} (hk : 1 ≤ k) (hg : 0 ≤ gap) (h : r < ceil - gap) :
    k * r < k * ceil - gap := by
  nlinarith [mul_nonneg (sub_nonneg.mpr hk) (by linarith : (0 : ℝ) ≤ ceil - r)]

theorem lane_kept {k share d : ℝ} (hk : k ≠ 0) : share / k * (k * d) = share * d := by
  field_simp

theorem belt_kept {k n i o : ℝ} (hk : k ≠ 0) :
    k ^ 2 * n / (π * ((k * o) ^ 2 - (k * i) ^ 2)) = n / (π * (o ^ 2 - i ^ 2)) := by
  have e : π * ((k * o) ^ 2 - (k * i) ^ 2) = k ^ 2 * (π * (o ^ 2 - i ^ 2)) := by ring
  rw [e, mul_div_mul_left _ _ (pow_ne_zero 2 hk)]

/-- `yearAt(out)`: the seconds a turn takes at `out`, `cycle / (K · (1000 / out) ^ 1.5)`. -/
noncomputable def yearAt (cycle K out : ℝ) : ℝ := cycle / (K * (1000 / out) ^ (3 / 2 : ℝ))

theorem year_scaled {cycle K out k : ℝ} (hK : 0 < K) (hout : 0 < out) (hk : 0 < k) :
    yearAt cycle K (k * out) = k ^ (3 / 2 : ℝ) * yearAt cycle K out := by
  unfold yearAt
  have e : 1000 / (k * out) = 1000 / out / k := by field_simp
  have ha : 0 < (1000 / out) ^ (3 / 2 : ℝ) := by positivity
  have hp : 0 < k ^ (3 / 2 : ℝ) := by positivity
  rw [e, Real.div_rpow (by positivity) hk.le]
  field_simp

/-- A turn's speed at `out`: once round, `2π · out`, in its year. -/
noncomputable def speedAt (cycle K out : ℝ) : ℝ := 2 * π * out / yearAt cycle K out

theorem speed_scaled {cycle K out k : ℝ} (hc : 0 < cycle) (hK : 0 < K) (hout : 0 < out)
    (hk : 0 < k) : speedAt cycle K (k * out) * k ^ (1 / 2 : ℝ) = speedAt cycle K out := by
  unfold speedAt
  rw [year_scaled hK hout hk]
  have hy : 0 < yearAt cycle K out := by unfold yearAt; positivity
  have hh : 0 < k ^ (1 / 2 : ℝ) := by positivity
  have e : k ^ (3 / 2 : ℝ) = k * k ^ (1 / 2 : ℝ) := by
    rw [show (3 / 2 : ℝ) = 1 + 1 / 2 by norm_num, Real.rpow_add hk, Real.rpow_one]
  rw [e]
  field_simp

theorem speed_slower {cycle K out k : ℝ} (hc : 0 < cycle) (hK : 0 < K) (hout : 0 < out)
    (hk : 1 < k) : speedAt cycle K (k * out) < speedAt cycle K out := by
  have h := speed_scaled hc hK hout (by linarith : (0 : ℝ) < k)
  have hs : 0 < speedAt cycle K (k * out) := by
    unfold speedAt yearAt
    have : 0 < k * out := by nlinarith
    positivity
  have hr : 1 < k ^ (1 / 2 : ℝ) := Real.one_lt_rpow hk (by norm_num)
  nlinarith

end

end Home
