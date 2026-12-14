module

public import Mathlib

/-!
# The nebulae's march, proved

How a ray is marched through a nebula on the universe map: `src/components/universe/nebula/rules.js`
(`marchAt`, `marchSlope`, `marchLengths`), `shaders.js` (`nebAt`, `nebSlope`, `nebMarch`: the same,
line for line), `nursery.js` (the light a sample keeps of its star's, `lit`) and the rows of
`src/components/universe/budget.js` (`NEBULA`). Over the reals, with the constants as variables
(`k` is `MARCH_CORE`, `S` is `SHADE` for the light kept and `SHARP` for a front):

* `along_neg_one`, `along_zero`, `along_one`, `along_odd`: the curve the samples lie on runs from
  one end of the chord to the other, its middle at the chord's middle, the same either side;
* `along_hasDerivAt`, `slope_ge`, `slope_pos`, `slope_zero`, `slope_one`, `packed`: its slope is
  `marchSlope`, never under `k`, `k` at the middle and `3 − 2k` at either end: with `k` under one
  the steps are shorter at the cloud's heart than at its rim;
* `along_strictMono`, `along_mem`: it only ever goes on, and a sample on the chord stays on it;
* `step_pos`, `steps_sum`: a step is as long as the curve's difference across it, more than
  nothing, and the steps add up to the chord left, `1 − along u₀`, whatever their number;
* `through_steps`, `through_even`: what is seen through the steps, the product of each step's
  `e^(−σ d)`, is `e^(−Σ σ d)`; through gas of one density it is `e^(−σ · chord left)`, the same
  for any number of steps (Beer–Lambert, so the picture does not change with the step count);
* `lit_pos`, `lit_le_one`, `lit_clear`, `lit_antitone`: the share of its star's light a sample
  keeps, `e^(−S τ)`, is a share, all of it with no dust between and never more with more dust;
* `gathered_sub_nonneg`, `gathered_sub_le`, `gathered_whole`, `front_nonneg`, `front_le_sharp`: a
  bright front between two samples (`rules.js`'s `frontMean`, `nursery.js`'s `nebFront`), with
  `gathered` the sheet's light up to a point past its middle (the code's `G`, with
  `c = k · sharp · ln 2`):
  it only ever grows, by no more than `c` times the way gone, and across the whole sheet by two less
  its tails; so the front's light at a sample is never under nothing and never over `sharp`, the
  sheet's own brightest, however thin the sheet and however long the step;
* `cost_low`, `cost_mid`, `cost_high`: a near cloud marched in its slot, its steps times the share
  of the frame's pixels, costs the frame no more than the full-frame steps it took before
  (12, 20 and 32).
-/

namespace Nebula

public section

/-- `marchAt`: where a sample at `u` lies from the chord's middle, as a share of the half chord. -/
noncomputable def along (k u : ℝ) : ℝ := u * (k + (1 - k) * u ^ 2)

/-- `marchSlope`: the curve's slope. -/
noncomputable def slope (k u : ℝ) : ℝ := k + 3 * (1 - k) * u ^ 2

theorem along_neg_one (k : ℝ) : along k (-1) = -1 := by unfold along; ring

theorem along_zero (k : ℝ) : along k 0 = 0 := by unfold along; ring

theorem along_one (k : ℝ) : along k 1 = 1 := by unfold along; ring

theorem along_odd (k u : ℝ) : along k (-u) = -along k u := by unfold along; ring

theorem along_hasDerivAt (k u : ℝ) : HasDerivAt (along k) (slope k u) u := by
  have h : HasDerivAt (fun x : ℝ => x * (k + (1 - k) * x ^ 2))
      (1 * (k + (1 - k) * u ^ 2) + u * ((1 - k) * (2 * u ^ 1 * 1))) u :=
    (hasDerivAt_id u).mul ((((hasDerivAt_id u).pow 2).const_mul (1 - k)).const_add k)
  have e : (1 * (k + (1 - k) * u ^ 2) + u * ((1 - k) * (2 * u ^ 1 * 1))) = slope k u := by
    unfold slope; ring
  rw [e] at h
  exact h

