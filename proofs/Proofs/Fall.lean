module

public import Proofs.Arrive

/-!
# Watching a fall into a black hole, proved

Where the camera watches a fall from (`src/components/universe/maw.js`'s `fallWatch`), the
universe's black holes' and the galaxy's alike (`docs/decisions/2026-12-09-the-galaxys-black-holes-are-the-maps.md`):
well off, the well's `witness` (`W`), while the ship goes down; then in after it, the shadow
growing steadily over the screen (one over the distance going from `1 / W` to `1 / N` along
`(k / c) ^ p`) till it fills it at `N`; then on in through it, a straight line to `E`.
`fallWatch`'s `k` is `plungeAt(age)`, `maw.js`'s `smooth(MAW.plunge, MAW.through, age)`, and
its constants are variables here: `W` the witness (8.75 r), `N` the shadow's 2.2, `E` its half,
`c` the knee (0.8) and `p` the bend (1.3). Proved, for `0 < E < N < W`, `0 < c < 1`, `0 < p`:

* `watched_recip`: before the knee, one over the distance is `1 / W` and a share of the way to
  `1 / N`, so the shadow grows as the share does;
* `watch_start`, `watch_knee`, `watch_end`: it starts at the witness, the two parts meet at `N`
  and it ends at `E`, half the shadow, inside it;
* `watch_anti`, `watch_bounds`: on `k` in [0, 1] it only ever closes, and stays between `E` and
  `W`;
* `watch_continuousOn`: it never jumps, the knee included;
* `fall_anti`, `fall_bounds`: so `fallWatch` itself, through `plungeAt` (`Arrive.fadeIn`'s
  smoothstep of the share of the plunge gone), only ever closes as the fall goes on, between
  `E` and `W`.

`maw.js`'s `smooth(a, b, v)` is `Arrive.fadeIn (b − a) (v − a)`: its `clamp01` is
`Arrive.clamp01`, and its cubic `Arrive.ease`.
-/

namespace Fall

public section

open Set

/-- `fallWatch` before the knee: one over the distance a share `(k / c) ^ p` of the way from
`1 / W` to `1 / N`. -/
noncomputable def watched (W N c p k : ℝ) : ℝ := 1 / (1 / W + (1 / N - 1 / W) * (k / c) ^ p)

/-- `fallWatch` past the knee: on in, a straight line from `N` at `c` to `E` at 1. -/
noncomputable def through (N E c k : ℝ) : ℝ := N + (E - N) * ((k - c) / (1 - c))

/-- `maw.js`'s `fallWatch(well, age)` at `k = plungeAt(age)`. -/
noncomputable def watch (W N E c p k : ℝ) : ℝ :=
  if k < c then watched W N c p k else through N E c k

theorem watched_recip (W N c p k : ℝ) :
    1 / watched W N c p k = 1 / W + (1 / N - 1 / W) * (k / c) ^ p := by
  unfold watched
  rw [one_div_one_div]

theorem watch_start {W N E c p : ℝ} (hc : 0 < c) (hp : 0 < p) : watch W N E c p 0 = W := by
  unfold watch
  rw [ite_eq_left hc]
  unfold watched
  rw [zero_div, Real.zero_rpow hp.ne', mul_zero, add_zero, one_div_one_div]

theorem watched_knee (W N p : ℝ) {c : ℝ} (hc : 0 < c) : watched W N c p c = N := by
  unfold watched
  rw [div_self hc.ne', Real.one_rpow, mul_one, add_sub_cancel, one_div_one_div]

theorem through_knee (N E c : ℝ) : through N E c c = N := by
  unfold through
  rw [sub_self, zero_div, mul_zero, add_zero]

theorem watch_knee (W N E p : ℝ) {c : ℝ} (hc : 0 < c) :
    watch W N E c p c = N ∧ watched W N c p c = N := by
  unfold watch
  rw [ite_eq_right (lt_irrefl c)]
  exact ⟨through_knee N E c, watched_knee W N p hc⟩

theorem watch_end (W N E p : ℝ) {c : ℝ} (hc1 : c < 1) : watch W N E c p 1 = E := by
  unfold watch
  rw [ite_eq_right (not_lt.mpr hc1.le)]
  unfold through
  rw [div_self (sub_pos.mpr hc1).ne']
  ring

theorem watched_anti {W N c p k l : ℝ} (hN : 0 < N) (hNW : N < W) (hc : 0 < c) (hp : 0 < p)
    (hk : 0 ≤ k) (hkl : k ≤ l) : watched W N c p l ≤ watched W N c p k := by
  have hW : 0 < W := hN.trans hNW
  have ha : 0 < 1 / N - 1 / W := sub_pos.mpr (one_div_lt_one_div_of_lt hN hNW)
  have hu : (k / c) ^ p ≤ (l / c) ^ p :=
    Real.rpow_le_rpow (div_nonneg hk hc.le) (div_le_div_of_nonneg_right hkl hc.le) hp.le
  have hu0 : 0 ≤ (k / c) ^ p := Real.rpow_nonneg (div_nonneg hk hc.le) p
  have hD : 0 < 1 / W + (1 / N - 1 / W) * (k / c) ^ p :=
    add_pos_of_pos_of_nonneg (one_div_pos.mpr hW) (mul_nonneg ha.le hu0)
  unfold watched
  exact one_div_le_one_div_of_le hD (by nlinarith)

theorem through_anti {N E c k l : ℝ} (hEN : E < N) (hc1 : c < 1) (hkl : k ≤ l) :
    through N E c l ≤ through N E c k := by
  unfold through
  have h : (k - c) / (1 - c) ≤ (l - c) / (1 - c) :=
    div_le_div_of_nonneg_right (by linarith) (by linarith)
  have := mul_le_mul_of_nonpos_left h (by linarith : E - N ≤ 0)
  linarith

theorem watch_anti {W N E c p k l : ℝ} (hEN : E < N) (hN : 0 < N) (hNW : N < W) (hc : 0 < c)
    (hc1 : c < 1) (hp : 0 < p) (hk : 0 ≤ k) (hkl : k ≤ l) :
    watch W N E c p l ≤ watch W N E c p k := by
  unfold watch
  by_cases hl : l < c
  · rw [ite_eq_left hl, ite_eq_left (lt_of_le_of_lt hkl hl)]
    exact watched_anti hN hNW hc hp hk hkl
  · rw [ite_eq_right hl]
    have hcl : c ≤ l := not_lt.mp hl
    by_cases hkc : k < c
    · rw [ite_eq_left hkc]
      calc through N E c l ≤ through N E c c := through_anti hEN hc1 hcl
        _ = watched W N c p c := by rw [through_knee, watched_knee W N p hc]
        _ ≤ watched W N c p k := watched_anti hN hNW hc hp hk hkc.le
    · rw [ite_eq_right hkc]
      exact through_anti hEN hc1 hkl

theorem watch_bounds {W N E c p k : ℝ} (hEN : E < N) (hN : 0 < N) (hNW : N < W) (hc : 0 < c)
    (hc1 : c < 1) (hp : 0 < p) (hk0 : 0 ≤ k) (hk1 : k ≤ 1) :
    E ≤ watch W N E c p k ∧ watch W N E c p k ≤ W := by
  constructor
  · calc E = watch W N E c p 1 := (watch_end W N E p hc1).symm
      _ ≤ watch W N E c p k := watch_anti hEN hN hNW hc hc1 hp hk0 hk1
  · calc watch W N E c p k ≤ watch W N E c p 0 := watch_anti hEN hN hNW hc hc1 hp le_rfl hk0
      _ = W := watch_start hc hp

theorem watch_continuousOn {W N E c p : ℝ} (hN : 0 < N) (hNW : N < W) (hc : 0 < c)
    (hp : 0 < p) : ContinuousOn (watch W N E c p) (Ici 0) := by
  have hW : 0 < W := hN.trans hNW
  have ha : 0 < 1 / N - 1 / W := sub_pos.mpr (one_div_lt_one_div_of_lt hN hNW)
  have hpow : Continuous fun k : ℝ => (max 0 k / c) ^ p :=
    (Real.continuous_rpow_const hp.le).comp ((continuous_const.max continuous_id).div_const c)
  have hD : Continuous fun k : ℝ => 1 / W + (1 / N - 1 / W) * (max 0 k / c) ^ p :=
    continuous_const.add (continuous_const.mul hpow)
  have hD0 : ∀ k : ℝ, 1 / W + (1 / N - 1 / W) * (max 0 k / c) ^ p ≠ 0 := fun k =>
    (add_pos_of_pos_of_nonneg (one_div_pos.mpr hW)
      (mul_nonneg ha.le (Real.rpow_nonneg (div_nonneg (le_max_left 0 k) hc.le) p))).ne'
  have hin : Continuous fun k : ℝ => watched W N c p (max 0 k) :=
    continuous_const.div hD hD0
  have hthr : Continuous fun k : ℝ => through N E c k :=
    continuous_const.add (continuous_const.mul ((continuous_id.sub continuous_const).div_const _))
  have hg : Continuous fun k : ℝ =>
      if c ≤ k then through N E c k else watched W N c p (max 0 k) :=
    Continuous.if_le hthr hin continuous_const continuous_id (fun k hk => by
      rw [← hk, max_eq_right hc.le, through_knee, watched_knee W N p hc])
  refine hg.continuousOn.congr (fun k hk => ?_)
  have hk0 : 0 ≤ k := hk
  dsimp only
  unfold watch
  by_cases hkc : k < c
  · rw [ite_eq_left hkc, ite_eq_right (not_le.mpr hkc), max_eq_right hk0]
  · rw [ite_eq_right hkc, ite_eq_left (not_lt.mp hkc)]

/-- `maw.js`'s `fallWatch(well, age)`: `watch` at `plungeAt(age)`, the smoothstep of the share
of the plunge (from `a`, `MAW.plunge`, to `b`, `MAW.through`) gone. -/
noncomputable def fall (W N E c p a b age : ℝ) : ℝ :=
  watch W N E c p (Arrive.fadeIn (b - a) (age - a))

theorem fall_anti {W N E c p a b s t : ℝ} (hEN : E < N) (hN : 0 < N) (hNW : N < W)
    (hc : 0 < c) (hc1 : c < 1) (hp : 0 < p) (hab : a < b) (hst : s ≤ t) :
    fall W N E c p a b t ≤ fall W N E c p a b s :=
  watch_anti hEN hN hNW hc hc1 hp (Arrive.fadeIn_bounds _ _).1
    (Arrive.fadeIn_mono (sub_pos.mpr hab) (by linarith))

theorem fall_bounds {W N E c p a b age : ℝ} (hEN : E < N) (hN : 0 < N) (hNW : N < W)
    (hc : 0 < c) (hc1 : c < 1) (hp : 0 < p) :
    E ≤ fall W N E c p a b age ∧ fall W N E c p a b age ≤ W :=
  watch_bounds hEN hN hNW hc hc1 hp (Arrive.fadeIn_bounds _ _).1 (Arrive.fadeIn_bounds _ _).2

end

end Fall
