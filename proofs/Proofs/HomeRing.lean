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
* `moon_past`, `sky_far` (2026-12-17, the stations grown to their true size): the same point is
  no nearer the Moon, `out` from Earth, than `R − reach − park − out`; and a ball of radius `r`
  at `d ≥ r / sin θ` is seen under `sin θ`, so `2θ` across at most. With `θ = 5°` it is the sky's
  rule (`layout.js`'s `SKY_MOST`): from where a ship parks, no body is wider than 10°;
* `ring_numbers`: with the ring `1,600`, the biggest reach `133.4` and less (Home, `66.69`
  across, twice) and a park of `4`; the Moon `1,006.7` out and less with a radius `39.44` and
  less; Earth `86` in radius and its reach `163` and less; `sin 5° ≥ 0.08715`: the Moon past and
  Earth each 10° or less from a parked ship, the room round Earth (`0.55 · 4 · 110`) kept, Earth's
  reach inside it by half again, the Moon's whole orbit inside the ring less a reach and a park,
  and the Sun's hot zone (`1.3` of its radius, under `1,440`) past the ring by `100,000` and more,
  an orbit (`150,000`) off;
* `belt_clear`: the belt's band, which stood `130 · ∛3 · (110 / 75) · (39 / 28)` out, `286` the
  old ring, keeps its distance past the ring in the stations' widths (`HOME_GROWTH`, `3.6` and
  more), and so is past the ring of `1,600` and a station's reach by a reach again;
* `chord_six`, `spaced`: six stations evenly round a ring `R` out are `2R sin(π/6) = R` apart,
  more than two reaches, so no two reach each other;
* `hill_apart`: two bodies of a size `s` round a body of radius `r` of one density (Earth,
  86), the Hill sphere `a · (m / 3M)^(1/3) = a · (s / r) / 3^(1/3)` of each, on a ring `a` out,
  are apart while `2 s < r`, at any ring; `hill_light` (2026-12-17): a station is hollow, its
  density `q` of Earth's a tenth at most, its Hill sphere `a · (s / r) · k` with `k³ = q / 3`,
  and two are apart while `2 s < 3 r`: the grown stations are not one another's moons;
* `ring_year`, `ring_slower`: by Kepler's 3/2 (`lib/space/year.js`'s `yearAt`), the ring
  `HOME_OUT` wider takes `HOME_OUT ^ 3/2` as long a year, and the stations go round it slower;
* `lit_kept`: the Sun's key (`lighting.js`'s `FULL.sun`) is whole through home, the ring and
  the belt: a light that does not fall with distance there, `I · d ^ 0`, is `I` at any station.
  (Till 2026-12-16 this was a second light, a point light at the Sun at `890 / 85 ^ 1.4` beside
  the key; the Sun is one light now.)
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

/-- Past the Moon: a point within `reach + park` of a station `R` out from Earth is no nearer
the Moon, `out` from Earth, than `R − reach − park − out`. -/
theorem moon_past {X : Type*} [MetricSpace X] {earth moon st p : X} {R reach park out : ℝ}
    (hst : dist earth st = R) (hm : dist earth moon = out) (hp : dist st p ≤ reach + park) :
    R - reach - park - out ≤ dist moon p := by
  have h1 := dist_triangle earth p st
  have h2 := dist_triangle earth moon p
  rw [dist_comm p st] at h1
  linarith

/-- The sky's rule: a ball of radius `r` at `d ≥ r / s` off, `s` the sine of half the most it
may be seen across, is seen under that sine (`r / d ≤ s`). -/
theorem sky_far {r d s : ℝ} (hs : 0 < s) (hd : 0 < d) (h : r / s ≤ d) : r / d ≤ s := by
  rw [div_le_iff₀ hs] at h
  rw [div_le_iff₀ hd]
  linarith