theorem slope_ge {k : ℝ} (hk : k ≤ 1) (u : ℝ) : k ≤ slope k u := by
  unfold slope
  nlinarith [mul_nonneg (sub_nonneg.mpr hk) (sq_nonneg u)]

theorem slope_pos {k : ℝ} (h0 : 0 < k) (hk : k ≤ 1) (u : ℝ) : 0 < slope k u :=
  lt_of_lt_of_le h0 (slope_ge hk u)

theorem slope_zero (k : ℝ) : slope k 0 = k := by unfold slope; ring

theorem slope_one (k : ℝ) : slope k 1 = 3 - 2 * k := by unfold slope; ring

/-- With `k` under one the steps are shorter at the heart than at the rim. -/
theorem packed {k : ℝ} (hk : k < 1) : slope k 0 < slope k 1 := by
  rw [slope_zero, slope_one]; linarith

theorem along_strictMono {k : ℝ} (h0 : 0 < k) (hk : k ≤ 1) : StrictMono (along k) := by
  intro u v h
  have h1 : 0 ≤ u ^ 2 + u * v + v ^ 2 := by nlinarith [sq_nonneg (u + v), sq_nonneg u, sq_nonneg v]
  have h2 : 0 < k + (1 - k) * (u ^ 2 + u * v + v ^ 2) := by
    nlinarith [mul_nonneg (sub_nonneg.mpr hk) h1]
  have e : along k v - along k u = (v - u) * (k + (1 - k) * (u ^ 2 + u * v + v ^ 2)) := by
    unfold along; ring
  have : 0 < along k v - along k u := by rw [e]; exact mul_pos (sub_pos.mpr h) h2
  linarith

theorem along_mem {k : ℝ} (h0 : 0 < k) (hk : k ≤ 1) {u : ℝ} (hl : -1 ≤ u) (hu : u ≤ 1) :
    -1 ≤ along k u ∧ along k u ≤ 1 := by
  have m := (along_strictMono h0 hk).monotone
  constructor
  · rw [← along_neg_one k]; exact m hl
  · rw [← along_one k]; exact m hu

/-- A step's length, as a share of the half chord: the curve's difference across it. -/
noncomputable def stepLength (k u₀ du : ℝ) (i : ℕ) : ℝ :=
  along k (u₀ + du * (i + 1)) - along k (u₀ + du * i)

theorem step_pos {k : ℝ} (h0 : 0 < k) (hk : k ≤ 1) (u₀ : ℝ) {du : ℝ} (hd : 0 < du) (i : ℕ) :
    0 < stepLength k u₀ du i := by
  unfold stepLength
  have : u₀ + du * (i : ℝ) < u₀ + du * ((i : ℝ) + 1) := by nlinarith
  linarith [along_strictMono h0 hk this]

/-- The steps add up to the chord left, whatever their number. -/
theorem steps_sum (k u₀ : ℝ) {n : ℕ} (hn : 0 < n) :
    ∑ i ∈ Finset.range n, stepLength k u₀ ((1 - u₀) / n) i = 1 - along k u₀ := by
  have hn' : (n : ℝ) ≠ 0 := Nat.cast_ne_zero.mpr hn.ne'
  have tele : ∑ i ∈ Finset.range n, stepLength k u₀ ((1 - u₀) / n) i
      = along k (u₀ + (1 - u₀) / n * (n : ℝ)) - along k (u₀ + (1 - u₀) / n * ((0 : ℕ) : ℝ)) := by
    unfold stepLength
    have := Finset.sum_range_sub (fun i : ℕ => along k (u₀ + (1 - u₀) / n * (i : ℝ))) n
    simpa [Nat.cast_add, Nat.cast_one] using this
  rw [tele]
  have e1 : u₀ + (1 - u₀) / n * (n : ℝ) = 1 := by field_simp; ring
  have e0 : u₀ + (1 - u₀) / n * ((0 : ℕ) : ℝ) = u₀ := by simp
  rw [e1, e0, along_one]

