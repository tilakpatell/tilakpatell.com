module

public import Mathlib

/-!
# A door comes to its stop, proved

The Tiffin House's doors (`src/components/dickansh/tiffin/doorway.js`) swing toward where they're
going eased at `r` a second, but never slower than `m` (of a full swing, `STOP_SPEED`): an ease
alone creeps on for ever, a second of it at less than a pixel a frame, and a leaf's stile a few
pixels wide shimmered as it crawled. Below the gap `k = m / r` the ease would go slower than `m`,
so there the leaf keeps that pace to its stop. `doorway.js` reads a gap as the time left to the
stop (`untilShut`), cuts the frame's time from it and turns it back into a gap (`settle`). Over
the reals, with `r` and `m` above nought:

* `gapIn_until`, `until_gapIn`: the time left and the gap undo each other, so a gap is where it
  was after no time (`settle_zero`);
* `settle_add`: stepped for `a` seconds then `b` it lands where one step of `a + b` does (any
  gap: what's taken first is a gap, nought or more), so 24,
  60 or 144 frames a second, or a long frame, swing a leaf alike;
* `settle_done`: once the time is past `untilShut`, it is at its stop, exactly, and stays there;
* `settle_ease`: above the last of its swing it is `follow`'s ease, `g e^(−r t)`, as it was;
* `until_nonneg`, `settle_nonneg`: never a time or a gap below nought.
-/

open Real

namespace DoorStop

public section

variable {r m : ℝ}

/-- `doorway.js`'s `untilShut(g, r, m)`: the time a leaf `g` from its stop takes to it. -/
noncomputable def untilShut (r m g : ℝ) : ℝ :=
  if g ≤ m / r then g / m else log (g / (m / r)) / r + m / r / m

/-- `doorway.js`'s `gapIn(s, r, m)`: the gap that `s` seconds are from the stop. -/
noncomputable def gapIn (r m s : ℝ) : ℝ :=
  if s ≤ m / r / m then m * s else m / r * exp (r * (s - m / r / m))

/-- `doorway.js`'s `settle(g, r, dt, m)`, for a gap of nought or more. -/
noncomputable def settle (r m g t : ℝ) : ℝ := gapIn r m (max 0 (untilShut r m g - max 0 t))

theorem until_nonneg (hr : 0 < r) (hm : 0 < m) {g : ℝ} (hg : 0 ≤ g) : 0 ≤ untilShut r m g := by
  unfold untilShut
  split_ifs with h
  · exact div_nonneg hg hm.le
  · have hk : 0 < m / r := div_pos hm hr
    have h1 : 1 < g / (m / r) := (one_lt_div hk).mpr (lt_of_not_ge h)
    have := log_pos h1
    positivity

theorem gapIn_until (hr : 0 < r) (hm : 0 < m) (g : ℝ) : gapIn r m (untilShut r m g) = g := by
  have hk : 0 < m / r := div_pos hm hr
  unfold untilShut
  split_ifs with h
  · unfold gapIn
    rw [ite_eq_left (div_le_div_of_nonneg_right h hm.le)]
    field_simp
  · have h1 : 1 < g / (m / r) := (one_lt_div hk).mpr (lt_of_not_ge h)
    have hl : 0 < log (g / (m / r)) := log_pos h1
    unfold gapIn
    rw [ite_eq_right (by
      intro h2
      have : log (g / (m / r)) / r ≤ 0 := by linarith
      have : 0 < log (g / (m / r)) / r := div_pos hl hr
      linarith)]
    have : r * (log (g / (m / r)) / r + m / r / m - m / r / m) = log (g / (m / r)) := by
      rw [add_sub_cancel_right]; field_simp
    rw [this, exp_log (by positivity)]
    exact mul_div_cancel₀ g hk.ne'

theorem until_gapIn (hr : 0 < r) (hm : 0 < m) {s : ℝ} (hs : 0 ≤ s) :
    untilShut r m (gapIn r m s) = s := by
  have _ := hs
  have hk : 0 < m / r := div_pos hm hr
  unfold gapIn
  split_ifs with h
  · unfold untilShut
    have : m * s ≤ m / r := by
      have := mul_le_mul_of_nonneg_left h hm.le
      rwa [mul_div_cancel₀ _ hm.ne'] at this
    rw [ite_eq_left this]
    field_simp
  · have hp : 0 < r * (s - m / r / m) := mul_pos hr (by linarith [lt_of_not_ge h])
    have he : 1 < exp (r * (s - m / r / m)) := by
      have := exp_lt_exp.mpr hp
      rwa [exp_zero] at this
    unfold untilShut
    rw [ite_eq_right (by
      intro h2
      have : m / r * 1 < m / r * exp (r * (s - m / r / m)) := mul_lt_mul_of_pos_left he hk
      linarith)]
    rw [mul_div_cancel_left₀ _ hk.ne', log_exp]
    field_simp
    ring

theorem settle_zero (hr : 0 < r) (hm : 0 < m) {g : ℝ} (hg : 0 ≤ g) : settle r m g 0 = g := by
  unfold settle
  rw [max_self, sub_zero, max_eq_right (until_nonneg hr hm hg)]
  exact gapIn_until hr hm g

theorem settle_add (hr : 0 < r) (hm : 0 < m) {g a b : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) :
    settle r m (settle r m g a) b = settle r m g (a + b) := by
  unfold settle
  rw [until_gapIn hr hm (le_max_left _ _), max_eq_right ha, max_eq_right hb,
    max_eq_right (add_nonneg ha hb)]
  congr 1
  rcases le_total 0 (untilShut r m g - a) with h | h
  · rw [max_eq_right h]; ring_nf
  · rw [max_eq_left h, max_eq_left (by linarith), max_eq_left (by linarith)]

theorem settle_done (hr : 0 < r) (hm : 0 < m) {g t : ℝ} (ht : untilShut r m g ≤ t) :
    settle r m g t = 0 := by
  have hk : 0 ≤ m / r / m := by positivity
  unfold settle
  rw [max_eq_left (by have := le_max_right 0 t; linarith)]
  unfold gapIn
  rw [ite_eq_left hk, mul_zero]

theorem settle_ease (hr : 0 < r) (hm : 0 < m) {g t : ℝ} (hg : m / r < g) (ht : 0 ≤ t)
    (hleft : m / r / m < untilShut r m g - t) : settle r m g t = g * exp (-(r * t)) := by
  have hk : 0 < m / r := div_pos hm hr
  have hkm : 0 < m / r / m := div_pos hk hm
  unfold settle
  rw [max_eq_right ht, max_eq_right (by linarith)]
  unfold gapIn
  rw [ite_eq_right (not_le.mpr hleft)]
  unfold untilShut
  rw [ite_eq_right (not_le.mpr hg)]
  have : r * (log (g / (m / r)) / r + m / r / m - t - m / r / m) =
      log (g / (m / r)) + -(r * t) := by
    field_simp
    ring
  rw [this, exp_add, exp_log (div_pos (hk.trans hg) hk)]
  field_simp

theorem settle_nonneg (hr : 0 < r) (hm : 0 < m) (g t : ℝ) : 0 ≤ settle r m g t := by
  unfold settle gapIn
  split_ifs
  · exact mul_nonneg hm.le (le_max_left _ _)
  · have := exp_pos (r * (max 0 (untilShut r m g - max 0 t) - m / r / m))
    have : 0 < m / r := div_pos hm hr
    positivity

end

end DoorStop
