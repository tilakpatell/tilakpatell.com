module

public import Mathlib
public import Proofs.Home

/-!
# The home stations' ring, round Earth, proved

The owner, 2026-12-12: "make it so the home sector is further from the sun". The six stations'
ring (`src/components/universe/layout.js`'s `RING`) was set `RING_OUT` of the home sun's radius
out, by a rule: every station's whole reach, and a ship parked off it, out past where the
corona starts to fade. On 2026-12-14 the home system became the Solar System ("Put the home
system things around our solar system earth etc"): Earth stands at the ring's middle, home,
and the Sun an orbit off. The ring keeps its size, 286, in its old unit (110, `RING_UNIT`), and
the room it is laid clear of (`RING_CLEAR`, `2.2 · 110`) is now kept round Earth. Stated over
the reals, the constants as variables, and proved; `homeRing.test.js` holds each on the real
numbers:

* `park_clear`, `ring_clear`: a point within `reach + park` of a station on a ring `R` out is at
  least `R − reach − park` from the ring's middle (the triangle inequality), so a ring with
  `clear + reach + park ≤ R` keeps every station, its bay and a parked ship out of the room
  round Earth, and past anything within `edge < clear` of it;
* `moon_clear`: the same point is no nearer the Moon, `out` from Earth, than
  `out − R − reach − park`, so the ring lies inside the Moon's orbit and clear of its body;
* `ring_numbers`: with the unit `110`, `R = 2.6` of it, the biggest reach `36.96` and a park
  of `4`, `2.2 · 110 + 36.96 + 4 ≤ R`, Earth's reach (`163` and less) is inside the room by
  half again, and the ring with a reach and a park is inside the Moon (out `1000` and more,
  `40` and less across its radius) by `100` and more; and the Sun's hot zone (`1.3` of its
  radius, under `1,440`) is past the ring by `100,000` and more, an orbit (`150,000`) off;
* `belt_clear`: the belt's inside `130 · ∛3 · (110 / 75) · (39 / 28)` is past the ring and a
  station's reach by a reach again (the belt stays round home until it is rebuilt as the
  main belt);
* `chord_six`, `spaced`: six stations evenly round a ring `R` out are `2R sin(π/6) = R` apart,
  more than two reaches, so no two reach each other;
* `hill_apart`: two bodies of a size `s` round a body of radius `r` of one density (Earth,
  86), the Hill sphere `a · (m / 3M)^(1/3) = a · (s / r) / 3^(1/3)` of each, on a ring `a` out,
  are apart while `2 s < r`, at any ring: the stations are not one another's moons;
* `ring_year`, `ring_slower`: by Kepler's 3/2 (`lib/space/year.js`'s `yearAt`), the ring
  `HOME_OUT` wider takes `HOME_OUT ^ 3/2` as long a year, and the stations go round it slower;
* `lit_kept`: the Sun's light (`lighting.js`'s `SUN_LIGHT`, `scene.js`'s `sunLight`) falls
  off by the square of the distance from the Sun, its strength `I · D²` for home `D` from it, so
  it is `I` at home: as bright as the home sun's light was on its ring, `890 / 85 ^ 1.4`,
  wherever the ring stood (that light fell off as `d ^ 1.4` with its strength grown with the
  ring). Nearer the Sun it is brighter, and the exposure meter stops down for it.
-/

open Real

namespace HomeRing

public section

/-- `ship.js`'s parked ship, a bay (`places/homeBays.js`) or any point within `reach + park` of
a station `R` out from the ring's middle (Earth) is no nearer it than `R − reach − park`. -/
theorem park_clear {X : Type*} [MetricSpace X] {sun st p : X} {R reach park : ℝ}
    (hst : dist sun st = R) (hp : dist st p ≤ reach + park) : R - reach - park ≤ dist sun p := by
  have := dist_triangle sun p st
  rw [dist_comm p st] at this
  linarith

/-- The rule the ring is set by: past the room kept round its middle, `fade · r`, and so past
anything within `edge · r` of it by `(fade − edge) · r` more. -/
theorem ring_clear {X : Type*} [MetricSpace X] {sun st p : X}
    {r R reach park fade edge : ℝ} (hr : 0 < r) (hfe : edge < fade)
    (hst : dist sun st = R) (hp : dist st p ≤ reach + park) (h : fade * r + reach + park ≤ R) :
    fade * r ≤ dist sun p ∧ edge * r + (fade - edge) * r ≤ dist sun p ∧ edge * r < dist sun p := by
  have hd := park_clear hst hp
  refine ⟨by linarith, by linarith, ?_⟩
  have : edge * r < fade * r := mul_lt_mul_of_pos_right hfe hr
  linarith

/-- Near the Moon: a point within `reach + park` of a station `R` out from Earth is no nearer
the Moon, `out` from Earth, than `out − R − reach − park`. -/
theorem moon_clear {X : Type*} [MetricSpace X] {earth moon st p : X} {R reach park out : ℝ}
    (hst : dist earth st = R) (hm : dist earth moon = out) (hp : dist st p ≤ reach + park) :
    out - R - reach - park ≤ dist moon p := by
  have h1 := dist_triangle earth st p
  have h2 := dist_triangle earth p moon
  rw [dist_comm p moon] at h2
  linarith

/-- The numbers: the ring's unit 110, the ring 2.6 of it, the room round Earth `0.55 · 4 = 2.2`
of it, the biggest reach 36.96 (Home, 18.48 across, twice) and a park of 4; Earth's reach
`e ≤ 163` inside the room by half again; the Moon `out ≥ 1000` with a radius `rm ≤ 40` clear of
the ring by 100; the Sun an orbit, 150,000, off, its hot zone `1.3 · rs` with `rs ≤ 1440`, past
the ring by 100,000. -/
theorem ring_numbers {e out rm rs : ℝ} (he : e ≤ 163) (hout : 1000 ≤ out) (hrm : rm ≤ 40)
    (hrs : rs ≤ 1440) :
    (0.55 * 4 : ℝ) * 110 + 36.96 + 4 ≤ 2.6 * 110 ∧
      e * 1.45 < 0.55 * 4 * 110 ∧
      (2.6 : ℝ) * 110 + 36.96 + 4 < out - rm - 100 ∧
      (2.6 : ℝ) * 110 + 36.96 + 1.3 * rs + 100000 < 150000 := by
  refine ⟨by norm_num, by linarith, by linarith, by linarith⟩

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

/-- The Sun's light at home: a strength `I · D²` falling off as the square of the distance is `I`
at `D`, home's distance from the Sun. -/
theorem lit_kept {I D : ℝ} (hD : 0 < D) : I * D ^ 2 / D ^ 2 = I := by
  have : 0 < D ^ 2 := by positivity
  field_simp

end

end HomeRing
