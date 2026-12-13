module

public import Mathlib

/-!
# The planet flight's meter and its sky, proved

`src/components/expanse/flight/lightRules.js`'s `exposureFor` holds bright ground at the tone map's
straight part: `meter b a l k = min b (k / (a * l))`, the exposure `b` it had, or less where the
ground's albedo `a` under the light `l` would carry it past the key `k`.
`src/components/expanse/flight/horizon.js`'s `skyOpen` is the sky a point sees from its horizon
all round, one less the mean of each direction's sine (`openOf`, over the directions' sines `s`,
each in `[0, 1]`). Stated over the reals and proved:

* `meter_le`: the exposure is never raised;
* `meter_key`: lit by it, the ground is at or under the key;
* `meter_keeps`: ground that was at or under the key keeps the exposure it had (a dark world stays
  as it was);
* `meter_anti`: brighter ground is never given a brighter exposure;
* `open_bounds`: the sky seen lies in `[0, 1]`, all of it when no direction rises.
-/

namespace FlightLight

public section

/-- `lightRules.js`'s `exposureFor({ base: b, albedo: a, light: l, key: k })`, for lit ground. -/
noncomputable def meter (b a l k : ℝ) : ℝ := min b (k / (a * l))

theorem meter_le (b a l k : ℝ) : meter b a l k ≤ b := min_le_left _ _

theorem meter_key {b a l k : ℝ} (hal : 0 < a * l) : meter b a l k * (a * l) ≤ k := by
  unfold meter
  calc min b (k / (a * l)) * (a * l) ≤ k / (a * l) * (a * l) :=
        mul_le_mul_of_nonneg_right (min_le_right _ _) hal.le
    _ = k := div_mul_cancel₀ k hal.ne'

theorem meter_keeps {b a l k : ℝ} (hal : 0 < a * l) (h : b * (a * l) ≤ k) : meter b a l k = b := by
  unfold meter
  exact min_eq_left ((le_div_iff₀ hal).mpr h)

theorem meter_anti {b a₁ a₂ l k : ℝ} (hk : 0 ≤ k) (hl : 0 < l) (ha : 0 < a₁) (h : a₁ ≤ a₂) :
    meter b a₂ l k ≤ meter b a₁ l k := by
  unfold meter
  apply min_le_min (le_refl b)
  apply div_le_div_of_nonneg_left hk (mul_pos ha hl)
  exact mul_le_mul_of_nonneg_right h hl.le

/-- `horizon.js`'s `skyOpen`, over the directions' sines (each `max 0 (t / √(1 + t²))`). -/
noncomputable def openOf {n : ℕ} (s : Fin (n + 1) → ℝ) : ℝ := 1 - (∑ i, s i) / (n + 1)

theorem open_bounds {n : ℕ} (s : Fin (n + 1) → ℝ) (h0 : ∀ i, 0 ≤ s i) (h1 : ∀ i, s i ≤ 1) :
    0 ≤ openOf s ∧ openOf s ≤ 1 := by
  unfold openOf
  have hn : (0 : ℝ) < n + 1 := by positivity
  have hsum0 : 0 ≤ ∑ i, s i := Finset.sum_nonneg (fun i _ => h0 i)
  have hsum1 : ∑ i, s i ≤ n + 1 := by
    calc ∑ i, s i ≤ ∑ _i : Fin (n + 1), (1 : ℝ) := Finset.sum_le_sum (fun i _ => h1 i)
      _ = n + 1 := by simp
  constructor
  · have : (∑ i, s i) / (n + 1) ≤ 1 := (div_le_one hn).mpr hsum1
    linarith
  · have : 0 ≤ (∑ i, s i) / (n + 1) := div_nonneg hsum0 hn.le
    linarith

theorem open_all {n : ℕ} : openOf (fun _ : Fin (n + 1) => (0 : ℝ)) = 1 := by
  simp [openOf]

end

end FlightLight
