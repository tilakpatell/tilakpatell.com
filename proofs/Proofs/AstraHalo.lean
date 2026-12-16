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

end

end AstraHalo
