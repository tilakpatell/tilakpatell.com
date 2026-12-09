module

public import Proofs.Sky

/-!
# Coming into sight and going, proved

The owner's rule, nothing pops in (`docs/decisions/2026-12-09-ships-drop-in-out-of-hyperspace.md`):
a ship that comes in where you can see it drops out of hyperspace, one that leaves jumps away, and
everything else fades in. `src/components/universe/arrive.js`'s rules, stated over the reals with
their constants as variables (`HYPER`'s `time`, `out`, `stretch`, `from`, `ahead`, `thin` and
`flash`), and proved:

* `fadeIn_bounds`, `fadeIn_start`, `fadeIn_done`, `fadeIn_mono`, `fadeIn_continuous`: a fade
  lies in [0, 1], starts at nothing, ends whole, never falls back and never jumps;
* `late_bounds`, `late_start`, `late_done`, `late_anti`, `late_step`: how much of a drop out of
  hyperspace is still to come, `(1 − t)³`, lies in [0, 1], is all of it at the start, none at
  the end, only ever less, and a frame of `dt` takes no more than `3 dt / time` of it;
* `in_bounds`: dropping in, the ship is drawn between `thin` and whole across, between whole and
  `stretch` long, no further back than `from` lengths and its flash no brighter than `flash`;
* `in_start`, `in_lands`: it starts thin, long, back and flashing, and lands as itself, so the
  plain draw that takes over (`npcs.js`, `hunters.js`, once `k` is 1) is the same picture;
* `gone_bounds`, `out_start`, `out_done`, `gone_mono`: jumping away starts from the ship as it
  is, so leaving never pops either, and is gone (`gone`) once its time is up.

`arrive.js`'s `unit` is `Math.min(1, Math.max(0, v))`, `clamp01` here, and the fade's cubic is
GLSL's `smoothstep`'s, `ease`: this file's own copies of `Sky.clamp01` and `Sky.ease`, whose
bodies are their own file's.
-/

namespace Arrive

public section

/-! ## A fade (`fadeIn`, `fadeOut`) -/

/-- `arrive.js`'s `unit(v)`, `Math.min(1, Math.max(0, v))`, as `Sky.clamp01` is. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

/-- The cubic of `smoothstep`, on t already clamped to [0, 1], as `Sky.ease` is. -/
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

/-- `fadeIn(age, time)` for `time > 0`: GLSL's smoothstep of the share of `time` gone. -/
noncomputable def fadeIn (time age : ℝ) : ℝ := ease (clamp01 (age / time))

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h]
  exact max_eq_right zero_le_one

theorem clamp01_zero : clamp01 0 = 0 := by
  unfold clamp01
  rw [min_eq_right zero_le_one]
  exact max_self 0

theorem clamp01_continuous : Continuous clamp01 :=
  continuous_const.max (continuous_const.min continuous_id)

theorem ease_continuous : Continuous ease := by
  unfold ease
  fun_prop

theorem fadeIn_bounds (time age : ℝ) : 0 ≤ fadeIn time age ∧ fadeIn time age ≤ 1 :=
  ease_bounds (clamp01_nonneg _) (clamp01_le_one _)

theorem fadeIn_start (time : ℝ) : fadeIn time 0 = 0 := by
  unfold fadeIn
  rw [zero_div, clamp01_zero]
  unfold ease
  ring

theorem fadeIn_done {time age : ℝ} (ht : 0 < time) (h : time ≤ age) : fadeIn time age = 1 := by
  unfold fadeIn
  rw [clamp01_of_one_le ((one_le_div ht).mpr h)]
  unfold ease
  ring

theorem share_mono {time a b : ℝ} (ht : 0 < time) (h : a ≤ b) : a / time ≤ b / time := by
  rw [div_eq_mul_inv, div_eq_mul_inv]
  exact mul_le_mul_of_nonneg_right h (inv_nonneg.mpr ht.le)

