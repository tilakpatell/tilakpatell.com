module

public import Mathlib

/-!
# Light traced against the worlds, proved

`src/lib/three/light/traced.js`, hung on the finish's lit materials by
`src/components/universe/spaceLight.js`.

The key's shadow at a point. The scene has dimmed the key already by the shadow at the ship, `g`
(a share, `0 < g ≤ 1`); the trace undoes it by `keyFix`, `1 / max g (1 / M)` (`M` is `TRACE.most`,
`M ≥ 1`), and lays the point's own shadow `p` (a share) on. A channel of the key the point gets, of
the key's whole light, is `g · fix · p`:

* `lit_eq`: where the ship is no deeper than `1 / M`, it is the point's own shadow, exactly: the
  ship's shadow is never laid on twice;
* `lit_le`: anywhere, it is never more than the point's own shadow, so the trace never lights a
  point past what the star would;
* `lit_le_one` and `lit_nonneg`: it is a share;
* `fix_le`: the key is never raised by more than `M`.

The reflection. A world's share `c` (`0 ≤ c ≤ 1`) of the lobe is laid over what the probe saw,
`e + (t − e) · c`:

* `mix_between`: it lies between the probe's radiance and the world's;
* `mix_zero`, `mix_one`: none of the lobe on the world is the probe's, all of it the world's.

The lobe's half-angle `ℓ + k · r²` (`lobeOf`): `lobe_mono`, the rougher the face, the wider.

How many worlds a point is traced against (`castersFor`): the level's count less the pace's
steps shed,
held between one and the most the shader has, `C ≥ 1`, `max 1 (min C (n − s))`:

* `count_pos`: never none, whatever the level, the touch or the pace;
* `count_le`: never more than the shader holds;
* `count_anti`: a step more of the pace never traces more.
-/

namespace Traced

public section

/-- `keyFix`: what undoes the shadow `g` at the ship, at most `M`. -/
noncomputable def fix (g M : ℝ) : ℝ := 1 / max g (1 / M)

/-- What a point gets of the key's whole light: the key as dimmed at the ship, fixed,
its own shadow on. -/
noncomputable def lit (g M p : ℝ) : ℝ := g * fix g M * p

theorem lit_eq {g M p : ℝ} (hM : 0 < M) (hg : 1 / M ≤ g) : lit g M p = p := by
  unfold lit fix
  have hg0 : 0 < g := lt_of_lt_of_le (by positivity) hg
  rw [max_eq_left hg]
  field_simp

theorem fix_le {g M : ℝ} (hM : 0 < M) : fix g M ≤ M := by
  unfold fix
  have h : 0 < 1 / M := by positivity
  rw [div_le_iff₀ (lt_of_lt_of_le h (le_max_right _ _))]
  have : M * (1 / M) = 1 := by field_simp
  nlinarith [le_max_right g (1 / M)]

theorem fix_pos {g M : ℝ} (hM : 0 < M) : 0 < fix g M := by
  unfold fix
  have h : 0 < 1 / M := by positivity
  exact div_pos one_pos (lt_of_lt_of_le h (le_max_right _ _))

/-- `g · fix` is at most one: the key at the point is never raised past its whole. -/
theorem gfix_le_one {g M : ℝ} (hM : 0 < M) : g * fix g M ≤ 1 := by
  unfold fix
  have h : 0 < 1 / M := by positivity
  have hm : 0 < max g (1 / M) := lt_of_lt_of_le h (le_max_right _ _)
  rw [mul_one_div, div_le_one hm]
  exact le_max_left _ _

theorem lit_le {g M p : ℝ} (hM : 0 < M) (hp : 0 ≤ p) : lit g M p ≤ p := by
  unfold lit
  have := gfix_le_one (g := g) hM
  nlinarith

theorem lit_nonneg {g M p : ℝ} (hM : 0 < M) (hg : 0 ≤ g) (hp : 0 ≤ p) : 0 ≤ lit g M p := by
  unfold lit
  have := fix_pos (g := g) hM
  positivity

theorem lit_le_one {g M p : ℝ} (hM : 0 < M) (hp : 0 ≤ p) (hp1 : p ≤ 1) :
    lit g M p ≤ 1 :=
  le_trans (lit_le (g := g) hM hp) hp1

/-- A world's share `c` of the lobe laid over what the probe saw. -/
def mix (e t c : ℝ) : ℝ := e + (t - e) * c

theorem mix_between {e t c : ℝ} (c0 : 0 ≤ c) (c1 : c ≤ 1) :
    min e t ≤ mix e t c ∧ mix e t c ≤ max e t := by
  unfold mix
  rcases le_total e t with h | h
  · rw [min_eq_left h, max_eq_right h]
    constructor <;>
      nlinarith [mul_nonneg (sub_nonneg.2 h) c0, mul_nonneg (sub_nonneg.2 h) (sub_nonneg.2 c1)]
  · rw [min_eq_right h, max_eq_left h]
    constructor <;>
      nlinarith [mul_nonneg (sub_nonneg.2 h) c0, mul_nonneg (sub_nonneg.2 h) (sub_nonneg.2 c1)]

theorem mix_zero (e t : ℝ) : mix e t 0 = e := by unfold mix; ring

theorem mix_one (e t : ℝ) : mix e t 1 = t := by unfold mix; ring

/-- The lobe's half-angle at roughness `r`. -/
def lobe (l k r : ℝ) : ℝ := l + k * r ^ 2

theorem lobe_mono {l k r₁ r₂ : ℝ} (hk : 0 ≤ k) (h0 : 0 ≤ r₁) (h : r₁ ≤ r₂) :
    lobe l k r₁ ≤ lobe l k r₂ := by
  unfold lobe
  have : r₁ ^ 2 ≤ r₂ ^ 2 := by nlinarith
  nlinarith

/-- The worlds traced against: the level's `n` less the `s` steps shed, between one and `C`. -/
def count (C n s : ℤ) : ℤ := max 1 (min C (n - s))

theorem count_pos (C n s : ℤ) : 1 ≤ count C n s := le_max_left _ _

theorem count_le {C n s : ℤ} (hC : 1 ≤ C) : count C n s ≤ C :=
  max_le hC (min_le_left _ _)

theorem count_anti {C n s₁ s₂ : ℤ} (h : s₁ ≤ s₂) : count C n s₂ ≤ count C n s₁ := by
  unfold count
  exact max_le_max le_rfl (min_le_min le_rfl (by omega))

end

end Traced
