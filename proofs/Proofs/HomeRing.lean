module

public import Mathlib
public import Proofs.Home

/-!
# The home stations' ring out of the sun's glow, proved

The owner, 2026-12-12: "make it so the home sector is further from the sun". The six stations'
ring (`src/components/universe/layout.js`'s `RING`) is `RING_OUT` of the sun's radius `r` out,
by a rule: every station's whole reach, and a ship parked off it, out past where the corona
starts to fade (`CORONA`, `fade · reach` radii: `sun.js`'s shader), and so past the star's hot
zone (`starHeat.js`'s `hotEdge`, `edge · r`). The belt and the system's edge move out with the
ring by `HOME_OUT`, the ring's growth. Stated over the reals, the constants as variables, and
proved; `homeRing.test.js` holds each on the real numbers:

* `park_clear`, `ring_clear`: a point within `reach + park` of a station on a ring `R` out is at
  least `R − reach − park` from the sun (the triangle inequality), so a ring with
  `fade · r + reach + park ≤ R` keeps every station, its bay and a parked ship out of the glow,
  and, the glow past the hot zone, out of the heat by `(fade − edge) · r` more;
* `ring_numbers`: with `r = 110`, `R = 2.6 r`, the biggest reach `36.96` and a park of `4`,
  `2.2 r + 36.96 + 4 ≤ R` and the hot zone `1.3 r` is cleared by 102 and more;
* `belt_clear`: the belt's inside `130 · ∛3 · (110 / 75) · (39 / 28)` is past the ring and a
  station's reach by a reach again;
* `chord_six`, `spaced`: six stations evenly round a ring `R` out are `2R sin(π/6) = R` apart,
  more than two reaches, so no two reach each other;
* `hill_apart`: two bodies of a size `s` and a sun of radius `r` of one density, the Hill sphere
  `a · (m / 3M)^(1/3) = a · (s / r) / 3^(1/3)` of each, on a ring `a` out, are apart while
  `2 s < r`, at any ring: the stations are not one another's moons;
* `ring_year`, `ring_slower`: by Kepler's 3/2 (`lib/space/year.js`'s `yearAt`), the ring
  `HOME_OUT` wider takes `HOME_OUT ^ 3/2` as long a year, and the stations go round it slower;
* `lit_same`: the sun's light grown as `(R / 85) ^ 1.4` and falling off as `d ^ 1.4`
  (`scene.js`'s `sunLight`) is as bright at the ring wherever the ring is.
-/

open Real

namespace HomeRing

public section

/-- `ship.js`'s parked ship, a bay (`places/homeBays.js`) or any point within `reach + park` of
a station `R` out from the sun is no nearer the sun than `R − reach − park`. -/
theorem park_clear {X : Type*} [MetricSpace X] {sun st p : X} {R reach park : ℝ}
    (hst : dist sun st = R) (hp : dist st p ≤ reach + park) : R - reach - park ≤ dist sun p := by
  have := dist_triangle sun p st
  rw [dist_comm p st] at this
  linarith

/-- The rule the ring is set by: past the glow's fade, and so past the hot zone by
`(fade − edge) · r` more. -/
theorem ring_clear {X : Type*} [MetricSpace X] {sun st p : X}
    {r R reach park fade edge : ℝ} (hr : 0 < r) (hfe : edge < fade)
    (hst : dist sun st = R) (hp : dist st p ≤ reach + park) (h : fade * r + reach + park ≤ R) :
    fade * r ≤ dist sun p ∧ edge * r + (fade - edge) * r ≤ dist sun p ∧ edge * r < dist sun p := by
  have hd := park_clear hst hp
  refine ⟨by linarith, by linarith, ?_⟩
  have : edge * r < fade * r := mul_lt_mul_of_pos_right hfe hr
  linarith

/-- The numbers: the sun 110, the ring 2.6 of it, the corona fading from `0.55 · 4 = 2.2` of it,
the hot zone 1.3 of it, the biggest reach 36.96 (Home, 18.48 across, twice) and a park of 4. -/
theorem ring_numbers :
    (0.55 * 4 : ℝ) * 110 + 36.96 + 4 ≤ 2.6 * 110 ∧
      (1.3 : ℝ) * 110 + 100 < 2.6 * 110 - 36.96 - 4 := by
  constructor <;> norm_num

/-- The belt's inside, grown by `∛3` (`scale.js`'s `HOME_SPREAD`), `110 / 75` (`SUN_SCALE`) and
`39 / 28` (`HOME_OUT`, `286 / (140 · 110 / 75)`), is past the ring and a station's reach by a
reach again. -/
theorem belt_clear {c : ℝ} (hc : 0 ≤ c) (h3 : c ^ 3 = 3) :
    (2.6 : ℝ) * 110 + 2 * 36.96 < 130 * c * (110 / 75) * (39 / 28) := by
  have : (1.44 : ℝ) < c := by
    by_contra hlt
    have hle := not_lt.mp hlt
    have : c ^ 3 ≤ (1.44 : ℝ) ^ 3 := pow_le_pow_left₀ hc hle 3
    norm_num at this
    linarith
  nlinarith

/-- Six evenly round a ring `R` out: the chord between neighbours is `R`. -/
theorem chord_six (R : ℝ) : 2 * R * sin (π / 6) = R := by
  rw [sin_pi_div_six]
  ring

theorem spaced {R reach : ℝ} (h : 2 * reach < R) : 2 * reach < 2 * R * sin (π / 6) := by
  rw [chord_six]
  exact h

/-- A Hill sphere: `a · (m / 3M)^(1/3)`, with `m / M = (s / r)³` for bodies of one density. -/
noncomputable def hill (a s r : ℝ) : ℝ := a * (s / r) / (3 : ℝ) ^ (1 / 3 : ℝ)

theorem hill_apart {a s r : ℝ} (ha : 0 < a) (hs : 0 < s) (hr : 0 < r) (h : 2 * s < r) :
    2 * hill a s r < a := by
  unfold hill
  have h1 : (1 : ℝ) ≤ (3 : ℝ) ^ (1 / 3 : ℝ) := Real.one_le_rpow (by norm_num) (by norm_num)
  have hpos : (0 : ℝ) < (3 : ℝ) ^ (1 / 3 : ℝ) := by positivity
  have hsr : s / r < 1 / 2 := by rw [div_lt_iff₀ hr]; linarith
  have hq : 0 ≤ a * (s / r) := by positivity
  have hle : a * (s / r) / (3 : ℝ) ^ (1 / 3 : ℝ) ≤ a * (s / r) := div_le_self hq h1
  nlinarith

/-- The stations' year on the ring moved out by `k` (`HOME_OUT`), by Kepler's 3/2. -/
theorem ring_year {cycle K out k : ℝ} (hK : 0 < K) (hout : 0 < out) (hk : 0 < k) :
    Home.yearAt cycle K (k * out) = k ^ (3 / 2 : ℝ) * Home.yearAt cycle K out :=
  Home.year_scaled hK hout hk

theorem ring_slower {cycle K out : ℝ} (hc : 0 < cycle) (hK : 0 < K) (hout : 0 < out) :
    Home.speedAt cycle K ((39 / 28) * out) < Home.speedAt cycle K out :=
  Home.speed_slower hc hK hout (by norm_num)

/-- The sun's light at the ring: `I₀ · (R / d₀) ^ p` falling off as `R ^ p` is `I₀ / d₀ ^ p`,
whatever the ring. -/
theorem lit_same {I d R p : ℝ} (hd : 0 < d) (hR : 0 < R) :
    I * (R / d) ^ p / R ^ p = I / d ^ p := by
  rw [Real.div_rpow hR.le hd.le]
  have h1 : 0 < R ^ p := Real.rpow_pos_of_pos hR p
  have h2 : 0 < d ^ p := Real.rpow_pos_of_pos hd p
  field_simp

end

end HomeRing