theorem fadeIn_mono {time a b : ℝ} (ht : 0 < time) (h : a ≤ b) :
    fadeIn time a ≤ fadeIn time b :=
  ease_mono (clamp01_nonneg _) (clamp01_mono (share_mono ht h)) (clamp01_le_one _)

theorem fadeIn_continuous (time : ℝ) : Continuous (fadeIn time) :=
  ease_continuous.comp (clamp01_continuous.comp (continuous_id.div_const time))

/-- `fadeOut(age, time)`: `1 − fadeIn`. -/
noncomputable def fadeOut (time age : ℝ) : ℝ := 1 - fadeIn time age

theorem fadeOut_bounds (time age : ℝ) : 0 ≤ fadeOut time age ∧ fadeOut time age ≤ 1 := by
  unfold fadeOut
  have := fadeIn_bounds time age
  constructor <;> linarith [this.1, this.2]

/-! ## Out of hyperspace (`hyperIn`) -/

theorem cubed_bounds {x : ℝ} (h0 : 0 ≤ x) (h1 : x ≤ 1) : 0 ≤ x ^ 3 ∧ x ^ 3 ≤ 1 := by
  refine ⟨pow_nonneg h0 3, ?_⟩
  nlinarith [mul_nonneg h0 (sub_nonneg.mpr h1), mul_nonneg (mul_nonneg h0 h0) (sub_nonneg.mpr h1)]

theorem cubed_mono {x y : ℝ} (h0 : 0 ≤ x) (h : x ≤ y) : x ^ 3 ≤ y ^ 3 := by
  have hy : 0 ≤ y := le_trans h0 h
  nlinarith [mul_nonneg (sub_nonneg.mpr h)
    (add_nonneg (add_nonneg (mul_nonneg hy hy) (mul_nonneg h0 hy)) (mul_nonneg h0 h0))]

/-- On [0, 1] a cube moves no more than three times as far as what it is of. -/
theorem cubed_step {x y : ℝ} (hx0 : 0 ≤ x) (hx1 : x ≤ 1) (hy0 : 0 ≤ y) (hy1 : y ≤ 1) :
    |x ^ 3 - y ^ 3| ≤ 3 * |x - y| := by
  have e : x ^ 3 - y ^ 3 = (x - y) * (x * x + x * y + y * y) := by ring
  have hs0 : 0 ≤ x * x + x * y + y * y :=
    add_nonneg (add_nonneg (mul_nonneg hx0 hx0) (mul_nonneg hx0 hy0)) (mul_nonneg hy0 hy0)
  have hs1 : x * x + x * y + y * y ≤ 3 := by
    nlinarith [mul_nonneg hx0 (sub_nonneg.mpr hx1), mul_nonneg hy0 (sub_nonneg.mpr hx1),
      mul_nonneg hy0 (sub_nonneg.mpr hy1)]
  rw [e, abs_mul, abs_of_nonneg hs0]
  nlinarith [mul_nonneg (sub_nonneg.mpr hs1) (abs_nonneg (x - y))]

theorem clamp01_step (a b : ℝ) : |clamp01 a - clamp01 b| ≤ |a - b| := by
  unfold clamp01
  rw [abs_le]
  have h1 := le_abs_self (a - b)
  have h2 := neg_abs_le (a - b)
  constructor <;> simp only [min_def, max_def] <;> split_ifs <;> linarith

