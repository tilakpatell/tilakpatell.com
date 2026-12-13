module

public import Mathlib

/-!
# The broom’s way down, proved

`src/components/hogwarts/rules/flight.js` brings a broom down: C sinks it at `sink`, C with Shift
plunges it at `plunge`, and near the floor the charm cushions either, so a sink held all the way
down touches at `soft`; a sink low with W let go flares off the broom’s way. Stated over the reals,
the constants as variables, and proved:

* `cushion_at`, `cushion_ge`, `cushion_mono`, `cushion_lip`: `cushionOf(g)`, `soft + k · max 0
  (g − clear)`, is `soft` at the clearance and under it, never less than `soft`, grows with the
  height, and changes by at most `k` for each metre;
* `tracks`: sinking at any speed up to `top` for a time `dt`, the cushion asks the broom to slow by
  at most `a · dt` when `k · top ≤ a`: with the site’s numbers (`cushion · plunge` is 8.4 under
  `vAccel`’s 9) the broom keeps to it, never overruns it;
* `ask_le`, `ask_ge`, `ask_cushioned`: `sinkFor` for C held at `v` (in [−1, 0]) asks a sink, never
  quicker than its `top`, never quicker than the cushion;
* `ask_touch`, `touch_safe`: at the clearance a sink held all the way is exactly `soft`, and with
  `soft < slam` a sink never touches as a slam;
* `flare_mem`, `flare_stops`: the flare’s step (`toward(spd, 0, f · dt)` for a way `spd ≥ 0`) leaves
  a way between nothing and what it was, and enough of them stop it.
-/

namespace Broom

public section

/-- `flight.js`’s `cushionOf(gap)`: `soft` at the clearance, `k` quicker for each metre over it. -/
noncomputable def cushion (soft k clear g : ℝ) : ℝ := soft + k * max 0 (g - clear)

theorem cushion_at {soft k clear g : ℝ} (h : g ≤ clear) : cushion soft k clear g = soft := by
  unfold cushion
  rw [max_eq_left (by linarith)]
  ring

theorem cushion_ge {soft k clear : ℝ} (hk : 0 ≤ k) (g : ℝ) : soft ≤ cushion soft k clear g := by
  unfold cushion
  have : 0 ≤ k * max 0 (g - clear) := mul_nonneg hk (le_max_left _ _)
  linarith

theorem cushion_mono {soft k clear g₁ g₂ : ℝ} (hk : 0 ≤ k) (h : g₁ ≤ g₂) :
    cushion soft k clear g₁ ≤ cushion soft k clear g₂ := by
  unfold cushion
  have : max 0 (g₁ - clear) ≤ max 0 (g₂ - clear) := max_le_max le_rfl (by linarith)
  nlinarith

/-- The cushion changes by at most `k` for each metre. -/
theorem cushion_lip {soft k clear g₁ g₂ : ℝ} (hk : 0 ≤ k) :
    |cushion soft k clear g₁ - cushion soft k clear g₂| ≤ k * |g₁ - g₂| := by
  unfold cushion
  have hm : |max 0 (g₁ - clear) - max 0 (g₂ - clear)| ≤ |g₁ - g₂| := by
    have := abs_max_sub_max_le_max 0 (g₁ - clear) 0 (g₂ - clear)
    simp only [sub_self, abs_zero] at this
    calc |max 0 (g₁ - clear) - max 0 (g₂ - clear)| ≤ max 0 |g₁ - clear - (g₂ - clear)| := this
      _ = |g₁ - g₂| := by rw [max_eq_right (abs_nonneg _)]; ring_nf
  have e : soft + k * max 0 (g₁ - clear) - (soft + k * max 0 (g₂ - clear)) =
      k * (max 0 (g₁ - clear) - max 0 (g₂ - clear)) := by ring
  rw [e, abs_mul, abs_of_nonneg hk]
  exact mul_le_mul_of_nonneg_left hm hk

