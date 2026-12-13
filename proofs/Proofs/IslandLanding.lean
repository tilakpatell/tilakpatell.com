module

public import Mathlib

/-!
# Dot Matrix's landing on the island, proved

The island's own maths over the shared landing (`src/lib/landing.js`, which plans it): the
wreck the hero is kept out of, and the camera standing back on a tall screen. Over the reals,
the constants as variables:

* `keepOne` is `src/components/dotmatrix/landing.js`'s `keepOut` for one circle: the hero
  `(dx, dz)` from its middle, `R` its radius and his together, `eps` the least way from the
  middle it will scale from (`1e-6`). `keep_clear`: wherever he stood, he ends at least `R`
  from the middle. `keep_on_edge`: one inside it is put on its edge, along the line from its
  middle through him (`keep_along`), or `R` east of the middle if he stood on it
  (`keep_from_middle`). `keep_still`: one outside it already is left where he is.
* `tall` is `src/components/dotmatrix/arrival.js`'s share the camera stands back by on a
  screen of aspect `a` under 1, `(1 − a)·c·smooth01((t − start) / glide)`: `start` the glide
  round onto the hero, `c` the orbit's `0.65`. `tall_before`: nothing before the glide, so
  the landing's own camera. `tall_bounds`, `tall_mono`: it only grows, and never past the
  orbit's. `tall_after`, `ends_on_orbit`: once the glide is over it is the orbit's own
  (`scene.js`'s `far`, `dist·(1 + (1 − a)·c)`), so the walk's first frame is the landing's
  last.

`arrival.js`'s `smooth01` is `Math.min(1, Math.max(0, k))` then its cubic: this file's own
`clamp01` and `ease`, as `Arrive.lean`'s are.
-/

namespace IslandLanding

public section

/-! ## The wreck kept out of (`keepOut`) -/

/-- `keepOut` for one circle: the hero `(dx, dz)` from its middle, at `d = √(dx² + dz²)`; outside
`R` where he is, past `eps` scaled out to `R`, else `R` east. -/
noncomputable def keepOne (eps R dx dz : ℝ) : ℝ × ℝ :=
  if R ≤ Real.sqrt (dx ^ 2 + dz ^ 2) then (dx, dz)
  else if eps < Real.sqrt (dx ^ 2 + dz ^ 2) then
    (dx * (R / Real.sqrt (dx ^ 2 + dz ^ 2)), dz * (R / Real.sqrt (dx ^ 2 + dz ^ 2)))
  else (R, 0)

/-- How far a point is from the middle. -/
noncomputable def away (p : ℝ × ℝ) : ℝ := Real.sqrt (p.1 ^ 2 + p.2 ^ 2)

theorem scaled_away {R dx dz : ℝ} (hR : 0 ≤ R) (hd : 0 < Real.sqrt (dx ^ 2 + dz ^ 2)) :
    away (dx * (R / Real.sqrt (dx ^ 2 + dz ^ 2)), dz * (R / Real.sqrt (dx ^ 2 + dz ^ 2))) = R := by
  unfold away
  have hd2 : Real.sqrt (dx ^ 2 + dz ^ 2) ^ 2 = dx ^ 2 + dz ^ 2 := Real.sq_sqrt (by positivity)
  generalize Real.sqrt (dx ^ 2 + dz ^ 2) = d at hd hd2 ⊢
  have e : (dx * (R / d)) ^ 2 + (dz * (R / d)) ^ 2 = R ^ 2 := by
    have f : (dx * (R / d)) ^ 2 + (dz * (R / d)) ^ 2 = R ^ 2 * ((dx ^ 2 + dz ^ 2) / d ^ 2) := by
      ring
    rw [f, ← hd2, div_self (pow_ne_zero 2 hd.ne'), mul_one]
  simp only
  rw [e, Real.sqrt_sq hR]

theorem keep_still {eps R dx dz : ℝ} (h : R ≤ Real.sqrt (dx ^ 2 + dz ^ 2)) :
    keepOne eps R dx dz = (dx, dz) := by
  unfold keepOne
  rw [ite_eq_left h]

theorem keep_on_edge {eps R dx dz : ℝ} (heps : 0 ≤ eps) (hR : 0 ≤ R)
    (hin : Real.sqrt (dx ^ 2 + dz ^ 2) < R) : away (keepOne eps R dx dz) = R := by
  unfold keepOne
  rw [ite_eq_right (not_le.mpr hin)]
  by_cases hd : eps < Real.sqrt (dx ^ 2 + dz ^ 2)
  · rw [ite_eq_left hd]
    exact scaled_away hR (lt_of_le_of_lt heps hd)
  · rw [ite_eq_right hd]
    unfold away
    simp only
    rw [zero_pow two_ne_zero, add_zero, Real.sqrt_sq hR]

theorem keep_from_middle {eps R : ℝ} (heps : 0 ≤ eps) (hR : 0 < R) :
    keepOne eps R 0 0 = (R, 0) := by
  unfold keepOne
  have h0 : Real.sqrt ((0 : ℝ) ^ 2 + 0 ^ 2) = 0 := by simp
  rw [h0, ite_eq_right (not_le.mpr hR), ite_eq_right (not_lt.mpr heps)]

theorem keep_along {eps R dx dz : ℝ} (hR : 0 ≤ R) (hin : Real.sqrt (dx ^ 2 + dz ^ 2) < R)
    (hd : eps < Real.sqrt (dx ^ 2 + dz ^ 2)) :
    ∃ k : ℝ, 0 ≤ k ∧ keepOne eps R dx dz = (dx * k, dz * k) := by
  refine ⟨R / Real.sqrt (dx ^ 2 + dz ^ 2), div_nonneg hR (Real.sqrt_nonneg _), ?_⟩
  unfold keepOne
  rw [ite_eq_right (not_le.mpr hin), ite_eq_left hd]

theorem keep_clear {eps R dx dz : ℝ} (heps : 0 ≤ eps) (hR : 0 ≤ R) :
    R ≤ away (keepOne eps R dx dz) := by
  by_cases h : R ≤ Real.sqrt (dx ^ 2 + dz ^ 2)
  · rw [keep_still h]
    exact h
  · rw [keep_on_edge heps hR (not_le.mp h)]

/-! ## The camera on a tall screen (`tall`) -/

/-- `Math.min(1, Math.max(0, x))`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

theorem clamp01_of_nonpos {x : ℝ} (h : x ≤ 0) : clamp01 x = 0 := by
  unfold clamp01
  exact max_eq_left (le_trans (min_le_right _ _) h)

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h]
  exact max_eq_right zero_le_one

/-- `smooth01`'s cubic, on a share already clamped to [0, 1]. -/
def ease (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem ease_bounds {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ ease t ∧ ease t ≤ 1 := by
  unfold ease
  constructor
  · exact mul_nonneg (mul_nonneg h0 h0) (by linarith)
  · nlinarith [mul_nonneg (mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1))
      (by linarith : (0 : ℝ) ≤ 1 + 2 * t)]

theorem ease_mono {t u : ℝ} (h0 : 0 ≤ t) (htu : t ≤ u) (h1 : u ≤ 1) : ease t ≤ ease u := by
  unfold ease
  have hd : 0 ≤ u - t := sub_nonneg.mpr htu
  have hu0 : 0 ≤ u := le_trans h0 htu
  have hf : 0 ≤ 3 * (u + t) - 2 * (u * u + u * t + t * t) := by nlinarith
  nlinarith [mul_nonneg hd hf]

/-- The share the camera stands back by `t` s into the landing, on a screen of aspect `a`
under 1. -/
noncomputable def tall (a c glide start t : ℝ) : ℝ :=
  (1 - a) * c * ease (clamp01 ((t - start) / glide))

theorem tall_before {a c glide start t : ℝ} (hg : 0 < glide) (h : t ≤ start) :
    tall a c glide start t = 0 := by
  unfold tall
  rw [clamp01_of_nonpos (div_nonpos_of_nonpos_of_nonneg (by linarith) hg.le)]
  unfold ease
  ring

theorem tall_after {a c glide start t : ℝ} (hg : 0 < glide) (h : start + glide ≤ t) :
    tall a c glide start t = (1 - a) * c := by
  unfold tall
  rw [clamp01_of_one_le ((one_le_div hg).mpr (by linarith))]
  unfold ease
  ring

theorem tall_bounds {a c glide start t : ℝ} (ha : a ≤ 1) (hc : 0 ≤ c) :
    0 ≤ tall a c glide start t ∧ tall a c glide start t ≤ (1 - a) * c := by
  unfold tall
  have hk : 0 ≤ (1 - a) * c := mul_nonneg (by linarith) hc
  obtain ⟨e0, e1⟩ := ease_bounds (clamp01_nonneg ((t - start) / glide)) (clamp01_le_one _)
  exact ⟨mul_nonneg hk e0, by nlinarith⟩

theorem tall_mono {a c glide start t u : ℝ} (ha : a ≤ 1) (hc : 0 ≤ c) (hg : 0 < glide)
    (h : t ≤ u) : tall a c glide start t ≤ tall a c glide start u := by
  unfold tall
  have hk : 0 ≤ (1 - a) * c := mul_nonneg (by linarith) hc
  have hs : (t - start) / glide ≤ (u - start) / glide :=
    div_le_div_of_nonneg_right (by linarith) hg.le
  exact mul_le_mul_of_nonneg_left
    (ease_mono (clamp01_nonneg _) (clamp01_mono hs) (clamp01_le_one _)) hk

/-- Along one axis: the camera `eye` stood back from what it looks at, `look`, by the share. -/
def stoodBack (look eye k : ℝ) : ℝ := eye + (eye - look) * k

/-- Once the glide is over the camera is where the orbit stands it,
`look + (eye − look)·(1 + (1 − a)·c)` (`scene.js`'s `far`, the landing's last camera being the
orbit's own at its distance). -/
theorem ends_on_orbit {a c glide start t look eye : ℝ} (hg : 0 < glide) (h : start + glide ≤ t) :
    stoodBack look eye (tall a c glide start t) = look + (eye - look) * (1 + (1 - a) * c) := by
  unfold stoodBack
  rw [tall_after hg h]
  ring

end

end IslandLanding
