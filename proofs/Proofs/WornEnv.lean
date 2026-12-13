module

public import Mathlib

/-!
# What a metal wears, proved

`src/lib/three/light/wornEnv.js`'s light on a face and
`src/components/hogwarts/world/hogsmeade/env.js`'s street, a channel at a time, over the reals, each
constant a variable.

**The light on a face** (`groundLight`, `sideLight`), as three's lights give it: a key of colour
`kc` and strength `ki` at height `ky` (its direction's up part), a hemisphere of sky `hs`, ground
`hg` and strength `hi`. A face turned up takes `kc · ki · max 0 ky + hs · hi`; a ring of walls
facing every way takes the key's level part `lv` at `1/π` (the mean of `max 0 cos` round the circle)
and the hemisphere's even mix.

* `ground_nonneg`, `side_nonneg`: never below black, of lights that are not;
* `ground_below`: a key from below lights a face turned up not at all;
* `side_key_le`: a wall takes no more of a key than a face square to it would.

**Lambert** (`lambert`): an albedo `a` over `π` of what falls on it, never below black and never
less for a paler surface (`lambert_nonneg`, `lambert_mono`).

**The street's ground** (`env.js`'s `reflectAt`): the setts' albedo `st` toward the snow's `sn` by
the snow `s`; for `s` in `[0, 1]` it lies between them (`albedo_between`).

**Hours round the clock** (`env.js`'s `hourGap`): two hours `d` apart one way are `24 − d` the
other; the nearer, for `d` in `[0, 24]`, lies in `[0, 12]` (`gap_mem`), so a bake waits for at most
half a day.
-/

namespace WornEnv

public section

noncomputable def groundLight (kc ki ky hs hi : ℝ) : ℝ := kc * (ki * max 0 ky) + hs * hi

noncomputable def sideLight (kc ki lv hs hg hi : ℝ) : ℝ :=
  kc * (ki * lv / Real.pi) + (hs + hg) * (hi / 2)

noncomputable def lambert (a e : ℝ) : ℝ := a * e / Real.pi

noncomputable def albedo (st sn s : ℝ) : ℝ := st + (sn - st) * s

noncomputable def gap (d : ℝ) : ℝ := min d (24 - d)

theorem ground_nonneg {kc ki ky hs hi : ℝ} (hkc : 0 ≤ kc) (hki : 0 ≤ ki) (hhs : 0 ≤ hs)
    (hhi : 0 ≤ hi) :
    0 ≤ groundLight kc ki ky hs hi := by
  unfold groundLight
  have h1 : 0 ≤ ki * max 0 ky := mul_nonneg hki (le_max_left 0 ky)
  have h2 : 0 ≤ kc * (ki * max 0 ky) := mul_nonneg hkc h1
  have h3 : 0 ≤ hs * hi := mul_nonneg hhs hhi
  linarith

theorem ground_below {kc ki ky hs hi : ℝ} (hky : ky ≤ 0) :
    groundLight kc ki ky hs hi = hs * hi := by
  unfold groundLight
  rw [max_eq_left hky]
  ring

theorem side_nonneg {kc ki lv hs hg hi : ℝ} (hkc : 0 ≤ kc) (hki : 0 ≤ ki) (hlv : 0 ≤ lv)
    (hhs : 0 ≤ hs) (hhg : 0 ≤ hg) (hhi : 0 ≤ hi) : 0 ≤ sideLight kc ki lv hs hg hi := by
  unfold sideLight
  have h1 : 0 ≤ ki * lv / Real.pi := div_nonneg (mul_nonneg hki hlv) Real.pi_pos.le
  have h2 : 0 ≤ kc * (ki * lv / Real.pi) := mul_nonneg hkc h1
  have h3 : 0 ≤ (hs + hg) * (hi / 2) := mul_nonneg (by linarith) (by linarith)
  linarith

theorem side_key_le {kc ki lv : ℝ} (hkc : 0 ≤ kc) (hki : 0 ≤ ki) (hlv0 : 0 ≤ lv)
    (hlv1 : lv ≤ 1) :
    kc * (ki * lv / Real.pi) ≤ kc * ki := by
  have hpi : 1 ≤ Real.pi := by linarith [Real.pi_gt_three]
  have h1 : ki * lv ≤ ki := by
    have := mul_le_mul_of_nonneg_left hlv1 hki
    linarith
  have h2 : ki * lv / Real.pi ≤ ki * lv := div_le_self (mul_nonneg hki hlv0) hpi
  exact mul_le_mul_of_nonneg_left (h2.trans h1) hkc

theorem lambert_nonneg {a e : ℝ} (ha : 0 ≤ a) (he : 0 ≤ e) : 0 ≤ lambert a e :=
  div_nonneg (mul_nonneg ha he) Real.pi_pos.le

theorem lambert_mono {a b e : ℝ} (hab : a ≤ b) (he : 0 ≤ e) : lambert a e ≤ lambert b e :=
  div_le_div_of_nonneg_right (mul_le_mul_of_nonneg_right hab he) Real.pi_pos.le

theorem albedo_between {st sn s : ℝ} (hle : st ≤ sn) (hs0 : 0 ≤ s) (hs1 : s ≤ 1) :
    st ≤ albedo st sn s ∧ albedo st sn s ≤ sn := by
  unfold albedo
  have hd : 0 ≤ sn - st := by linarith
  have h0 : 0 ≤ (sn - st) * s := mul_nonneg hd hs0
  have h1 : (sn - st) * s ≤ sn - st := by
    have := mul_le_mul_of_nonneg_left hs1 hd
    linarith
  constructor <;> linarith

theorem gap_mem {d : ℝ} (h0 : 0 ≤ d) (h24 : d ≤ 24) : 0 ≤ gap d ∧ gap d ≤ 12 := by
  unfold gap
  constructor
  · exact le_min h0 (by linarith)
  · rcases le_total d 12 with h | h
    · exact (min_le_left _ _).trans h
    · exact (min_le_right _ _).trans (by linarith)

end

end WornEnv