/-- How much of the drop out of hyperspace is still to come, `age` seconds into it: `(1 − t)³`,
`t` the share of `time` gone (`hyperIn`'s `late`). -/
noncomputable def late (time age : ℝ) : ℝ := (1 - clamp01 (age / time)) ^ 3

theorem late_bounds (time age : ℝ) : 0 ≤ late time age ∧ late time age ≤ 1 :=
  cubed_bounds (by linarith [clamp01_le_one (age / time)])
    (by linarith [clamp01_nonneg (age / time)])

theorem late_start (time : ℝ) : late time 0 = 1 := by
  unfold late
  rw [zero_div, clamp01_zero]
  ring

theorem late_done {time age : ℝ} (ht : 0 < time) (h : time ≤ age) : late time age = 0 := by
  unfold late
  rw [clamp01_of_one_le ((one_le_div ht).mpr h)]
  ring

theorem late_anti {time a b : ℝ} (ht : 0 < time) (h : a ≤ b) : late time b ≤ late time a :=
  cubed_mono (by linarith [clamp01_le_one (b / time)])
    (by linarith [clamp01_mono (share_mono ht h)])

theorem late_step {time a b : ℝ} (ht : 0 < time) :
    |late time a - late time b| ≤ 3 * |a - b| / time := by
  unfold late
  have ha0 := clamp01_nonneg (a / time)
  have ha1 := clamp01_le_one (a / time)
  have hb0 := clamp01_nonneg (b / time)
  have hb1 := clamp01_le_one (b / time)
  have hc := cubed_step (x := 1 - clamp01 (a / time)) (y := 1 - clamp01 (b / time))
    (by linarith) (by linarith) (by linarith) (by linarith)
  have hd : |(1 - clamp01 (a / time)) - (1 - clamp01 (b / time))| ≤ |a - b| / time := by
    have e : (1 - clamp01 (a / time)) - (1 - clamp01 (b / time)) =
        -(clamp01 (a / time) - clamp01 (b / time)) := by ring
    rw [e, abs_neg]
    refine (clamp01_step _ _).trans (le_of_eq ?_)
    rw [← sub_div, abs_div, abs_of_pos ht]
  calc |(1 - clamp01 (a / time)) ^ 3 - (1 - clamp01 (b / time)) ^ 3|
      ≤ 3 * |(1 - clamp01 (a / time)) - (1 - clamp01 (b / time))| := hc
    _ ≤ 3 * (|a - b| / time) := by linarith
    _ = 3 * |a - b| / time := by ring

/-- How far in, `1 − late`. -/
noncomputable def inK (time age : ℝ) : ℝ := 1 - late time age

/-- How wide it's drawn, `thin` to whole. -/
noncomputable def inWidth (thin time age : ℝ) : ℝ := thin + (1 - thin) * inK time age

/-- How long it's drawn, `stretch` to whole. -/
noncomputable def inLength (stretch time age : ℝ) : ℝ := 1 + (stretch - 1) * late time age

/-- How many of its lengths it's drawn behind its place, `late² · from`. -/
noncomputable def inBack (far time age : ℝ) : ℝ := late time age ^ 2 * far

/-- How bright its flash, `late · flash`. -/
noncomputable def inFlash (flash time age : ℝ) : ℝ := late time age * flash

theorem in_bounds {thin stretch far flash time age : ℝ} (h1 : thin ≤ 1)
    (hs : 1 ≤ stretch) (hf : 0 ≤ far) (hl : 0 ≤ flash) :
    (thin ≤ inWidth thin time age ∧ inWidth thin time age ≤ 1) ∧
    (1 ≤ inLength stretch time age ∧ inLength stretch time age ≤ stretch) ∧
    (0 ≤ inBack far time age ∧ inBack far time age ≤ far) ∧
    (0 ≤ inFlash flash time age ∧ inFlash flash time age ≤ flash) := by
  obtain ⟨l0, l1⟩ := late_bounds time age
  unfold inWidth inK inLength inBack inFlash
  have hsq0 : 0 ≤ late time age ^ 2 := sq_nonneg _
  have hsq1 : late time age ^ 2 ≤ 1 := by nlinarith
  refine ⟨⟨?_, ?_⟩, ⟨?_, ?_⟩, ⟨?_, ?_⟩, ⟨?_, ?_⟩⟩
  · nlinarith [mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr l1)]
  · nlinarith [mul_nonneg (sub_nonneg.mpr h1) l0]
  · nlinarith [mul_nonneg (sub_nonneg.mpr hs) l0]
  · nlinarith [mul_nonneg (sub_nonneg.mpr hs) (sub_nonneg.mpr l1)]
  · exact mul_nonneg hsq0 hf
  · nlinarith [mul_nonneg (sub_nonneg.mpr hsq1) hf]
  · exact mul_nonneg l0 hl
  · nlinarith [mul_nonneg (sub_nonneg.mpr l1) hl]