/-- What is seen through the steps: each lets `e^(−σ d)` by, so all of them `e^(−Σ σ d)`. -/
theorem through_steps (n : ℕ) (σ d : ℕ → ℝ) :
    ∏ i ∈ Finset.range n, (1 - (1 - Real.exp (-(σ i * d i))))
      = Real.exp (-∑ i ∈ Finset.range n, σ i * d i) := by
  have : ∀ i ∈ Finset.range n, (1 - (1 - Real.exp (-(σ i * d i)))) = Real.exp (-(σ i * d i)) := by
    intro i _; ring
  rw [Finset.prod_congr rfl this, ← Real.exp_sum, Finset.sum_neg_distrib]

/-- Through gas of one density, what is seen is the chord's, for any number of steps. -/
theorem through_even (k u₀ σ reach : ℝ) {n : ℕ} (hn : 0 < n) :
    ∏ i ∈ Finset.range n, (1 - (1 - Real.exp (-(σ * (stepLength k u₀ ((1 - u₀) / n) i * reach)))))
      = Real.exp (-(σ * ((1 - along k u₀) * reach))) := by
  rw [through_steps n (fun _ => σ) (fun i => stepLength k u₀ ((1 - u₀) / n) i * reach)]
  congr 1
  rw [← Finset.mul_sum, ← Finset.sum_mul, steps_sum k u₀ hn]

/-- The share of its star's light a sample keeps, through dust `τ` deep. -/
noncomputable def lit (S τ : ℝ) : ℝ := Real.exp (-(S * τ))

theorem lit_pos (S τ : ℝ) : 0 < lit S τ := Real.exp_pos _

theorem lit_le_one {S τ : ℝ} (hS : 0 ≤ S) (hτ : 0 ≤ τ) : lit S τ ≤ 1 := by
  unfold lit
  rw [← Real.exp_zero]
  exact Real.exp_le_exp.mpr (by nlinarith [mul_nonneg hS hτ])

theorem lit_clear (S : ℝ) : lit S 0 = 1 := by unfold lit; simp

theorem lit_antitone {S : ℝ} (hS : 0 ≤ S) {a b : ℝ} (h : a ≤ b) : lit S b ≤ lit S a := by
  unfold lit
  exact Real.exp_le_exp.mpr (by nlinarith [mul_le_mul_of_nonneg_left h hS])

/-- The code's `G`, about the sheet's middle: `sign x · (1 − e^(−c |x|))`, the sheet's light
gathered up to `x`. -/
noncomputable def gathered (c x : ℝ) : ℝ :=
  if 0 ≤ x then 1 - Real.exp (-(c * x)) else Real.exp (c * x) - 1

private theorem one_sub_exp_neg_le (t : ℝ) : 1 - Real.exp (-t) ≤ t := by
  have := Real.add_one_le_exp (-t)
  linarith

theorem gathered_sub_nonneg {c : ℝ} (hc : 0 < c) {a b : ℝ} (h : a ≤ b) :
    0 ≤ gathered c b - gathered c a := by
  unfold gathered
  split_ifs with hb ha ha
  · have : Real.exp (-(c * b)) ≤ Real.exp (-(c * a)) :=
      Real.exp_le_exp.mpr (by nlinarith [mul_le_mul_of_nonneg_left h hc.le])
    linarith
  · have h1 : Real.exp (-(c * b)) ≤ 1 :=
      Real.exp_le_one_iff.mpr (by nlinarith [mul_nonneg hc.le hb])
    have h2 : Real.exp (c * a) ≤ 1 :=
      Real.exp_le_one_iff.mpr (by nlinarith [mul_pos hc (neg_pos.mpr (not_le.mp ha))])
    linarith
  · exact absurd (ha.trans h) hb
  · have : Real.exp (c * a) ≤ Real.exp (c * b) :=
      Real.exp_le_exp.mpr (mul_le_mul_of_nonneg_left h hc.le)
    linarith

