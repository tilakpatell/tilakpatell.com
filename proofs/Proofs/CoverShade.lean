module

public import Mathlib

/-!
# Astra's displaced ground shades itself, proved

`src/astra/cover.js`'s `coverShade` finds the displaced surface of the strongest scanned layer near
the eye and then walks from that point toward the sun over the layer's own heights. At a step the
sun's ray has climbed `rise ≥ 0` over the point's height `hA` (both as shares of the layer's
relief), the surface there stands at `h`, and the step's shade is
`(h − hA − rise) / (1/20 + rise / 2)`: how far the surface stands over the ray, against a penumbra
that widens with the distance. The pixel keeps `1 − near · clamp(shade, 0, 1)` of the sun, where
`near ∈ [0, 1]` fades the displacement out with distance. Over the reals:

* `den_pos`: the penumbra is never zero, so the shade is defined;
* `clamp_mem`: a clamped value lies in [0, 1] (the cover's bare and broken fields, `coverBare`, are
  clamped the same way);
* `sun_mem`: the share of the sun kept lies in [0, 1];
* `lit_of_below`: a surface at or under the ray takes nothing from the sun;
* `dark_of_above`: a surface over the ray by the penumbra or more takes all that `near` allows;
* `shade_mono`: a higher surface never shades less.
-/

namespace CoverShade

public section

/-- One step's shade: how far the surface at `h` stands over the sun's ray, against the penumbra. -/
noncomputable def shade (h hA rise : ℝ) : ℝ := (h - hA - rise) / (1 / 20 + rise / 2)

/-- A value held to [0, 1]. -/
noncomputable def clamp (s : ℝ) : ℝ := max 0 (min 1 s)

/-- The share of the sun the pixel keeps. -/
noncomputable def sun (near s : ℝ) : ℝ := 1 - near * clamp s

theorem den_pos {rise : ℝ} (hr : 0 ≤ rise) : 0 < 1 / 20 + rise / 2 := by linarith

theorem clamp_mem (s : ℝ) : 0 ≤ clamp s ∧ clamp s ≤ 1 :=
  ⟨le_max_left _ _, max_le zero_le_one (min_le_left _ _)⟩

theorem sun_mem {near : ℝ} (h0 : 0 ≤ near) (h1 : near ≤ 1) (s : ℝ) :
    0 ≤ sun near s ∧ sun near s ≤ 1 := by
  obtain ⟨c0, c1⟩ := clamp_mem s
  have hle : near * clamp s ≤ 1 * 1 := mul_le_mul h1 c1 c0 zero_le_one
  have hge : 0 ≤ near * clamp s := mul_nonneg h0 c0
  unfold sun
  constructor <;> linarith

theorem lit_of_below {near h hA rise : ℝ} (hr : 0 ≤ rise) (hb : h ≤ hA + rise) :
    sun near (shade h hA rise) = 1 := by
  have hd := den_pos hr
  have hs : shade h hA rise ≤ 0 := by
    unfold shade
    rw [div_le_iff₀ hd]
    linarith
  have hc : clamp (shade h hA rise) = 0 := by
    unfold clamp
    apply max_eq_left
    exact le_trans (min_le_right _ _) hs
  unfold sun
  rw [hc]
  ring

theorem dark_of_above {near h hA rise : ℝ} (hr : 0 ≤ rise)
    (ha : 1 / 20 + rise / 2 ≤ h - hA - rise) : sun near (shade h hA rise) = 1 - near := by
  have hd := den_pos hr
  have hs : 1 ≤ shade h hA rise := by
    unfold shade
    rw [le_div_iff₀ hd]
    linarith
  have hc : clamp (shade h hA rise) = 1 := by
    unfold clamp
    rw [min_eq_left hs]
    exact max_eq_right zero_le_one
  unfold sun
  rw [hc]
  ring

theorem shade_mono {h h' hA rise : ℝ} (hr : 0 ≤ rise) (hh : h ≤ h') :
    shade h hA rise ≤ shade h' hA rise := by
  unfold shade
  exact div_le_div_of_nonneg_right (by linarith) (den_pos hr).le

end

end CoverShade
