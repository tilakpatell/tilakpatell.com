module

public import Mathlib

/-!
# A star's glare in the dust, proved

The light shafts on the universe map: `src/lib/three/light/shafts.js` (the pass and its rules) and
`src/components/universe/dustLight.js` (how much dust is round the eye, and how strong the shafts
are). A pixel's shaft is `seen · through` (`seen · rim` on the sky and the star's own disc), and
the scene adds it by the star's colour times a gain. Over the reals, with the constants as
variables:

* `seenShare_nonneg`, `seenShare_le_one`, `seenShare_all`, `seenShare_none`, `seenShare_mono`: how
  much of the star a pixel's reads see (`seenOf`, the shader's loop: reads `c i` weighed `w i`,
  `decay ^ i`, each more than nothing by `weight_pos`) is a share, all of it with every read on
  the seen disc, none with none, and one more read hidden never raises it;
* `through_zero`, `through_nonneg`, `through_lt_one`, `through_mono`: the dust looked through
  (`throughAt`, `1 − e^(−d / depth)`) is none at the eye, never whole, and only grows with the way;
* `shaft_nonneg`, `shaft_le`: so a pixel's shaft is never under nothing nor over the dust it is
  seen through: a hull at arm's length takes next to none, whatever is read;
* `smooth_mem`, `rim_mem`, `rim_none`, `rim_limb`: the share kept on the star's own disc (`rimAt`)
  is a share, none inside `lo` of its radius and whole from the limb out;
* `frameFade_mem`, `frameFade_on`, `frameFade_gone`: how much is left as the star
  leaves the frame (`frameFade`) is a share, whole while its rim is on the frame and none once the
  rim is `off` past the edge;
* `medium_ge`, `medium_le_one`, `medium_mono`: the dust round the eye (`mediumAt`) lies between
  open space's trace and one, and only grows with the dust of a belt or a cloud;
* `gain_mem`: the gain (`gainOf`), a product of three shares, is a share;
* `ease_step`, `ease_up`, `ease_down`: the gain eased (`createDustLight`'s `update`) moves no more
  than its step and never past where it is wanted.
-/

namespace Shafts

public section

/-- GLSL's `clamp(x, 0, 1)`. -/
noncomputable def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max le_rfl (min_le_min le_rfl h)

theorem clamp01_of_nonpos {x : ℝ} (h : x ≤ 0) : clamp01 x = 0 := by
  unfold clamp01
  rw [min_eq_right (h.trans zero_le_one), max_eq_left h]

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h, max_eq_right zero_le_one]

/-- A read's weight, `decay ^ i`, is more than nothing. -/
theorem weight_pos {decay : ℝ} (h : 0 < decay) (i : ℕ) : 0 < decay ^ i := pow_pos h i

/-- How much of the star a pixel's reads see: `n` reads `c i`, each weighed `w i`. -/
noncomputable def seenShare (n : ℕ) (w c : ℕ → ℝ) : ℝ :=
  (∑ i ∈ Finset.range n, w i * c i) / ∑ i ∈ Finset.range n, w i

theorem seenShare_nonneg {n : ℕ} {w c : ℕ → ℝ} (hw : ∀ i, 0 ≤ w i) (hc : ∀ i, 0 ≤ c i) :
    0 ≤ seenShare n w c := by
  unfold seenShare
  exact div_nonneg (Finset.sum_nonneg fun i _ => mul_nonneg (hw i) (hc i))
    (Finset.sum_nonneg fun i _ => hw i)

theorem seenShare_le_one {n : ℕ} {w c : ℕ → ℝ} (hw : ∀ i, 0 ≤ w i) (hc : ∀ i, c i ≤ 1) :
    seenShare n w c ≤ 1 := by
  unfold seenShare
  have hs : ∑ i ∈ Finset.range n, w i * c i ≤ ∑ i ∈ Finset.range n, w i :=
    Finset.sum_le_sum fun i _ => mul_le_of_le_one_right (hw i) (hc i)
  exact div_le_one_of_le₀ hs (Finset.sum_nonneg fun i _ => hw i)

theorem seenShare_all {n : ℕ} {w : ℕ → ℝ} (hpos : 0 < ∑ i ∈ Finset.range n, w i) :
    seenShare n w (fun _ => 1) = 1 := by
  unfold seenShare
  simp only [mul_one]
  exact div_self hpos.ne'

