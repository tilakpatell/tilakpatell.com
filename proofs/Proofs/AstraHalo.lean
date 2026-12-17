module

public import Mathlib

/-!
# Astra's ice halos: the ring is red inside, proved

The halos of Astra's `clouds` switch (`src/astra/halo.js`'s `haloAngle` and its twin `airHalo`),
stated over the reals and proved, the prism's angle and the indices as variables:

* `deviation_lt`: through faces meeting at `A` (`0 < A < π`), light leaves turned by at least
  `D(n) = 2 asin(n sin(A / 2)) − A`; a larger index turns it further, so where ice bends blue more
  than red (Warren's table) the blue ring stands outside the red one: the halo is red inside;
* `deviation_pos`: for any index over 1 the light is turned at all, so the ring stands off the sun.

Diamond dust's sundogs (`halo.js`'s `bravais` and `parhelion`, and `airPlates`): a ray inclined at
`e` to a level plate's faces crosses its 60° prism as a level ray would through Bravais's index
`n'² = (n² − sin² e) / (1 − sin² e)`, written here in `x = sin² e`:

* `bravais_ge`: for an index of at least 1 it is never less than the index, so the sundogs stand
  at the 22° ring or outside it;
* `bravais_lt`: for an index over 1 it grows with the sun, so the sundogs move out as it climbs
  (`parhelion_lt`, through `deviation_lt`);
* `bravais_lt_four`: a ray leaves the prism (`n' sin 30° < 1`) exactly while `x < (4 − n²) / 3`:
  for ice, a sun under 60.75°.
-/

open Real

namespace AstraHalo

public section

/-- The minimum deviation through faces meeting at `A`, for index `n`. -/
noncomputable def deviation (n A : ℝ) : ℝ := 2 * arcsin (n * sin (A / 2)) - A

theorem deviation_lt {n₁ n₂ A : ℝ} (hA : 0 < A) (hAπ : A < π) (h12 : n₁ < n₂)
    (h1 : -1 ≤ n₁ * sin (A / 2)) (h2 : n₂ * sin (A / 2) ≤ 1) :
    deviation n₁ A < deviation n₂ A := by
  unfold deviation
  have hs : 0 < sin (A / 2) := sin_pos_of_pos_of_lt_pi (by linarith) (by linarith)
  have hlt : n₁ * sin (A / 2) < n₂ * sin (A / 2) := mul_lt_mul_of_pos_right h12 hs
  have := arcsin_lt_arcsin h1 hlt h2
  linarith

theorem deviation_pos {n A : ℝ} (hA : 0 < A) (hAπ : A < π) (hn : 1 < n)
    (h2 : n * sin (A / 2) ≤ 1) : 0 < deviation n A := by
  unfold deviation
  have hs : 0 < sin (A / 2) := sin_pos_of_pos_of_lt_pi (by linarith) (by linarith)
  have hlt : sin (A / 2) < n * sin (A / 2) := by nlinarith
  have h1 : -1 ≤ sin (A / 2) := neg_one_le_sin _
  have hmono := arcsin_lt_arcsin h1 hlt h2
  have hhalf : arcsin (sin (A / 2)) = A / 2 :=
    arcsin_sin (by linarith [pi_pos]) (by linarith)
  rw [hhalf] at hmono
  linarith

/-- Bravais's index, squared, for a ray at `x = sin² e` to the prism's base. -/
noncomputable def bravais2 (n x : ℝ) : ℝ := (n ^ 2 - x) / (1 - x)

theorem bravais_ge {n x : ℝ} (hn : 1 ≤ n) (hx0 : 0 ≤ x) (hx1 : x < 1) :
    n ^ 2 ≤ bravais2 n x := by
  unfold bravais2
  rw [le_div_iff₀ (by linarith)]
  have hn2 : 1 ≤ n ^ 2 := by nlinarith
  nlinarith [mul_nonneg hx0 (sub_nonneg.2 hn2)]

theorem bravais_lt {n x y : ℝ} (hn : 1 < n) (hxy : x < y) (hy : y < 1) :
    bravais2 n x < bravais2 n y := by
  unfold bravais2
  rw [div_lt_div_iff₀ (by linarith) (by linarith)]
  have hn2 : 1 < n ^ 2 := by nlinarith
  nlinarith [mul_pos (sub_pos.2 hn2) (sub_pos.2 hxy)]

theorem bravais_lt_four {n x : ℝ} (hx1 : x < 1) :
    bravais2 n x < 4 ↔ x < (4 - n ^ 2) / 3 := by
  unfold bravais2
  rw [div_lt_iff₀ (by linarith)]
  constructor <;> intro h <;> linarith

/-- The sundog's place: the minimum deviation through the 60° prism at Bravais's index. -/
theorem parhelion_lt {n x y : ℝ} (hn : 1 < n) (hx0 : 0 ≤ x) (hxy : x < y) (hy : y < 1)
    (h2 : √(bravais2 n y) * sin (π / 3 / 2) ≤ 1) :
    deviation √(bravais2 n x) (π / 3) < deviation √(bravais2 n y) (π / 3) := by
  have hb0 : 0 ≤ bravais2 n x :=
    le_trans (by positivity) (bravais_ge hn.le hx0 (by linarith))
  have hlt : √(bravais2 n x) < √(bravais2 n y) :=
    Real.sqrt_lt_sqrt hb0 (bravais_lt hn hxy hy)
  have hs : 0 ≤ sin (π / 3 / 2) :=
    sin_nonneg_of_nonneg_of_le_pi (by positivity) (by linarith [pi_pos])
  exact deviation_lt (by positivity) (by linarith [pi_pos]) hlt
    (by nlinarith [Real.sqrt_nonneg (bravais2 n x)]) h2

end

end AstraHalo