theorem in_start (thin stretch far flash time : ℝ) :
    inWidth thin time 0 = thin ∧ inLength stretch time 0 = stretch ∧ inBack far time 0 = far ∧
    inFlash flash time 0 = flash := by
  unfold inWidth inK inLength inBack inFlash
  rw [late_start]
  refine ⟨?_, ?_, ?_, ?_⟩ <;> ring

theorem in_lands {thin stretch far flash time age : ℝ} (ht : 0 < time) (h : time ≤ age) :
    inK time age = 1 ∧ inWidth thin time age = 1 ∧ inLength stretch time age = 1 ∧
    inBack far time age = 0 ∧ inFlash flash time age = 0 := by
  unfold inWidth inK inLength inBack inFlash
  rw [late_done ht h]
  refine ⟨?_, ?_, ?_, ?_, ?_⟩ <;> ring

/-! ## Into hyperspace (`hyperOut`) -/

/-- How much of the jump away has gone, `age` seconds into it: `t³` (`hyperOut`'s `gone`). -/
noncomputable def gone (time age : ℝ) : ℝ := clamp01 (age / time) ^ 3

theorem gone_bounds (time age : ℝ) : 0 ≤ gone time age ∧ gone time age ≤ 1 :=
  cubed_bounds (clamp01_nonneg _) (clamp01_le_one _)

theorem gone_mono {time a b : ℝ} (ht : 0 < time) (h : a ≤ b) : gone time a ≤ gone time b :=
  cubed_mono (clamp01_nonneg _) (clamp01_mono (share_mono ht h))

/-- Drawn `1 − (1 − thin) gone` across, `1 + (stretch − 1) gone` long and `gone² · ahead` of its
lengths ahead along its way, its flash `gone · flash`. -/
noncomputable def outWidth (thin time age : ℝ) : ℝ := 1 - (1 - thin) * gone time age

noncomputable def outLength (stretch time age : ℝ) : ℝ := 1 + (stretch - 1) * gone time age

noncomputable def outAhead (ahead time age : ℝ) : ℝ := gone time age ^ 2 * ahead

noncomputable def outFlash (flash time age : ℝ) : ℝ := gone time age * flash

theorem gone_start (time : ℝ) : gone time 0 = 0 := by
  unfold gone
  rw [zero_div, clamp01_zero]
  ring

theorem out_start (thin stretch ahead flash time : ℝ) :
    outWidth thin time 0 = 1 ∧ outLength stretch time 0 = 1 ∧ outAhead ahead time 0 = 0 ∧
    outFlash flash time 0 = 0 := by
  unfold outWidth outLength outAhead outFlash
  rw [gone_start]
  refine ⟨?_, ?_, ?_, ?_⟩ <;> ring

theorem out_done {thin stretch ahead flash time age : ℝ} (ht : 0 < time) (h : time ≤ age) :
    outWidth thin time age = thin ∧ outLength stretch time age = stretch ∧
    outAhead ahead time age = ahead ∧ outFlash flash time age = flash := by
  have hg : gone time age = 1 := by
    unfold gone
    rw [clamp01_of_one_le ((one_le_div ht).mpr h)]
    ring
  unfold outWidth outLength outAhead outFlash
  rw [hg]
  refine ⟨?_, ?_, ?_, ?_⟩ <;> ring

end

end Arrive