/-- Sinking at `v ≤ top` for `dt`, the cushion falls by at most `a · dt` when `k · top ≤ a`: the
broom, which can slow its sink by `a` a second, keeps to it. -/
theorem tracks {soft k clear g v top a dt : ℝ} (hk : 0 ≤ k) (hv : 0 ≤ v) (hvt : v ≤ top)
    (hdt : 0 ≤ dt) (ha : k * top ≤ a) :
    cushion soft k clear g - cushion soft k clear (g - v * dt) ≤ a * dt := by
  have h1 := cushion_lip (soft := soft) (clear := clear) (g₁ := g) (g₂ := g - v * dt) hk
  have h2 : |g - (g - v * dt)| = v * dt := by
    rw [show g - (g - v * dt) = v * dt by ring, abs_of_nonneg (mul_nonneg hv hdt)]
  rw [h2] at h1
  have h3 : k * (v * dt) ≤ a * dt := by
    have : k * v ≤ a := le_trans (mul_le_mul_of_nonneg_left hvt hk) ha
    nlinarith
  linarith [le_abs_self (cushion soft k clear g - cushion soft k clear (g - v * dt))]

/-- `flight.js`’s `sinkFor(v, boost, gap)` with C held at `v < 0`: `top` is `sink`, or `plunge`
with Shift, and the cushion caps it. -/
noncomputable def ask (soft k clear top v g : ℝ) : ℝ := max (v * top) (-cushion soft k clear g)

theorem ask_le {soft k clear top v g : ℝ} (hs : 0 ≤ soft) (hk : 0 ≤ k) (ht : 0 ≤ top)
    (hv : v ≤ 0) : ask soft k clear top v g ≤ 0 := by
  unfold ask
  have := cushion_ge (soft := soft) (clear := clear) hk g
  exact max_le (mul_nonpos_of_nonpos_of_nonneg hv ht) (by linarith)

theorem ask_ge {soft k clear top v g : ℝ} (ht : 0 ≤ top) (hv : -1 ≤ v) :
    -top ≤ ask soft k clear top v g := by
  unfold ask
  exact le_trans (by nlinarith) (le_max_left _ _)

theorem ask_cushioned (soft k clear top v g : ℝ) :
    -cushion soft k clear g ≤ ask soft k clear top v g :=
  le_max_right _ _

/-- At the clearance, C held all the way (`v · top ≤ −soft`) asks exactly `soft`. -/
theorem ask_touch {soft k clear top v g : ℝ} (hg : g ≤ clear) (hv : v * top ≤ -soft) :
    ask soft k clear top v g = -soft := by
  unfold ask
  rw [cushion_at hg, max_eq_right hv]

/-- With `soft < slam`, a sink at the clearance is never a slam. -/
theorem touch_safe {soft k clear top v g slam : ℝ} (hg : g ≤ clear) (hs : soft < slam) :
    -slam < ask soft k clear top v g := by
  have := ask_cushioned soft k clear top v g
  rw [cushion_at hg] at this
  linarith

/-- The flare’s step: `toward(spd, 0, f · dt)` for a way `spd ≥ 0`. -/
noncomputable def flare (spd f dt : ℝ) : ℝ := max 0 (spd - f * dt)

theorem flare_mem {spd f dt : ℝ} (hs : 0 ≤ spd) (hf : 0 ≤ f) (hdt : 0 ≤ dt) :
    0 ≤ flare spd f dt ∧ flare spd f dt ≤ spd := by
  unfold flare
  exact ⟨le_max_left _ _, max_le hs (by nlinarith)⟩

/-- Steps adding up to `spd / f` of flaring and more stop it. -/
theorem flare_stops {spd f dt : ℝ} (h : spd ≤ f * dt) : flare spd f dt = 0 := by
  unfold flare
  exact max_eq_left (by linarith)

end

end Broom
