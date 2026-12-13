module

public import Proofs.Sky

/-!
# The sky as sharp as the pixels, proved

The band's noise baked only as fine as its cubes can hold and the rest added at the screen's
pixels (`docs/decisions/2026-12-09-the-sky-is-sharp-at-the-pixel.md`): `sky/fine.js`'s `fineCut`,
`sky/shaders.js`'s `fbmA` and `fbmB` (the octaves held, the rest at their mean), its look's
`fineShown` and the loop that adds the octaves the cubes couldn't hold, and its Catmull-Rom read
`cubeSharp`. Stated over the reals with their constants as variables, and proved:

* `held_texels`, `held_grows`, `held_coarser`: an octave `fineCut` holds has at least `CELL`
  texels a cell, a bigger face holds every octave a smaller one does, and an octave held means
  every coarser one is;
* `tail_mean`: the octaves not held, at value noise's mean of ½, weigh `a (1 − 2^(h − n))`,
  `fbmA`'s and `fbmB`'s closing term;
* `split_whole`: so the cube's held octaves, those means and the octaves the look adds are the
  whole fbm again, each shown whole at a gain of 1;
* `added_le`: whatever is shown of them and at whatever gain, the octaves added weigh no more
  than `gain` times those they stand for, so the detail never outweighs the bake;
* `shown_bounds`, `shown_none`, `shown_all`, `shown_anti`: an octave is shown between none and
  all of it, none where its cells are under `lo` pixels (so nothing shimmers), all from `hi`,
  and a finer octave never more than a coarser;
* `cr_sum`, `cr_mid_bounds`, `cr_ends_nonpos`, `den_eq`, `den_bounds`: the Catmull-Rom weights
  sum to one, and the five reads' weights (its corners dropped) sum to between 63/64 and 1, so
  `cubeSharp` is never divided by nothing.

GLSL's `clamp`, `smoothstep`'s cubic and `smoothstep` are this file's own `clamp01`, `ease` and
`smooth`, copies of `Sky`'s, whose bodies are their own file's.
-/

namespace Fine

public section

/-! ## GLSL's `smoothstep` -/

/-- `clamp(x, 0, 1)`, as `Sky.clamp01` is. -/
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

/-- `smoothstep(a, b, x)`, as `Sky.smooth` is. -/
noncomputable def smooth (a b x : ℝ) : ℝ := ease (clamp01 ((x - a) / (b - a)))

theorem smooth_bounds (a b x : ℝ) : 0 ≤ smooth a b x ∧ smooth a b x ≤ 1 :=
  ease_bounds (clamp01_nonneg _) (clamp01_le_one _)

theorem smooth_mono {a b x y : ℝ} (hab : a < b) (hxy : x ≤ y) :
    smooth a b x ≤ smooth a b y := by
  unfold smooth
  have hk : 0 < b - a := sub_pos.mpr hab
  have hq : (x - a) / (b - a) ≤ (y - a) / (b - a) :=
    div_le_div_of_nonneg_right (by linarith) hk.le
  exact ease_mono (clamp01_nonneg _) (clamp01_mono hq) (clamp01_le_one _)

/-! ## What a cube holds (`fineCut`) -/

/-- A face `size` texels across spans two units, so an octave of `c` cells a unit has
`size / 2 / c` texels a cell; `fineCut` holds it while `c ≤ size / 2 / cell`. -/
theorem held_texels {size c cell : ℝ} (hc : 0 < c) (hcell : 0 < cell)
    (h : c ≤ size / 2 / cell) : cell ≤ size / 2 / c := by
  rw [le_div_iff₀ hcell] at h
  rw [le_div_iff₀ hc]
  linarith [mul_comm c cell]

theorem held_grows {size size' c cell : ℝ} (hcell : 0 < cell) (hs : size ≤ size')
    (h : c ≤ size / 2 / cell) : c ≤ size' / 2 / cell := by
  rw [le_div_iff₀ hcell] at h ⊢
  linarith

/-- Octave `k` has `base · L^k` cells a unit (`L`, the lacunarity, 2.03). -/
theorem held_coarser {base L most : ℝ} {j k : ℕ} (hb : 0 ≤ base) (hL : 1 ≤ L) (hjk : j ≤ k)
    (h : base * L ^ k ≤ most) : base * L ^ j ≤ most :=
  le_trans (mul_le_mul_of_nonneg_left (pow_le_pow_right₀ hL hjk) hb) h

/-! ## The octaves split between the cube and the pixels (`fbmA`, `fbmB`, the look's loop) -/

/-- An fbm's weight for octave `k`: `a = ½`, halved each octave. -/
noncomputable def w (k : ℕ) : ℝ := (1 / 2) ^ (k + 1)

theorem w_nonneg (k : ℕ) : 0 ≤ w k := by
  unfold w
  positivity

