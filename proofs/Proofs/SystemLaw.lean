module

public import Mathlib

/-!
# The law a system is drawn on, and the jump between stars, proved

The universe map is the real Milky Way (`src/lib/space/milkyway.js`). Outside a system a place is
its parsecs times one number. Inside one, a system cannot be flown at its true proportions, so
every length, a body's radius or an orbit, is drawn as `c · x ^ p`: `bodyRadius` with `c` Earth's
drawn radius and `x` the body's radius in Earth's, `orbitOf` with `c` Earth's drawn orbit and `x`
the orbit in astronomical units. Stated over the reals with `c` and `p` as variables
(`milkyway.test.js` holds each on the real numbers):

* `law_pos`, `law_anchor`: a length is drawn longer than nothing, and the anchor (Earth, `x = 1`)
  is drawn at `c`;
* `law_strictMono`: a bigger body is drawn bigger and a further orbit further, with no ties;
* `law_inverse`, `inverse_law`: `earthRadiiOf` and `auOf` undo the law, and the law undoes them, so
  the nav map can label a drawn orbit in real astronomical units;
* `orbit_outside_star`: with bodies anchored at `e` and orbits at `d`, and `k` Earth radii to the
  astronomical unit, any orbit past its star's surface in truth (`r < a · k`) is past it as drawn,
  whenever `e · k ^ p ≤ d`: a planet is never drawn inside its sun;
* `ratio_kept`: the drawn ratio of two lengths of a kind is their true ratio to the `p`, whatever
  the anchor: nothing is sized by hand.

And the jump between stars (`jumpSeconds`): `least + per · log₁₀(1 + ly)`, held between `least`
and `most`:

* `jump_bounds`: never shorter than `least` nor longer than `most`;
* `jump_mono`: a longer way is never a shorter jump;
* `jump_zero`: no way at all is the least.
-/

open Real

namespace SystemLaw

public section

/-- `milkyway.js`'s `bodyRadius` and `orbitOf`: `c · x ^ p`. -/
noncomputable def law (c p x : ℝ) : ℝ := c * x ^ p

/-- `earthRadiiOf` and `auOf`: `(u / c) ^ (1 / p)`. -/
noncomputable def inverse (c p u : ℝ) : ℝ := (u / c) ^ (1 / p)

theorem law_pos {c p x : ℝ} (hc : 0 < c) (hx : 0 < x) : 0 < law c p x :=
  mul_pos hc (rpow_pos_of_pos hx p)

theorem law_anchor (c p : ℝ) : law c p 1 = c := by
  unfold law
  rw [one_rpow, mul_one]

theorem law_strictMono {c p x y : ℝ} (hc : 0 < c) (hp : 0 < p) (hx : 0 ≤ x) (hxy : x < y) :
    law c p x < law c p y :=
  mul_lt_mul_of_pos_left (rpow_lt_rpow hx hxy hp) hc

theorem law_inverse {c p x : ℝ} (hc : 0 < c) (hp : 0 < p) (hx : 0 ≤ x) :
    inverse c p (law c p x) = x := by
  unfold inverse law
  rw [mul_div_cancel_left₀ _ hc.ne', ← rpow_mul hx, mul_one_div_cancel hp.ne', rpow_one]

theorem inverse_law {c p u : ℝ} (hc : 0 < c) (hp : 0 < p) (hu : 0 ≤ u) :
    law c p (inverse c p u) = u := by
  unfold inverse law
  rw [← rpow_mul (div_nonneg hu hc.le), one_div_mul_cancel hp.ne', rpow_one,
    mul_div_cancel₀ _ hc.ne']

theorem orbit_outside_star {e d k p r a : ℝ} (he : 0 < e) (hk : 0 ≤ k) (hp : 0 < p)
    (hr : 0 ≤ r) (ha : 0 ≤ a) (hd : e * k ^ p ≤ d) (h : r < a * k) :
    law e p r < law d p a := by
  unfold law
  have h1 : e * r ^ p < e * (a * k) ^ p :=
    mul_lt_mul_of_pos_left (rpow_lt_rpow hr h hp) he
  have h2 : e * (a * k) ^ p = e * k ^ p * a ^ p := by
    rw [mul_rpow ha hk]
    ring
  have h3 : e * k ^ p * a ^ p ≤ d * a ^ p :=
    mul_le_mul_of_nonneg_right hd (rpow_nonneg ha p)
  linarith

theorem ratio_kept {c p x y : ℝ} (hc : 0 < c) (hx : 0 ≤ x) (hy : 0 < y) :
    law c p x / law c p y = (x / y) ^ p := by
  unfold law
  rw [div_rpow hx hy.le, mul_div_mul_left _ _ hc.ne']

/-- `milkyway.js`'s `jumpSeconds`. -/
noncomputable def jump (least most per ly : ℝ) : ℝ :=
  min most (max least (least + per * Real.logb 10 (1 + max 0 ly)))

theorem jump_bounds {least most per : ℝ} (ly : ℝ) (h : least ≤ most) :
    least ≤ jump least most per ly ∧ jump least most per ly ≤ most := by
  unfold jump
  exact ⟨le_min h (le_max_left _ _), min_le_left _ _⟩

theorem jump_mono {least most per x y : ℝ} (hper : 0 ≤ per) (hxy : x ≤ y) :
    jump least most per x ≤ jump least most per y := by
  unfold jump
  have hm : max 0 x ≤ max 0 y := max_le_max le_rfl hxy
  have h1 : (0 : ℝ) < 1 + max 0 x := by
    have := le_max_left (0 : ℝ) x
    linarith
  have hl : Real.logb 10 (1 + max 0 x) ≤ Real.logb 10 (1 + max 0 y) :=
    Real.logb_le_logb_of_le (by norm_num) h1 (by linarith)
  have hs : least + per * Real.logb 10 (1 + max 0 x)
      ≤ least + per * Real.logb 10 (1 + max 0 y) := by
    have := mul_le_mul_of_nonneg_left hl hper
    linarith
  exact min_le_min le_rfl (max_le_max le_rfl hs)

theorem jump_zero {least most per : ℝ} (h : least ≤ most) : jump least most per 0 = least := by
  unfold jump
  simp [h]

end

end SystemLaw