/-- The sheet's light gathered over a stretch is no more than `c` times the stretch. -/
theorem gathered_sub_le {c : ℝ} (hc : 0 < c) {a b : ℝ} (h : a ≤ b) :
    gathered c b - gathered c a ≤ c * (b - a) := by
  have step := one_sub_exp_neg_le (c * (b - a))
  have ypos : 0 < Real.exp (-(c * (b - a))) := Real.exp_pos _
  have y1 : Real.exp (-(c * (b - a))) ≤ 1 :=
    Real.exp_le_one_iff.mpr (by nlinarith [mul_nonneg hc.le (sub_nonneg.mpr h)])
  unfold gathered
  split_ifs with hb ha ha
  · have e : Real.exp (-(c * b)) = Real.exp (-(c * a)) * Real.exp (-(c * (b - a))) := by
      rw [← Real.exp_add]; ring_nf
    have x1 : Real.exp (-(c * a)) ≤ 1 :=
      Real.exp_le_one_iff.mpr (by nlinarith [mul_nonneg hc.le ha])
    have xpos : 0 < Real.exp (-(c * a)) := Real.exp_pos _
    rw [e]
    nlinarith [mul_le_mul_of_nonneg_right x1 (sub_nonneg.mpr y1)]
  · have h1 := one_sub_exp_neg_le (c * b)
    have h2 := one_sub_exp_neg_le (-(c * a))
    rw [neg_neg] at h2
    linarith
  · exact absurd (ha.trans h) hb
  · have e : Real.exp (c * a) = Real.exp (c * b) * Real.exp (-(c * (b - a))) := by
      rw [← Real.exp_add]; ring_nf
    have x1 : Real.exp (c * b) ≤ 1 :=
      Real.exp_le_one_iff.mpr (by nlinarith [mul_pos hc (neg_pos.mpr (not_le.mp hb))])
    have xpos : 0 < Real.exp (c * b) := Real.exp_pos _
    rw [e]
    nlinarith [mul_le_mul_of_nonneg_right x1 (sub_nonneg.mpr y1)]

/-- Across the whole sheet, from one side of its middle to the other: two, less its tails. -/
theorem gathered_whole (c : ℝ) {a b : ℝ} (ha : a < 0) (hb : 0 ≤ b) :
    gathered c b - gathered c a = 2 - Real.exp (-(c * b)) - Real.exp (c * a) := by
  unfold gathered
  simp only [hb, not_le.mpr ha, ite_true, ite_false]
  ring

/-- `frontMean`: the front's light from the sample before (`a`) to this one (`b`), `m = k ln 2`
and the sheet `S` times thinner than Astra's. -/
noncomputable def front (m S a b : ℝ) : ℝ :=
  (gathered (m * S) b - gathered (m * S) a) / (m * (b - a))

theorem front_nonneg {m S : ℝ} (hm : 0 < m) (hS : 0 < S) {a b : ℝ} (h : a < b) :
    0 ≤ front m S a b :=
  div_nonneg (gathered_sub_nonneg (mul_pos hm hS) h.le) (mul_pos hm (sub_pos.mpr h)).le

/-- Never more than the sheet's own brightest, `S`. -/
theorem front_le_sharp {m S : ℝ} (hm : 0 < m) (hS : 0 < S) {a b : ℝ} (h : a < b) :
    front m S a b ≤ S := by
  unfold front
  rw [div_le_iff₀ (mul_pos hm (sub_pos.mpr h))]
  have := gathered_sub_le (mul_pos hm hS) h.le
  nlinarith

/-- A near cloud's cost to the frame: its steps over the share of the pixels it is marched at. -/
noncomputable def cost (steps scale : ℝ) : ℝ := steps * scale ^ 2

theorem cost_low : cost 12 (9 / 25) ≤ 12 := by unfold cost; norm_num

theorem cost_mid : cost 107 (9 / 25) ≤ 20 := by unfold cost; norm_num

theorem cost_high : cost 146 (37 / 100) ≤ 32 := by unfold cost; norm_num

end

end Nebula
