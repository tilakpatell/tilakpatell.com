module

public import Mathlib

/-!
# The developed frame, proved

`src/lib/three/light/develop.js` turns a frame of scene light into the picture: a lens's veil, an
exposure that opens and closes by the neighbourhood, the tone map, and a grade. Stated over the
reals, with the constants as variables.

The local exposure works in stops. With `x` the stops a neighbourhood's mean stands over middle
grey (`log2 (mean · exposure / grey)`), `k` the share given back (`LOCAL.strength`) and `up`,
`down` the most it opens and closes,

  `stops k up down x = max (−down) (min up (−k x))`   (`localStops`),

and the neighbourhood is shown at `x + stops k up down x` stops.

* `stops_bounds`: never more than `up` open nor `down` closed;
* `stops_grey`: a neighbourhood at middle grey is left where it is;
* `stops_anti`: a brighter neighbourhood is never opened more;
* `order_kept`: for `k < 1` a darker neighbourhood is still shown the darker: the local exposure
  lessens the range and never turns it over.

The grade's contrast is two powers meeting at a pivot `p`, `low p k x = p (x / p)^k` under it and
`high p k x = 1 − (1 − p) ((1 − x) / (1 − p))^k` over it (`contrast`):

* `low_zero`, `low_pivot`, `high_pivot`, `high_one`: black, the pivot and white stay where they
  are, and the two halves meet at the pivot;
* `low_mono`, `high_mono`: neither half ever falls.

Its saturation moves each channel from the luminance `l` by `s` (`saturate`, before its clamp):

* `sat_keeps_luma`: for weights that sum to one, the luminance is the one it was.

And the veil mixes the frame with its own blur, whose levels' weights sum to one:

* `veil_keeps`: a share `v` of a light `e` taken out and the same share of the same light put
  back leaves `e`: the veil moves light about and adds none.

The frame meter's reading is its cells' light in stops at their weights over the weights
(`frameMean`, `frameLight`):

* `frame_between`: with weights at or over nought and some weight, the reading lies between the
  darkest cell and the brightest: no sun's disc in one cell takes it past the light there is;
* `frame_even`: a frame of one light reads that light.

The exposure it asks for is `lib/three/filmTone.js`'s `meteredExposure` with the flight's row,
proved in `FilmTone.lean` with the row's numbers as variables (`stops_bounds`, `step_le`,
`ease_up`, `ease_down`).

Built clean on 2026-12-15 (`lake build Proofs.Develop`, no warning).
-/

namespace Develop

public section

/-- `develop.js`'s `localStops`, over the stops `x` a neighbourhood stands from middle grey. -/
def stops (k up down x : ℝ) : ℝ := max (-down) (min up (-(k * x)))

theorem stops_bounds {k up down : ℝ} (hu : 0 ≤ up) (hd : 0 ≤ down) (x : ℝ) :
    -down ≤ stops k up down x ∧ stops k up down x ≤ up := by
  unfold stops
  exact ⟨le_max_left _ _, max_le (by linarith) (min_le_left _ _)⟩

theorem stops_grey {k up down : ℝ} (hu : 0 ≤ up) (hd : 0 ≤ down) : stops k up down 0 = 0 := by
  unfold stops
  rw [mul_zero, neg_zero, min_eq_right hu, max_eq_right (by linarith)]

theorem stops_anti {k up down x y : ℝ} (hk : 0 ≤ k) (h : x ≤ y) :
    stops k up down y ≤ stops k up down x := by
  unfold stops
  exact max_le_max (le_refl _)
    (min_le_min (le_refl _) (neg_le_neg (mul_le_mul_of_nonneg_left h hk)))

/-- A value held between `−down` and `up` moves no further than the value it holds. -/
theorem hold_lipschitz {up down a b : ℝ} (h : b ≤ a) :
    max (-down) (min up a) - max (-down) (min up b) ≤ a - b := by
  simp only [max_def, min_def]
  split_ifs <;> linarith

theorem order_kept {k up down x y : ℝ} (hk : 0 ≤ k) (hk1 : k < 1) (h : x < y) :
    x + stops k up down x < y + stops k up down y := by
  have hb : -(k * y) ≤ -(k * x) := neg_le_neg (mul_le_mul_of_nonneg_left h.le hk)
  have hl := hold_lipschitz (up := up) (down := down) hb
  have hp : 0 < (1 - k) * (y - x) := mul_pos (by linarith) (by linarith)
  unfold stops
  nlinarith [hl, hp]

/-- `develop.js`'s `contrast` under the pivot. -/
noncomputable def low (p k x : ℝ) : ℝ := p * (x / p) ^ k

