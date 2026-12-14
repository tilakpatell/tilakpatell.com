module

public import Mathlib

/-!
# The universe map's film, proved

The curve the map's last pass maps light through and the exposure it is metered at
(`src/lib/three/filmTone.js`, its GLSL twin `FILM_GLSL` in `src/components/universe/post.js`'s
last pass; `docs/decisions/2026-12-14-the-map-is-shot-on-film.md`). Stated over the reals with
the constants as variables, and proved:

* `curve_zero`, `curve_nonneg`: no light is no light, and light is never under nought;
* `curve_mono`: while `b c ≤ a d` the curve never falls, so a brighter thing is never drawn
  darker (`mono_numbers`: the map's numbers keep it);
* `curve_lt_top`: and it stays under `a / c`, the white `film`'s `min` rounds off;
* `toe_kept`: as far as `x ≤ (a e − b d) / (b c)` the curve is never under its toe line
  `(b / e) x`, so the faint sky keeps at least that share of its light (`toe_numbers`: a half,
  out past 1.5);
* `film_bounds`, `film_mono`, `film_zero`: the same of the clamped curve, in [0, 1];
* `inverse_curve`: `filmInverse` undoes it, so `cardExposure` puts the card where it says and
  `glareLine` is where the film reaches its white;
* `stops_bounds`: the metered stops lie between `−(down + sun)` and `up`;
* `step_le`, `ease_up`, `ease_down`: the exposure eased in stops moves no more than its step and
  never past where it is going, and stays above nought.
-/

namespace FilmTone

public section

open Real

/-- The film's curve before its clamp: `x (a x + b) / (x (c x + d) + e)`. -/
noncomputable def curve (a b c d e x : ℝ) : ℝ := x * (a * x + b) / (x * (c * x + d) + e)

/-- `film`: the curve on light at or over nought, rounded off at white. -/
noncomputable def film (a b c d e x : ℝ) : ℝ := min 1 (curve a b c d e (max x 0))

theorem den_pos {c d e x : ℝ} (hc : 0 ≤ c) (hd : 0 ≤ d) (he : 0 < e) (hx : 0 ≤ x) :
    0 < x * (c * x + d) + e := by
  have := mul_nonneg hx (add_nonneg (mul_nonneg hc hx) hd)
  linarith

theorem curve_zero (a b c d e : ℝ) : curve a b c d e 0 = 0 := by
  simp [curve]

theorem curve_nonneg {a b c d e x : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hc : 0 ≤ c) (hd : 0 ≤ d)
    (he : 0 < e) (hx : 0 ≤ x) : 0 ≤ curve a b c d e x := by
  unfold curve
  exact div_nonneg (mul_nonneg hx (add_nonneg (mul_nonneg ha hx) hb)) (den_pos hc hd he hx).le

theorem curve_mono {a b c d e x y : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hc : 0 ≤ c) (hd : 0 ≤ d)
    (he : 0 < e) (h : b * c ≤ a * d) (hx : 0 ≤ x) (hxy : x ≤ y) :
    curve a b c d e x ≤ curve a b c d e y := by
  have hy : 0 ≤ y := hx.trans hxy
  unfold curve
  rw [div_le_div_iff₀ (den_pos hc hd he hx) (den_pos hc hd he hy)]
  have key : y * (a * y + b) * (x * (c * x + d) + e) - x * (a * x + b) * (y * (c * y + d) + e)
      = (y - x) * ((a * d - b * c) * (x * y) + a * e * (x + y) + b * e) := by ring
  have h1 : 0 ≤ (a * d - b * c) * (x * y) := mul_nonneg (by linarith) (mul_nonneg hx hy)
  have h2 : 0 ≤ a * e * (x + y) := mul_nonneg (mul_nonneg ha he.le) (add_nonneg hx hy)
  have h3 : 0 ≤ b * e := mul_nonneg hb he.le
  have : 0 ≤ (y - x) * ((a * d - b * c) * (x * y) + a * e * (x + y) + b * e) :=
    mul_nonneg (by linarith) (by linarith)
  linarith

theorem curve_lt_top {a b c d e x : ℝ} (ha : 0 < a) (hc : 0 < c) (hd : 0 ≤ d)
    (he : 0 < e) (h : b * c ≤ a * d) (hx : 0 ≤ x) : curve a b c d e x < a / c := by
  unfold curve
  rw [div_lt_div_iff₀ (den_pos hc.le hd he hx) hc]
  have h1 : b * c * x ≤ a * d * x := mul_le_mul_of_nonneg_right h hx
  have h2 : 0 < a * e := mul_pos ha he
  nlinarith

theorem toe_kept {a b c d e x : ℝ} (hc : 0 ≤ c) (hd : 0 ≤ d) (he : 0 < e)
    (hx : 0 ≤ x) (hr : b * c * x ≤ a * e - b * d) : b / e * x ≤ curve a b c d e x := by
  unfold curve
  have hD := den_pos hc hd he hx
  rw [div_mul_eq_mul_div, div_le_div_iff₀ he hD]
  have key : x * (a * x + b) * e - b * x * (x * (c * x + d) + e)
      = x * x * (a * e - b * d - b * c * x) := by ring
  have : 0 ≤ x * x * (a * e - b * d - b * c * x) := mul_nonneg (mul_nonneg hx hx) (by linarith)
  linarith

theorem film_bounds {a b c d e : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hc : 0 ≤ c) (hd : 0 ≤ d)
    (he : 0 < e) (x : ℝ) : 0 ≤ film a b c d e x ∧ film a b c d e x ≤ 1 := by
  unfold film
  exact ⟨le_min zero_le_one (curve_nonneg ha hb hc hd he (le_max_right _ _)), min_le_left _ _⟩

theorem film_zero (a b c d e : ℝ) : film a b c d e 0 = 0 := by
  simp [film, curve_zero]

theorem film_mono {a b c d e x y : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) (hc : 0 ≤ c) (hd : 0 ≤ d)
    (he : 0 < e) (h : b * c ≤ a * d) (hxy : x ≤ y) : film a b c d e x ≤ film a b c d e y := by
  unfold film
  exact min_le_min le_rfl
    (curve_mono ha hb hc hd he h (le_max_right _ _) (max_le_max hxy le_rfl))

/-- The map's numbers (`FILM`) keep the curve from falling. -/
theorem mono_numbers : (0.07 : ℝ) * 2.43 ≤ 2.51 * 0.59 := by norm_num

/-- And its toe line is a half, held out past a light of 1.5. -/
theorem toe_numbers :
    (0.07 : ℝ) / 0.14 = 1 / 2 ∧ (0.07 : ℝ) * 2.43 * 1.5 ≤ 2.51 * 0.14 - 0.07 * 0.59 := by
  constructor <;> norm_num

/-- `filmInverse`: the root at or over nought of `(a − y c) x² + (b − y d) x − y e`. -/
noncomputable def inverse (a b c d e y : ℝ) : ℝ :=
  (-(b - y * d) + sqrt ((b - y * d) ^ 2 + 4 * (a - y * c) * y * e)) / (2 * (a - y * c))

theorem inverse_nonneg {a b c d e y : ℝ} (he : 0 ≤ e) (hy : 0 ≤ y) (hp : 0 < a - y * c) :
    0 ≤ inverse a b c d e y := by
  unfold inverse
  apply div_nonneg _ (by linarith)
  have h0 : 0 ≤ 4 * (a - y * c) * y * e := by positivity
  have : |b - y * d| ≤ sqrt ((b - y * d) ^ 2 + 4 * (a - y * c) * y * e) := by
    rw [← sqrt_sq_eq_abs]
    exact sqrt_le_sqrt (by linarith)
  have := neg_abs_le (b - y * d)
  have := le_abs_self (b - y * d)
  linarith

theorem inverse_curve {a b c d e y : ℝ} (hc : 0 ≤ c) (hd : 0 ≤ d) (he : 0 < e) (hy : 0 ≤ y)
    (hp : 0 < a - y * c) : curve a b c d e (inverse a b c d e y) = y := by
  have hx := inverse_nonneg (b := b) (d := d) he.le hy hp
  have hD := den_pos hc hd he hx
  have hΔ : 0 ≤ (b - y * d) ^ 2 + 4 * (a - y * c) * y * e := by positivity
  have hs := sq_sqrt hΔ
  have root : (a - y * c) * inverse a b c d e y ^ 2 + (b - y * d) * inverse a b c d e y
      - y * e = 0 := by
    unfold inverse
    have hp' := hp.ne'
    have e1 : ∀ s : ℝ, (a - y * c) * ((-(b - y * d) + s) / (2 * (a - y * c))) ^ 2
        + (b - y * d) * ((-(b - y * d) + s) / (2 * (a - y * c))) - y * e
        = (s ^ 2 - ((b - y * d) ^ 2 + 4 * (a - y * c) * y * e)) / (4 * (a - y * c)) := by
      intro s
      field_simp
      ring
    rw [e1, hs, sub_self, zero_div]
  unfold curve
  rw [div_eq_iff hD.ne']
  nlinarith [root]

/-- GLSL's and JS's `clamp`. -/
noncomputable def clamp (lo hi v : ℝ) : ℝ := max lo (min hi v)

theorem clamp_bounds {lo hi : ℝ} (h : lo ≤ hi) (v : ℝ) : lo ≤ clamp lo hi v ∧ clamp lo hi v ≤ hi :=
  ⟨le_max_left _ _, max_le h (min_le_left _ _)⟩

/-- The metered stops: a share of the stops the key has fallen, within `down` and `up`, less
`sun` for the sun's share of the frame. -/
noncomputable def stops (follow down up sun fallen share : ℝ) : ℝ :=
  clamp (-down) up (follow * fallen) - sun * clamp 0 1 share

theorem stops_bounds {down up sun : ℝ} (h : -down ≤ up) (hs : 0 ≤ sun) (follow fallen share : ℝ) :
    -(down + sun) ≤ stops follow down up sun fallen share ∧
      stops follow down up sun fallen share ≤ up := by
  unfold stops
  obtain ⟨h1, h2⟩ := clamp_bounds h (follow * fallen)
  obtain ⟨h3, h4⟩ := clamp_bounds (zero_le_one' ℝ) share
  have h5 : sun * clamp 0 1 share ≤ sun := by nlinarith
  have h6 : 0 ≤ sun * clamp 0 1 share := mul_nonneg hs h3
  constructor <;> linarith

/-- The exposure eased in stops: `last · 2 ^ clamp(log₂(target / last), −m, m)`. -/
noncomputable def eased (last target m : ℝ) : ℝ :=
  last * (2 : ℝ) ^ clamp (-m) m (logb 2 (target / last))

theorem eased_pos {last : ℝ} (hl : 0 < last) (target m : ℝ) : 0 < eased last target m :=
  mul_pos hl (rpow_pos_of_pos two_pos _)

/-- It moves no more than `m` stops. -/
theorem step_le {last m : ℝ} (hl : 0 < last) (hm : 0 ≤ m) (target : ℝ) :
    last * (2 : ℝ) ^ (-m) ≤ eased last target m ∧ eased last target m ≤ last * (2 : ℝ) ^ m := by
  unfold eased
  obtain ⟨h1, h2⟩ := clamp_bounds (by linarith : -m ≤ m) (logb 2 (target / last))
  exact ⟨mul_le_mul_of_nonneg_left (rpow_le_rpow_of_exponent_le one_le_two h1) hl.le,
    mul_le_mul_of_nonneg_left (rpow_le_rpow_of_exponent_le one_le_two h2) hl.le⟩

/-- Going up, it lands between where it was and where it is going. -/
theorem ease_up {last target m : ℝ} (hl : 0 < last) (hm : 0 ≤ m) (h : last ≤ target) :
    last ≤ eased last target m ∧ eased last target m ≤ target := by
  have ht : 0 < target := hl.trans_le h
  have hq : 1 ≤ target / last := (one_le_div hl).2 h
  have hg : 0 ≤ logb 2 (target / last) := logb_nonneg one_lt_two hq
  unfold eased
  have c0 : 0 ≤ clamp (-m) m (logb 2 (target / last)) := by
    unfold clamp
    exact le_max_of_le_right (le_min hm hg)
  have c1 : clamp (-m) m (logb 2 (target / last)) ≤ logb 2 (target / last) := by
    unfold clamp
    exact max_le (by linarith) (min_le_right _ _)
  constructor
  · calc last = last * (2 : ℝ) ^ (0 : ℝ) := by simp
      _ ≤ _ := mul_le_mul_of_nonneg_left (rpow_le_rpow_of_exponent_le one_le_two c0) hl.le
  · calc last * (2 : ℝ) ^ clamp (-m) m (logb 2 (target / last))
        ≤ last * (2 : ℝ) ^ logb 2 (target / last) :=
          mul_le_mul_of_nonneg_left (rpow_le_rpow_of_exponent_le one_le_two c1) hl.le
      _ = last * (target / last) := by
          rw [rpow_logb two_pos (by norm_num) (div_pos ht hl)]
      _ = target := by field_simp

/-- Going down, likewise. -/
theorem ease_down {last target m : ℝ} (ht : 0 < target) (hm : 0 ≤ m) (h : target ≤ last) :
    target ≤ eased last target m ∧ eased last target m ≤ last := by
  have hl : 0 < last := ht.trans_le h
  have hq : target / last ≤ 1 := (div_le_one hl).2 h
  have hg : logb 2 (target / last) ≤ 0 := logb_nonpos one_lt_two (div_pos ht hl).le hq
  unfold eased
  have c0 : clamp (-m) m (logb 2 (target / last)) ≤ 0 := by
    unfold clamp
    exact max_le (by linarith) ((min_le_right _ _).trans hg)
  have c1 : logb 2 (target / last) ≤ clamp (-m) m (logb 2 (target / last)) := by
    unfold clamp
    exact le_max_of_le_right (le_min (by linarith) le_rfl)
  constructor
  · calc target = last * (target / last) := by field_simp
      _ = last * (2 : ℝ) ^ logb 2 (target / last) := by
          rw [rpow_logb two_pos (by norm_num) (div_pos ht hl)]
      _ ≤ _ := mul_le_mul_of_nonneg_left (rpow_le_rpow_of_exponent_le one_le_two c1) hl.le
  · calc last * (2 : ℝ) ^ clamp (-m) m (logb 2 (target / last))
        ≤ last * (2 : ℝ) ^ (0 : ℝ) :=
          mul_le_mul_of_nonneg_left (rpow_le_rpow_of_exponent_le one_le_two c0) hl.le
      _ = last := by simp

end

end FilmTone
