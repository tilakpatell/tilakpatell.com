module

public import Mathlib

/-!
# The planets' odd jobs' pay, proved

What an odd job on a Rick and Morty planet pays (`src/components/rickmorty/useRmEarn.js`'s
`earnInto`, `planets/rows.js`'s `payOf`): `units` of the wallet's job pay, where the units said
are taken as they are only when they are a whole number over one, else one. What it keeps:

* `units_ge_one`: a job always pays at least one unit, whatever it is told;
* `units_le`: and never more than it is told, when told at least one;
* `pay_mono`: more units never pay less, at a pay and a rate of nought or more.
-/

namespace Jobs

public section

/-- `earnInto`'s units: `u` when it is over one, else one. -/
def units (u : ℕ) : ℕ := if 1 < u then u else 1

/-- `payOf`: the units of `each`, at `rate`. -/
noncomputable def pay (u : ℕ) (each rate : ℝ) : ℝ := (units u : ℝ) * each * rate

theorem units_ge_one (u : ℕ) : 1 ≤ units u := by
  unfold units
  split_ifs with h
  · exact h.le
  · exact le_refl 1

theorem units_le {u : ℕ} (h : 1 ≤ u) : units u ≤ u := by
  unfold units
  split_ifs
  · exact le_refl u
  · exact h

theorem units_mono {u v : ℕ} (h : u ≤ v) : units u ≤ units v := by
  unfold units
  split_ifs with hu hv hv <;> omega

theorem pay_mono {u v : ℕ} {each rate : ℝ} (h : u ≤ v) (he : 0 ≤ each) (hr : 0 ≤ rate) :
    pay u each rate ≤ pay v each rate := by
  unfold pay
  have hc : (units u : ℝ) ≤ units v := by exact_mod_cast units_mono h
  have hk : 0 ≤ each * rate := mul_nonneg he hr
  calc (units u : ℝ) * each * rate = (units u : ℝ) * (each * rate) := by ring
    _ ≤ (units v : ℝ) * (each * rate) := mul_le_mul_of_nonneg_right hc hk
    _ = (units v : ℝ) * each * rate := by ring

end

end Jobs