/-- The `m` octaves from `h` on at their mean, ½: `fbmA`'s closing `a · (1 − exp2(h − n))`, with
`a = 2^−(h+1)` and `n = h + m`. -/
theorem tail_mean (h m : ℕ) :
    ∑ j ∈ Finset.range m, w (h + j) * (1 / 2) = (1 / 2) ^ (h + 1) * (1 - (1 / 2) ^ m) := by
  induction m with
  | zero => simp
  | succ m ih =>
    rw [Finset.sum_range_succ, ih]
    unfold w
    ring

/-- The whole fbm of `n` octaves, octave `k`'s noise `v k`. -/
noncomputable def fbm (v : ℕ → ℝ) (n : ℕ) : ℝ := ∑ k ∈ Finset.range n, w k * v k

/-- What a cube bakes holding `h` octaves of `h + m`: those, and the rest at their mean. -/
noncomputable def held (v : ℕ → ℝ) (h m : ℕ) : ℝ :=
  ∑ k ∈ Finset.range h, w k * v k + (1 / 2) ^ (h + 1) * (1 - (1 / 2) ^ m)

/-- What the look adds at the pixels: each octave not held, about its mean, `s k` of it shown
(`fineShown`), at `gain` (`FINE_EDGE` on a lane's, the dust's and a thread's, else 1). -/
noncomputable def added (v s : ℕ → ℝ) (gain : ℝ) (h m : ℕ) : ℝ :=
  ∑ j ∈ Finset.range m, w (h + j) * (v (h + j) - 1 / 2) * s (h + j) * gain

theorem split_whole (v : ℕ → ℝ) (h m : ℕ) :
    held v h m + added v (fun _ => 1) 1 h m = fbm v (h + m) := by
  simp only [held, added, fbm, mul_one]
  rw [← tail_mean h m, Finset.sum_range_add, add_assoc, ← Finset.sum_add_distrib]
  congr 1
  refine Finset.sum_congr rfl fun j _ => ?_
  ring

theorem added_le {v s : ℕ → ℝ} {gain : ℝ} (h m : ℕ) (hv : ∀ k, 0 ≤ v k ∧ v k ≤ 1)
    (hs : ∀ k, 0 ≤ s k ∧ s k ≤ 1) (hg : 0 ≤ gain) :
    |added v s gain h m| ≤ gain * ((1 / 2) ^ (h + 1) * (1 - (1 / 2) ^ m)) := by
  unfold added
  rw [← tail_mean h m, Finset.mul_sum]
  refine (Finset.abs_sum_le_sum_abs _ _).trans (Finset.sum_le_sum fun j _ => ?_)
  obtain ⟨v0, v1⟩ := hv (h + j)
  obtain ⟨s0, s1⟩ := hs (h + j)
  have hwg : 0 ≤ w (h + j) * gain := mul_nonneg (w_nonneg _) hg
  rw [abs_le]
  constructor
  · nlinarith [mul_nonneg hwg (sub_nonneg.mpr s1), mul_nonneg hwg (mul_nonneg s0 v0)]
  · nlinarith [mul_nonneg hwg (sub_nonneg.mpr s1),
      mul_nonneg hwg (mul_nonneg s0 (sub_nonneg.mpr v1))]

/-! ## How much of an octave the pixels show (`fineShown`) -/

/-- `fineShown(cells, px)`: `smoothstep(lo, hi, 1 / max(cells · px, ε))`, the pixels a cell
spans (`lo` 1.5, `hi` 3, `ε` 1e-6). -/
noncomputable def shown (lo hi ε cells px : ℝ) : ℝ := smooth lo hi (1 / max (cells * px) ε)

theorem shown_bounds (lo hi ε cells px : ℝ) :
    0 ≤ shown lo hi ε cells px ∧ shown lo hi ε cells px ≤ 1 :=
  smooth_bounds _ _ _

theorem shown_none {lo hi ε cells px : ℝ} (hlh : lo < hi)
    (h : 1 / max (cells * px) ε ≤ lo) : shown lo hi ε cells px = 0 := by
  unfold shown smooth
  have hk : 0 < hi - lo := sub_pos.mpr hlh
  have hq : (1 / max (cells * px) ε - lo) / (hi - lo) ≤ 0 :=
    div_nonpos_of_nonpos_of_nonneg (by linarith) hk.le
  have hc : clamp01 ((1 / max (cells * px) ε - lo) / (hi - lo)) = 0 := by
    unfold clamp01
    exact max_eq_left (le_trans (min_le_right _ _) hq)
  rw [hc]
  unfold ease
  ring

theorem shown_all {lo hi ε cells px : ℝ} (hlh : lo < hi)
    (h : hi ≤ 1 / max (cells * px) ε) : shown lo hi ε cells px = 1 := by
  unfold shown smooth
  have hk : 0 < hi - lo := sub_pos.mpr hlh
  have hq : 1 ≤ (1 / max (cells * px) ε - lo) / (hi - lo) := by
    rw [le_div_iff₀ hk]
    linarith
  have hc : clamp01 ((1 / max (cells * px) ε - lo) / (hi - lo)) = 1 := by
    unfold clamp01
    rw [min_eq_left hq]
    exact max_eq_right zero_le_one
  rw [hc]
  unfold ease
  ring

theorem shown_anti {lo hi ε c c' px : ℝ} (hlh : lo < hi) (hε : 0 < ε) (hpx : 0 ≤ px)
    (hc : c ≤ c') : shown lo hi ε c' px ≤ shown lo hi ε c px := by
  unfold shown
  apply smooth_mono hlh
  have h0 : 0 < max (c * px) ε := lt_of_lt_of_le hε (le_max_right _ _)
  have hm : max (c * px) ε ≤ max (c' * px) ε :=
    max_le_max (mul_le_mul_of_nonneg_right hc hpx) le_rfl
  exact one_div_le_one_div_of_le h0 hm

/-! ## The cubes read by Catmull-Rom (`cubeSharp`) -/

/-- The four Catmull-Rom weights at `f` (0 … 1) of the way between two texels, as `cubeSharp`
works them (`w0` … `w3`). -/
noncomputable def cr0 (f : ℝ) : ℝ := f * (-1 / 2 + f * (1 - 1 / 2 * f))

noncomputable def cr1 (f : ℝ) : ℝ := 1 + f * f * (-5 / 2 + 3 / 2 * f)

noncomputable def cr2 (f : ℝ) : ℝ := f * (1 / 2 + f * (2 - 3 / 2 * f))

noncomputable def cr3 (f : ℝ) : ℝ := f * f * (-1 / 2 + 1 / 2 * f)

theorem cr_sum (f : ℝ) : cr0 f + cr1 f + cr2 f + cr3 f = 1 := by
  unfold cr0 cr1 cr2 cr3
  ring

/-- The middle pair, read in one bilinear tap (`w12`), is 1 to 9/8 of a texel's weight. -/
theorem cr_mid_bounds {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) :
    1 ≤ cr1 f + cr2 f ∧ cr1 f + cr2 f ≤ 9 / 8 := by
  have e : cr1 f + cr2 f = 1 + f * (1 - f) / 2 := by
    unfold cr1 cr2
    ring
  rw [e]
  constructor
  · nlinarith [mul_nonneg h0 (sub_nonneg.mpr h1)]
  · nlinarith [sq_nonneg (f - 1 / 2)]

/-- The outer two take away (their reads are the cubic's overshoot). -/
theorem cr_ends_nonpos {f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) : cr0 f ≤ 0 ∧ cr3 f ≤ 0 := by
  have e0 : cr0 f = -(f * (1 - f) ^ 2) / 2 := by
    unfold cr0
    ring
  have e3 : cr3 f = -(f * f * (1 - f)) / 2 := by
    unfold cr3
    ring
  rw [e0, e3]
  constructor
  · have : 0 ≤ f * (1 - f) ^ 2 := mul_nonneg h0 (sq_nonneg _)
    linarith
  · have : 0 ≤ f * f * (1 - f) := mul_nonneg (mul_nonneg h0 h0) (sub_nonneg.mpr h1)
    linarith

/-- The five reads' weights, `k0 + … + k4`, at `x` and `y` across and up a face's texels: the
middle pair along each way, each way's outer two with the other's middle pair, the corners
dropped. -/
noncomputable def den (x y : ℝ) : ℝ :=
  (cr1 x + cr2 x) * cr0 y + cr0 x * (cr1 y + cr2 y) + (cr1 x + cr2 x) * (cr1 y + cr2 y) +
    cr3 x * (cr1 y + cr2 y) + (cr1 x + cr2 x) * cr3 y

theorem den_eq (x y : ℝ) : den x y = 1 - (1 - (cr1 x + cr2 x)) * (1 - (cr1 y + cr2 y)) := by
  unfold den cr0 cr1 cr2 cr3
  ring

theorem den_bounds {x y : ℝ} (hx0 : 0 ≤ x) (hx1 : x ≤ 1) (hy0 : 0 ≤ y) (hy1 : y ≤ 1) :
    63 / 64 ≤ den x y ∧ den x y ≤ 1 := by
  obtain ⟨a0, a1⟩ := cr_mid_bounds hx0 hx1
  obtain ⟨b0, b1⟩ := cr_mid_bounds hy0 hy1
  rw [den_eq]
  have ha : 0 ≤ cr1 x + cr2 x - 1 := by linarith
  have hb : 0 ≤ cr1 y + cr2 y - 1 := by linarith
  have hab : 0 ≤ (cr1 x + cr2 x - 1) * (cr1 y + cr2 y - 1) := mul_nonneg ha hb
  have hab' : (cr1 x + cr2 x - 1) * (cr1 y + cr2 y - 1) ≤ 1 / 64 := by
    nlinarith [mul_nonneg (by linarith : (0 : ℝ) ≤ 9 / 8 - (cr1 x + cr2 x)) hb]
  constructor <;> nlinarith

end

end Fine