/-- `develop.js`'s `contrast` over the pivot. -/
noncomputable def high (p k x : ℝ) : ℝ := 1 - (1 - p) * ((1 - x) / (1 - p)) ^ k

theorem low_zero {p k : ℝ} (hk : 0 < k) : low p k 0 = 0 := by
  unfold low
  rw [zero_div, Real.zero_rpow hk.ne', mul_zero]

theorem low_pivot {p k : ℝ} (hp : 0 < p) : low p k p = p := by
  unfold low
  rw [div_self hp.ne', Real.one_rpow, mul_one]

theorem high_pivot {p k : ℝ} (hp : p < 1) : high p k p = p := by
  unfold high
  rw [div_self (sub_pos.mpr hp).ne', Real.one_rpow, mul_one]
  ring

theorem high_one {p k : ℝ} (hk : 0 < k) : high p k 1 = 1 := by
  unfold high
  rw [sub_self, zero_div, Real.zero_rpow hk.ne', mul_zero, sub_zero]

theorem low_mono {p k x y : ℝ} (hp : 0 < p) (hk : 0 ≤ k) (hx : 0 ≤ x) (h : x ≤ y) :
    low p k x ≤ low p k y := by
  unfold low
  exact mul_le_mul_of_nonneg_left
    (Real.rpow_le_rpow (div_nonneg hx hp.le) (div_le_div_of_nonneg_right h hp.le) hk) hp.le

theorem high_mono {p k x y : ℝ} (hp : p < 1) (hk : 0 ≤ k) (hy : y ≤ 1) (h : x ≤ y) :
    high p k x ≤ high p k y := by
  unfold high
  have hq : 0 < 1 - p := sub_pos.mpr hp
  have hr : ((1 - y) / (1 - p)) ^ k ≤ ((1 - x) / (1 - p)) ^ k :=
    Real.rpow_le_rpow (div_nonneg (by linarith) hq.le)
      (div_le_div_of_nonneg_right (by linarith) hq.le) hk
  have hm := mul_le_mul_of_nonneg_left hr hq.le
  linarith

/-- A channel moved from the luminance `l` by the saturation `s`. -/
def sat (l s v : ℝ) : ℝ := l + (v - l) * s

/-- A luminance: the channels by their weights. -/
def luma (wr wg wb r g b : ℝ) : ℝ := wr * r + wg * g + wb * b

theorem sat_keeps_luma {wr wg wb r g b s : ℝ} (hw : wr + wg + wb = 1) :
    luma wr wg wb (sat (luma wr wg wb r g b) s r) (sat (luma wr wg wb r g b) s g)
      (sat (luma wr wg wb r g b) s b) = luma wr wg wb r g b := by
  unfold luma sat
  have hb : wb = 1 - wr - wg := by linarith
  subst hb
  ring

theorem veil_keeps (v e : ℝ) : (1 - v) * e + v * e = e := by ring

/-- `develop.js`'s `frameLight`: the cells' light in stops, each at its weight, over the weights. -/
noncomputable def frameMean {ι : Type*} (s : Finset ι) (w x : ι → ℝ) : ℝ :=
  (∑ i ∈ s, w i * x i) / ∑ i ∈ s, w i

theorem frame_between {ι : Type*} {s : Finset ι} {w x : ι → ℝ} {a b : ℝ}
    (hw : ∀ i ∈ s, 0 ≤ w i) (hpos : 0 < ∑ i ∈ s, w i) (hx : ∀ i ∈ s, a ≤ x i ∧ x i ≤ b) :
    a ≤ frameMean s w x ∧ frameMean s w x ≤ b := by
  unfold frameMean
  constructor
  · rw [le_div_iff₀ hpos, Finset.mul_sum]
    exact Finset.sum_le_sum fun i hi => by
      rw [mul_comm]; exact mul_le_mul_of_nonneg_left (hx i hi).1 (hw i hi)
  · rw [div_le_iff₀ hpos, Finset.mul_sum]
    exact Finset.sum_le_sum fun i hi => by
      rw [mul_comm b]; exact mul_le_mul_of_nonneg_left (hx i hi).2 (hw i hi)

theorem frame_even {ι : Type*} {s : Finset ι} {w : ι → ℝ} (hpos : 0 < ∑ i ∈ s, w i) (c : ℝ) :
    frameMean s w (fun _ => c) = c := by
  unfold frameMean
  rw [← Finset.sum_mul, mul_div_assoc, mul_comm, div_mul_cancel₀ _ hpos.ne']

end

end Develop
