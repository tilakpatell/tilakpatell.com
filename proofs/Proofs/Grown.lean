module

public import Mathlib

/-!
# Rocks grown against the ship, proved

The rocks the ship flies among are grown against it by one factor, `k`
(`src/components/universe/scale.js`'s `ROCK_SCALE`): the home belt's (`belt.js`'s `beltRocks`),
the two deep-space debris streams' (`deepspace.js`'s `debrisRocks`) and a meteor storm's
(`meteors.js`'s `METEOR`). What the growth keeps, stated over the reals and proved:

* `field_cover`: a field of rocks each `k` times as wide covers `k²` times the sky (a rock's cover
  its radius squared, as `belt.test.js` sums it);
* `cover_kept`: so `n / k²` rocks drawn from a law `k` times as wide cover as much of it as `n`
  drawn from the law did: the belt and the streams sown the square of `k` fewer, and a way
  through either meets a rock as often;
* `storm_kept`: a storm's `n` rocks, each `k` times as wide, scattered `k` times as far across
  its lane and as far up, cover as much of the stream's breadth as they did;
* `edge_scaled`: the furthest a storm's rock's edge goes from its lane, `√(a² + u²) + m` for a
  scatter `a` across and `u` up and a rock up to `m` wide, goes `k` times as far;
* `storm_clear`: so with the scatter 4 across and 3 up and rocks up to 0.7 wide, each grown by
  `k`, a lane held `6 k` clear (`lanes.js`'s `STORM_CLEAR`: a meteor stream's, a comet's shower's
  and a tide's debris's, `events/sweeps.js`) is clear past every rock's edge.
-/

open Real

namespace Grown

public section

theorem field_cover {ι : Type*} (s : Finset ι) (r : ι → ℝ) (k : ℝ) :
    ∑ i ∈ s, (k * r i) ^ 2 = k ^ 2 * ∑ i ∈ s, r i ^ 2 := by
  rw [Finset.mul_sum]
  exact Finset.sum_congr rfl fun i _ => by ring

/-- `n` rocks whose radii's squares come to `e` a rock: grown `k` times and sown `n / k²`. -/
theorem cover_kept {k n e : ℝ} (hk : k ≠ 0) : n / k ^ 2 * (k ^ 2 * e) = n * e := by
  field_simp

theorem storm_kept {k n s a u : ℝ} (hk : k ≠ 0) :
    n * (k * s) ^ 2 / ((k * a) * (k * u)) = n * s ^ 2 / (a * u) := by
  have e₁ : n * (k * s) ^ 2 = k ^ 2 * (n * s ^ 2) := by ring
  have e₂ : (k * a) * (k * u) = k ^ 2 * (a * u) := by ring
  rw [e₁, e₂, mul_div_mul_left _ _ (pow_ne_zero 2 hk)]

theorem edge_scaled {k a u m : ℝ} (hk : 0 ≤ k) :
    √((k * a) ^ 2 + (k * u) ^ 2) + k * m = k * (√(a ^ 2 + u ^ 2) + m) := by
  have e : (k * a) ^ 2 + (k * u) ^ 2 = k ^ 2 * (a ^ 2 + u ^ 2) := by ring
  rw [e, Real.sqrt_mul (sq_nonneg k), Real.sqrt_sq hk]
  ring

/-- At `k` 3, the furthest edge is 17.1 from the lane and the lane is held 18 clear. -/
theorem storm_clear {k : ℝ} (hk : 0 < k) :
    √((4 * k) ^ 2 + (3 * k) ^ 2) + 0.7 * k < 6 * k := by
  have e : (4 * k) ^ 2 + (3 * k) ^ 2 = (5 * k) ^ 2 := by ring
  rw [e, Real.sqrt_sq (by linarith)]
  linarith

end

end Grown