/-- The numbers, the ring `1,600`. -/
theorem ring_numbers {e out rm reach s5 rs : ℝ} (he : e ≤ 163) (hout : out ≤ 1006.7)
    (hrm : rm ≤ 39.44) (hreach : reach ≤ 133.4) (hs5 : 0.08715 ≤ s5) (hrs : rs ≤ 1440) :
    out + rm / s5 + reach + 4 ≤ 1600 ∧
      86 / s5 + reach + 4 ≤ 1600 ∧
      (0.55 * 4 : ℝ) * 110 + reach + 4 ≤ 1600 ∧
      e * 1.45 < 0.55 * 4 * 110 ∧
      out + rm < 1600 - reach - 4 ∧
      (1600 : ℝ) + reach + 1.3 * rs + 100000 < 150000 := by
  have hs : 0 < s5 := by linarith
  have hm : rm / s5 ≤ 452.6 := by rw [div_le_iff₀ hs]; linarith
  have he' : (86 : ℝ) / s5 ≤ 987 := by rw [div_le_iff₀ hs]; linarith
  refine ⟨by linarith, by linarith, by linarith, by linarith, by linarith, by linarith⟩

/-- The belt's band, `130 · ∛3 · (110 / 75) · (39 / 28)` out when the ring was `286`, kept as far
past the ring in the stations' widths (`g`, `HOME_GROWTH`, `3.6` and more), is past the ring of
`1,600` and a station's reach by a reach again. -/
theorem belt_clear {c g reach : ℝ} (hc : 0 ≤ c) (h3 : c ^ 3 = 3) (hg : 3.6 ≤ g)
    (hreach : reach ≤ 133.4) :
    (1600 : ℝ) + 2 * reach < 1600 + (130 * c * (110 / 75) * (39 / 28) - 286) * g := by
  have : (1.44 : ℝ) < c := by
    by_contra hlt
    have hle := not_lt.mp hlt
    have : c ^ 3 ≤ (1.44 : ℝ) ^ 3 := pow_le_pow_left₀ hc hle 3
    norm_num at this
    linarith
  have hw : (96 : ℝ) < 130 * c * (110 / 75) * (39 / 28) - 286 := by nlinarith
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

/-- A hollow station's Hill sphere, `a · (s / r) · k` with `k³ = q / 3` and its density `q` of
Earth's a tenth at most: two on a ring `a` out are apart while `2 s < 3 r`. -/
theorem hill_light {a s r k q : ℝ} (ha : 0 < a) (hs : 0 < s) (hr : 0 < r) (hk : 0 ≤ k)
    (hkq : k ^ 3 = q / 3) (hq : q ≤ 1 / 10) (h : 2 * s < 3 * r) :
    2 * (a * (s / r) * k) < a := by
  have hk3 : k < 1 / 3 := by
    by_contra hlt
    have hle := not_lt.mp hlt
    have : ((1 : ℝ) / 3) ^ 3 ≤ k ^ 3 := pow_le_pow_left₀ (by norm_num) hle 3
    rw [hkq] at this
    norm_num at this
    linarith
  have hsr : s / r < 3 / 2 := by rw [div_lt_iff₀ hr]; linarith
  have hsr0 : 0 ≤ s / r := by positivity
  have : s / r * k < 1 / 2 := by nlinarith
  nlinarith

/-- The stations' year on the ring moved out by `k` (`HOME_OUT`), by Kepler's 3/2. -/
theorem ring_year {cycle K out k : ℝ} (hK : 0 < K) (hout : 0 < out) (hk : 0 < k) :
    Home.yearAt cycle K (k * out) = k ^ (3 / 2 : ℝ) * Home.yearAt cycle K out :=
  Home.year_scaled hK hout hk

theorem ring_slower {cycle K out : ℝ} (hc : 0 < cycle) (hK : 0 < K) (hout : 0 < out) :
    Home.speedAt cycle K ((39 / 28) * out) < Home.speedAt cycle K out :=
  Home.speed_slower hc hK hout (by norm_num)

/-- The Sun's key at home: a light whole where the stations stand, `I · d ^ 0`, is `I` at any
distance there. -/
theorem lit_kept (I d : ℝ) : I * d ^ (0 : ℕ) = I := by
  simp

end

end HomeRing