theorem seenShare_none {n : ℕ} {w : ℕ → ℝ} : seenShare n w (fun _ => 0) = 0 := by
  unfold seenShare
  simp

theorem seenShare_mono {n : ℕ} {w c c' : ℕ → ℝ} (hw : ∀ i, 0 ≤ w i) (h : ∀ i, c i ≤ c' i) :
    seenShare n w c ≤ seenShare n w c' := by
  unfold seenShare
  exact div_le_div_of_nonneg_right
    (Finset.sum_le_sum fun i _ => mul_le_mul_of_nonneg_left (h i) (hw i))
    (Finset.sum_nonneg fun i _ => hw i)

/-- The dust looked through to a thing `d` off. -/
noncomputable def through (d depth : ℝ) : ℝ := 1 - Real.exp (-(d / depth))

theorem through_zero (depth : ℝ) : through 0 depth = 0 := by
  simp [through]

theorem through_nonneg {d depth : ℝ} (hd : 0 ≤ d) (hp : 0 < depth) : 0 ≤ through d depth := by
  unfold through
  have h0 : 0 ≤ d / depth := div_nonneg hd hp.le
  have : Real.exp (-(d / depth)) ≤ 1 := Real.exp_le_one_iff.2 (by linarith)
  linarith

theorem through_lt_one (d depth : ℝ) : through d depth < 1 := by
  unfold through
  have := Real.exp_pos (-(d / depth))
  linarith

theorem through_mono {d₁ d₂ depth : ℝ} (hp : 0 < depth) (h : d₁ ≤ d₂) :
    through d₁ depth ≤ through d₂ depth := by
  unfold through
  have : Real.exp (-(d₂ / depth)) ≤ Real.exp (-(d₁ / depth)) :=
    Real.exp_le_exp.2 (neg_le_neg (div_le_div_of_nonneg_right h hp.le))
  linarith

/-- A pixel's shaft, what its reads see times the dust it is seen through, is never under
nothing. -/
theorem shaft_nonneg {c t : ℝ} (hc : 0 ≤ c) (ht : 0 ≤ t) : 0 ≤ c * t := mul_nonneg hc ht

/-- Nor over the dust it is seen through. -/
theorem shaft_le {c t : ℝ} (hc : c ≤ 1) (ht : 0 ≤ t) : c * t ≤ t :=
  mul_le_of_le_one_left ht hc

/-- GLSL's `smoothstep(0, 1, t)`. -/
noncomputable def smooth (t : ℝ) : ℝ := clamp01 t ^ 2 * (3 - 2 * clamp01 t)

theorem smooth_mem (t : ℝ) : 0 ≤ smooth t ∧ smooth t ≤ 1 := by
  unfold smooth
  have h0 := clamp01_nonneg t
  have h1 := clamp01_le_one t
  constructor
  · exact mul_nonneg (sq_nonneg _) (by linarith)
  · nlinarith [mul_nonneg (mul_nonneg (sub_nonneg.2 h1) (sub_nonneg.2 h1))
      (by linarith : (0 : ℝ) ≤ 1 + 2 * clamp01 t)]

/-- The share kept on the star's own disc, `r` of its radius from its middle: none inside `lo`. -/
noncomputable def rim (r lo : ℝ) : ℝ := smooth ((r - lo) / (1 - lo))

theorem rim_mem (r lo : ℝ) : 0 ≤ rim r lo ∧ rim r lo ≤ 1 := smooth_mem _

theorem rim_none {r lo : ℝ} (hl : lo < 1) (h : r ≤ lo) : rim r lo = 0 := by
  unfold rim smooth
  rw [clamp01_of_nonpos (div_nonpos_of_nonpos_of_nonneg (by linarith) (by linarith))]
  norm_num

theorem rim_limb {r lo : ℝ} (hl : lo < 1) (h : 1 ≤ r) : rim r lo = 1 := by
  unfold rim smooth
  rw [clamp01_of_one_le ((one_le_div (by linarith)).2 (by linarith))]
  norm_num

/-- How much is left with the star's rim `out` past the frame's edge, gone by `off`. -/
noncomputable def frameFade (out off : ℝ) : ℝ := 1 - smooth (out / off)

