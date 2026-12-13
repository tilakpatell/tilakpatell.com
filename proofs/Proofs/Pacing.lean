module

public import Mathlib

/-!
# Dickansh's world keeps to the clock, proved

`src/components/dickansh/pacing.js` is how the world's camera and walkers keep to the clock
whatever the frame rate. Its rules, stated over the reals with their constants as variables, and
proved:

* `follow_add`, `follow_zero`: an ease toward `g` at `r` a second, `g + (x − g) e^(−r max(0, t))`,
  stepped for `a` seconds then `b` lands where one step of `a + b` does (for `a, b ≥ 0`), so 30,
  60 and 144 frames a second, or a long frame dropped in, ease the same path; no time, no move;
* `follow_between`, `follow_between'`: with `r ≥ 0` it stays between where it was and where it
  goes, and never overshoots;
* `chase_add`, `chase_still`: the chase of a target moving steadily at `v` from `a`,
  `(a + v t) + (x − a) e^(−r t) − (v / r)(1 − e^(−r t))` (`chase(x, a, a + v t, r, t)`, and
  `chasePose` for a view's every number), stepped for `s` then `u` lands where one step of
  `s + u` does, so uneven frames hold the same lag behind a steady walker and don't wobble it
  against the view; with the target still it is `follow`;
* `follow_share`, `share_bounds`: `x + (g − x)(1 − e^(−r max(0, t)))` is the same step (a vector's
  lerp, an angle's turn), its share in `[0, 1]`;
* `frameTime_pos`, `frameTime_le`: the time a frame stands for, read off the clock, is above zero
  when the fallback is, and never past the larger of the cap and the fallback;
* `slices_sum`, `slices_le`: a frame of `t` walked in `n = ⌈t / s⌉` equal slices adds up to `t`,
  each slice no longer than the step `s`.
-/

open Real

namespace Pacing

public section

/-! ## The ease (`follow`, `share`) -/

/-- `pacing.js`'s `follow(x, to, rate, dt)`. -/
noncomputable def follow (x g r t : ℝ) : ℝ := g + (x - g) * exp (-(r * max 0 t))

/-- `pacing.js`'s `share(rate, dt)`. -/
noncomputable def share (r t : ℝ) : ℝ := 1 - exp (-(r * max 0 t))

theorem follow_zero (x g r : ℝ) : follow x g r 0 = x := by
  simp [follow]

theorem follow_add (x g r : ℝ) {a b : ℝ} (ha : 0 ≤ a) (hb : 0 ≤ b) :
    follow (follow x g r a) g r b = follow x g r (a + b) := by
  unfold follow
  rw [max_eq_right ha, max_eq_right hb, max_eq_right (add_nonneg ha hb)]
  have h : exp (-(r * (a + b))) = exp (-(r * a)) * exp (-(r * b)) := by
    rw [← Real.exp_add]; ring_nf
  rw [h]; ring

theorem share_bounds {r : ℝ} (hr : 0 ≤ r) (t : ℝ) : 0 ≤ share r t ∧ share r t ≤ 1 := by
  unfold share
  have h0 : 0 < exp (-(r * max 0 t)) := exp_pos _
  have h1 : exp (-(r * max 0 t)) ≤ 1 :=
    exp_le_one_iff.mpr (neg_nonpos.mpr (mul_nonneg hr (le_max_left _ _)))
  constructor <;> linarith

theorem follow_share (x g r t : ℝ) : x + (g - x) * share r t = follow x g r t := by
  unfold follow share; ring

theorem follow_between {x g r : ℝ} (hr : 0 ≤ r) (hxg : x ≤ g) (t : ℝ) :
    x ≤ follow x g r t ∧ follow x g r t ≤ g := by
  rw [← follow_share]
  obtain ⟨h0, h1⟩ := share_bounds hr t
  have hd : 0 ≤ g - x := sub_nonneg.mpr hxg
  constructor <;> nlinarith

theorem follow_between' {x g r : ℝ} (hr : 0 ≤ r) (hgx : g ≤ x) (t : ℝ) :
    g ≤ follow x g r t ∧ follow x g r t ≤ x := by
  rw [← follow_share]
  obtain ⟨h0, h1⟩ := share_bounds hr t
  have hd : 0 ≤ x - g := sub_nonneg.mpr hgx
  constructor <;> nlinarith

/-! ## The chase (`chase`) -/

/-- `pacing.js`'s `chase(x, a, a + v·t, r, t)`, in its velocity's terms (`v = (to − from) / dt`). -/
noncomputable def chase (x a v r t : ℝ) : ℝ :=
  (a + v * t) + (x - a) * exp (-(r * t)) - v / r * (1 - exp (-(r * t)))

theorem chase_add (x a v r s u : ℝ) :
    chase (chase x a v r s) (a + v * s) v r u = chase x a v r (s + u) := by
  unfold chase
  have h : exp (-(r * (s + u))) = exp (-(r * s)) * exp (-(r * u)) := by
    rw [← Real.exp_add]; ring_nf
  rw [h]; ring

theorem chase_still (x a r : ℝ) {t : ℝ} (ht : 0 ≤ t) : chase x a 0 r t = follow x a r t := by
  unfold chase follow
  rw [max_eq_right ht]; ring

/-! ## The frame's time (`frameTime`) -/

/-- `pacing.js`'s `frameTime`, its gap `(now − last) / 1000` given as `gap` and whether there was a
last frame as `had`: the gap, to `cap`; with none, a gap of none or less, or one past `pause`,
the fallback. -/
noncomputable def frameTime (had : Bool) (gap fallback cap pause : ℝ) : ℝ :=
  if had = true ∧ 0 < gap ∧ gap ≤ pause then min cap gap else fallback

theorem frameTime_pos {had : Bool} {gap fallback cap pause : ℝ} (hc : 0 < cap) (hf : 0 < fallback) :
    0 < frameTime had gap fallback cap pause := by
  unfold frameTime
  split_ifs with h
  · exact lt_min hc h.2.1
  · exact hf

theorem frameTime_le (had : Bool) (gap fallback cap pause : ℝ) :
    frameTime had gap fallback cap pause ≤ max cap fallback := by
  unfold frameTime
  split_ifs
  · exact (min_le_left _ _).trans (le_max_left _ _)
  · exact le_max_right _ _

/-! ## The slices (`slices`) -/

theorem slices_sum {t : ℝ} {n : ℕ} (hn : 0 < n) : (n : ℝ) * (t / n) = t := by
  have : (n : ℝ) ≠ 0 := by exact_mod_cast hn.ne'
  field_simp

theorem slices_le {t s : ℝ} {n : ℕ} (hs : 0 < s) (hn : t / s ≤ n) (hpos : 0 < n) :
    t / n ≤ s := by
  have hn' : (0 : ℝ) < n := by exact_mod_cast hpos
  rw [div_le_iff₀ hn']
  rw [div_le_iff₀ hs] at hn
  linarith [mul_comm (n : ℝ) s]

end

end Pacing
