module

public import Mathlib

/-!
# A world's shadow on the key, proved

`src/components/universe/worldShadow.js`'s `shadowLight(k, sunset)`: with a share `h` of the star
hidden (0 … 1, `k` clamped), the light still reaching the ship is the star's own, `1 − h`, and the
ring of sunsets a world's air bends round its limb into its shadow, `ρ·h` (`ρ` is
`WORLD_SHADOW.ring`; none for a world with no air). Its gain is their sum, and each channel of its
colour is the star's white and the sunset's channel `s` weighed by the two. Over the reals:

* `gain_ge` and `gain_le_one`: the gain is never below the ring nor above the star's whole light;
* `gain_pos`: a world with air never leaves the ship in the dark (`ρ > 0`);
* `gain_anti`: the more of the star hidden, the less light;
* `colour_nonneg` and `colour_le_one`: each channel stays a share, 0 … 1;
* `colour_clear`: out of the shadow, the light is white;
* `colour_total`: at totality, it is the sunset's colour.

`liveryNodes.js`'s light from behind, `edge · graze · away · wrap` with each factor a share, is a
share too (`back_le_one`). `livery.js`'s lobe on the key's own Lambert, `1 + k · e · (f − b)` with
`k ≤ 1` and the edge `e`, forward `f` and back `b` shares, never takes a face below none
(`lean_nonneg`), and what it gives looking toward the star it takes looking from it
(`lean_moves`): `max(0, −x) − max(0, x)` is odd in `x = l·v`.
-/

namespace Shadow

public section

/-- The key's gain with `h` of the star hidden, `ρ` of its light bent round the world's limb. -/
def gain (h ρ : ℝ) : ℝ := (1 - h) + ρ * h

/-- A channel of the key's colour: the star's white and the sunset's channel `s`, weighed. -/
noncomputable def colour (h ρ s : ℝ) : ℝ := ((1 - h) + ρ * h * s) / gain h ρ

theorem gain_ge {h ρ : ℝ} (h1 : h ≤ 1) (hρ : ρ ≤ 1) : ρ ≤ gain h ρ := by
  unfold gain
  nlinarith [mul_nonneg (sub_nonneg.2 h1) (sub_nonneg.2 hρ)]

theorem gain_le_one {h ρ : ℝ} (h0 : 0 ≤ h) (hρ : ρ ≤ 1) : gain h ρ ≤ 1 := by
  unfold gain
  nlinarith [mul_nonneg h0 (sub_nonneg.2 hρ)]

theorem gain_pos {h ρ : ℝ} (h0 : 0 ≤ h) (h1 : h ≤ 1) (hρ0 : 0 < ρ) : 0 < gain h ρ := by
  unfold gain
  rcases eq_or_lt_of_le h1 with e | lt
  · subst e
    simp only [sub_self, mul_one, zero_add]
    exact hρ0
  · nlinarith [mul_nonneg hρ0.le h0]

theorem gain_anti {h₁ h₂ ρ : ℝ} (hρ : ρ ≤ 1) (h : h₁ ≤ h₂) :
    gain h₂ ρ ≤ gain h₁ ρ := by
  unfold gain
  nlinarith [mul_nonneg (sub_nonneg.2 h) (sub_nonneg.2 hρ)]

theorem colour_nonneg {h ρ s : ℝ} (h0 : 0 ≤ h) (h1 : h ≤ 1) (hρ0 : 0 ≤ ρ) (hs : 0 ≤ s)
    (hg : 0 < gain h ρ) : 0 ≤ colour h ρ s := by
  unfold colour
  apply div_nonneg _ hg.le
  have : 0 ≤ ρ * h * s := mul_nonneg (mul_nonneg hρ0 h0) hs
  linarith

theorem colour_le_one {h ρ s : ℝ} (h0 : 0 ≤ h) (hρ0 : 0 ≤ ρ) (hs : s ≤ 1)
    (hg : 0 < gain h ρ) : colour h ρ s ≤ 1 := by
  unfold colour
  rw [div_le_one hg]
  unfold gain
  nlinarith [mul_nonneg (mul_nonneg hρ0 h0) (sub_nonneg.2 hs)]

theorem colour_clear (ρ s : ℝ) : colour 0 ρ s = 1 := by
  unfold colour gain
  simp

theorem colour_total {ρ s : ℝ} (hρ : ρ ≠ 0) : colour 1 ρ s = s := by
  unfold colour gain
  simp only [sub_self, zero_add, mul_one]
  exact mul_div_cancel_left₀ s hρ

theorem back_le_one {e g a w : ℝ} (e1 : e ≤ 1) (g0 : 0 ≤ g) (g1 : g ≤ 1) (a0 : 0 ≤ a)
    (a1 : a ≤ 1) (w0 : 0 ≤ w) (w1 : w ≤ 1) : e * g * a * w ≤ 1 := by
  have h1 : e * g ≤ 1 := by nlinarith [mul_nonneg (sub_nonneg.2 e1) g0]
  have h2 : e * g * a ≤ 1 := by nlinarith [mul_nonneg (sub_nonneg.2 h1) a0]
  nlinarith [mul_nonneg (sub_nonneg.2 h2) w0]

theorem lean_nonneg {k e f b : ℝ} (k0 : 0 ≤ k) (k1 : k ≤ 1) (e0 : 0 ≤ e) (e1 : e ≤ 1)
    (f0 : 0 ≤ f) (b1 : b ≤ 1) : 0 ≤ 1 + k * e * (f - b) := by
  have h1 : k * e ≤ 1 := by nlinarith
  have h2 : 0 ≤ k * e := mul_nonneg k0 e0
  nlinarith [mul_nonneg h2 f0, mul_le_mul_of_nonneg_left b1 h2]

theorem lean_moves (k e x : ℝ) :
    k * e * (max 0 (-x) - max 0 x) + k * e * (max 0 (-(-x)) - max 0 (-x)) = 0 := by
  rw [neg_neg]
  ring

end

end Shadow