theorem frameFade_mem (out off : ℝ) : 0 ≤ frameFade out off ∧ frameFade out off ≤ 1 := by
  unfold frameFade
  have h := smooth_mem (out / off)
  constructor <;> linarith [h.1, h.2]

theorem frameFade_on {out off : ℝ} (ho : 0 < off) (h : out ≤ 0) : frameFade out off = 1 := by
  unfold frameFade smooth
  rw [clamp01_of_nonpos (div_nonpos_of_nonpos_of_nonneg h ho.le)]
  norm_num

theorem frameFade_gone {out off : ℝ} (ho : 0 < off) (h : off ≤ out) : frameFade out off = 0 := by
  unfold frameFade smooth
  rw [clamp01_of_one_le ((one_le_div ho).2 h)]
  norm_num

/-- The dust round the eye: open space's trace `base`, up to one by a belt's or a cloud's `dust`. -/
def medium (base dust : ℝ) : ℝ := base + (1 - base) * dust

theorem medium_ge {base dust : ℝ} (hb : base ≤ 1) (hd : 0 ≤ dust) : base ≤ medium base dust := by
  unfold medium
  nlinarith [mul_nonneg (sub_nonneg.2 hb) hd]

theorem medium_le_one {base dust : ℝ} (hb : base ≤ 1) (hd : dust ≤ 1) :
    medium base dust ≤ 1 := by
  unfold medium
  nlinarith [mul_nonneg (sub_nonneg.2 hb) (sub_nonneg.2 hd)]

theorem medium_mono {base d₁ d₂ : ℝ} (hb : base ≤ 1) (h : d₁ ≤ d₂) :
    medium base d₁ ≤ medium base d₂ := by
  unfold medium
  nlinarith [mul_nonneg (sub_nonneg.2 hb) (sub_nonneg.2 h)]

/-- The gain: the dust, the star's share of the frame and its light's share, each a share. -/
theorem gain_mem {m f s : ℝ} (hm0 : 0 ≤ m) (hm : m ≤ 1) (hf0 : 0 ≤ f) (hf : f ≤ 1)
    (hs0 : 0 ≤ s) (hs : s ≤ 1) : 0 ≤ m * f * s ∧ m * f * s ≤ 1 := by
  refine ⟨mul_nonneg (mul_nonneg hm0 hf0) hs0, ?_⟩
  have h1 : m * f ≤ 1 := (mul_le_of_le_one_right hm0 hf).trans hm
  exact (mul_le_of_le_one_right (mul_nonneg hm0 hf0) hs).trans h1

/-- The gain eased: a step of at most `step` toward `want`. -/
noncomputable def ease (now want step : ℝ) : ℝ := now + max (-step) (min step (want - now))

theorem ease_step {now want step : ℝ} (hs : 0 ≤ step) : |ease now want step - now| ≤ step := by
  have e : ease now want step - now = max (-step) (min step (want - now)) := by
    unfold ease
    ring
  rw [e]
  exact abs_le.2 ⟨le_max_left _ _, max_le (by linarith) (min_le_left _ _)⟩

theorem ease_up {now want step : ℝ} (hs : 0 ≤ step) (h : now ≤ want) :
    now ≤ ease now want step ∧ ease now want step ≤ want := by
  unfold ease
  have hm : 0 ≤ min step (want - now) := le_min hs (sub_nonneg.2 h)
  have h1 : 0 ≤ max (-step) (min step (want - now)) := le_max_of_le_right hm
  have h2 : max (-step) (min step (want - now)) ≤ want - now :=
    max_le (by linarith) (min_le_right _ _)
  constructor <;> linarith

theorem ease_down {now want step : ℝ} (hs : 0 ≤ step) (h : want ≤ now) :
    want ≤ ease now want step ∧ ease now want step ≤ now := by
  unfold ease
  have hm : min step (want - now) ≤ 0 := (min_le_right _ _).trans (sub_nonpos.2 h)
  have h1 : max (-step) (min step (want - now)) ≤ 0 := max_le (by linarith) hm
  have h2 : want - now ≤ max (-step) (min step (want - now)) := by
    rcases le_total step (want - now) with hle | hle
    · have : want - now = 0 := by linarith
      rw [this] at hle ⊢
      exact (le_min hs le_rfl).trans (le_max_right _ _)
    · rw [min_eq_right hle]
      exact le_max_right _ _
  constructor <;> linarith

end

end Shafts
