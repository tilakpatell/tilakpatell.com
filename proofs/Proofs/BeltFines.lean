module

public import Mathlib

/-!
# A belt's small bodies, the orbits' line and the sun's own light, proved

What the map draws of a belt besides its rocks (`src/components/universe/beltFines.js`), the
home system's orbits (`stationOrbits.js`) and the light round the sun's limb (`sun.js`'s
`CORONA_FRAG`). Stated over the reals, the constants as variables:

* `size_zero`, `size_one`, `size_mem`, `size_mono`: `fineSize`, the inverse of a count over a
  size that goes as its `−q`, starts at the least, ends at the most, lies between them and
  never falls;
* `phase_zero`, `phase_pi`, `phase_half`, `phase_anti`, `phase_mem`: a Lambert ball's phase,
  `(sin α + (π − α) cos α) / π`, is whole with the sun behind the eye, nothing from its night
  side, `1 / π` side on, never rises as the angle opens, and lies in [0, 1];
* `hg_zero`, `hg_mem`, `hg_anti`: the H–G law a speck is lit by, over `t = tan (α / 2)`, is whole
  at opposition, lies in [0, 1] and only falls as the phase opens;
* `cover_mem`, `drawn_ge`: a speck's share of its pixel lies in [0, 1], and it is never drawn
  smaller than it is;
* `far_mem`, `far_near`: a rock drawn smaller far off is between `least` of itself and
  itself, and itself where the ship is among them;
* `fade_mem`, `fade_anti`, `fade_zero`: an orbit's line, `1 / (1 + x²)`, is whole at the eye,
  lies in (0, 1] and only falls with the distance;
* `glow_pos`, `glow_anti`, `glow_limb`, `glow_le`: the sun's own light with no streamers is
  above nought, only falls with the height over the limb, is the sum of its four weights at
  the limb and never more.
-/

namespace BeltFines

public section

open Real

/-! ## The sizes (`fineSize`) -/

/-- `fineSize(u)`: `least · (1 − u · (1 − (least / most)^q))^(−1/q)`. -/
noncomputable def size (least most q u : ℝ) : ℝ :=
  least * (1 - u * (1 - (least / most) ^ q)) ^ (-(1 / q))

theorem size_zero (least most q : ℝ) : size least most q 0 = least := by
  simp [size]

theorem size_one {least most q : ℝ} (hl : 0 < least) (hm : 0 < most) (hq : 0 < q) :
    size least most q 1 = most := by
  have hr : 0 < least / most := div_pos hl hm
  unfold size
  rw [one_mul, sub_sub_cancel, ← rpow_mul hr.le]
  have : q * -(1 / q) = -1 := by field_simp
  rw [this, rpow_neg_one]
  field_simp

/-- What the power is taken of lies between `(least / most)^q` and 1. -/
theorem base_mem {least most q u : ℝ} (hl : 0 < least) (hlm : least ≤ most) (hq : 0 < q)
    (h0 : 0 ≤ u) (h1 : u ≤ 1) :
    (least / most) ^ q ≤ 1 - u * (1 - (least / most) ^ q) ∧
      1 - u * (1 - (least / most) ^ q) ≤ 1 := by
  have hm : 0 < most := lt_of_lt_of_le hl hlm
  have hr0 : 0 ≤ least / most := (div_pos hl hm).le
  have hr1 : least / most ≤ 1 := (div_le_one hm).mpr hlm
  have hk : (least / most) ^ q ≤ 1 := rpow_le_one hr0 hr1 hq.le
  constructor <;> nlinarith

theorem size_mono {least most q u v : ℝ} (hl : 0 < least) (hlm : least ≤ most) (hq : 0 < q)
    (h0 : 0 ≤ u) (huv : u ≤ v) (h1 : v ≤ 1) :
    size least most q u ≤ size least most q v := by
  have hm : 0 < most := lt_of_lt_of_le hl hlm
  have hr : 0 < least / most := div_pos hl hm
  have hr1 : least / most ≤ 1 := (div_le_one hm).mpr hlm
  have hk : (least / most) ^ q ≤ 1 := rpow_le_one hr.le hr1 hq.le
  have hpos : 0 < (least / most) ^ q := rpow_pos_of_pos hr q
  have hbv := (base_mem hl hlm hq (h0.trans huv) h1).1
  have hle : 1 - v * (1 - (least / most) ^ q) ≤ 1 - u * (1 - (least / most) ^ q) := by
    nlinarith
  unfold size
  apply mul_le_mul_of_nonneg_left _ hl.le
  exact rpow_le_rpow_of_nonpos (lt_of_lt_of_le hpos hbv) hle
    (by have : 0 < 1 / q := by positivity
        linarith)

theorem size_mem {least most q u : ℝ} (hl : 0 < least) (hlm : least ≤ most) (hq : 0 < q)
    (h0 : 0 ≤ u) (h1 : u ≤ 1) : size least most q u ∈ Set.Icc least most := by
  have hm : 0 < most := lt_of_lt_of_le hl hlm
  constructor
  · have := size_mono hl hlm hq le_rfl h0 h1
    rwa [size_zero] at this
  · have := size_mono hl hlm hq h0 h1 le_rfl
    rwa [size_one hl hm hq] at this

/-! ## A speck's light (`lambertPhase`) and its share of a pixel -/

/-- A Lambert ball's phase at the angle `a` between the sun and the eye. -/
noncomputable def phase (a : ℝ) : ℝ := (sin a + (π - a) * cos a) / π

theorem phase_zero : phase 0 = 1 := by
  simp [phase, pi_ne_zero]

theorem phase_pi : phase π = 0 := by
  simp [phase]

theorem phase_half : phase (π / 2) = 1 / π := by
  simp [phase]

theorem phase_hasDerivAt (a : ℝ) : HasDerivAt phase (-((π - a) * sin a) / π) a := by
  have h : HasDerivAt (fun x : ℝ => sin x + (π - x) * cos x)
      (cos a + ((0 - 1) * cos a + (π - a) * -sin a)) a :=
    (hasDerivAt_sin a).add ((((hasDerivAt_const a π).sub (hasDerivAt_id a)).mul (hasDerivAt_cos a)))
  have h2 : HasDerivAt phase ((cos a + ((0 - 1) * cos a + (π - a) * -sin a)) / π) a :=
    h.div_const π
  convert h2 using 1
  ring

theorem phase_anti : AntitoneOn phase (Set.Icc 0 π) := by
  apply antitoneOn_of_deriv_nonpos (convex_Icc 0 π)
  · exact fun x _ => (phase_hasDerivAt x).continuousAt.continuousWithinAt
  · exact fun x _ => (phase_hasDerivAt x).differentiableAt.differentiableWithinAt
  · intro x hx
    rw [interior_Icc] at hx
    rw [(phase_hasDerivAt x).deriv]
    have hs : 0 ≤ sin x := sin_nonneg_of_nonneg_of_le_pi hx.1.le hx.2.le
    have : 0 ≤ (π - x) * sin x := mul_nonneg (by linarith [hx.2]) hs
    exact div_nonpos_of_nonpos_of_nonneg (by linarith) pi_pos.le

theorem phase_mem {a : ℝ} (h0 : 0 ≤ a) (h1 : a ≤ π) : phase a ∈ Set.Icc 0 1 := by
  have hz : (0 : ℝ) ∈ Set.Icc 0 π := ⟨le_rfl, pi_pos.le⟩
  have hp : π ∈ Set.Icc 0 π := ⟨pi_pos.le, le_rfl⟩
  have ha : a ∈ Set.Icc 0 π := ⟨h0, h1⟩
  constructor
  · have := phase_anti ha hp h1
    rwa [phase_pi] at this
  · have := phase_anti hz ha h0
    rwa [phase_zero] at this

/-- The H–G law over `t = tan (α / 2)`: `(1 − G) exp(−A₁ t^B₁) + G exp(−A₂ t^B₂)`. -/
noncomputable def hg (G A₁ B₁ A₂ B₂ t : ℝ) : ℝ :=
  (1 - G) * exp (-A₁ * t ^ B₁) + G * exp (-A₂ * t ^ B₂)

theorem hg_zero {G A₁ B₁ A₂ B₂ : ℝ} (h₁ : B₁ ≠ 0) (h₂ : B₂ ≠ 0) : hg G A₁ B₁ A₂ B₂ 0 = 1 := by
  simp [hg, zero_rpow h₁, zero_rpow h₂]

theorem hg_mem {G A₁ B₁ A₂ B₂ t : ℝ} (hG0 : 0 ≤ G) (hG1 : G ≤ 1) (hA₁ : 0 ≤ A₁) (hA₂ : 0 ≤ A₂)
    (ht : 0 ≤ t) : hg G A₁ B₁ A₂ B₂ t ∈ Set.Icc 0 1 := by
  have p₁ : 0 ≤ t ^ B₁ := rpow_nonneg ht _
  have p₂ : 0 ≤ t ^ B₂ := rpow_nonneg ht _
  have e₁ : exp (-A₁ * t ^ B₁) ≤ 1 := exp_le_one_iff.mpr (by nlinarith)
  have e₂ : exp (-A₂ * t ^ B₂) ≤ 1 := exp_le_one_iff.mpr (by nlinarith)
  have q₁ := (exp_pos (-A₁ * t ^ B₁)).le
  have q₂ := (exp_pos (-A₂ * t ^ B₂)).le
  unfold hg
  constructor
  · have := mul_nonneg (by linarith : (0 : ℝ) ≤ 1 - G) q₁
    have := mul_nonneg hG0 q₂
    linarith
  · nlinarith

theorem hg_anti {G A₁ B₁ A₂ B₂ s t : ℝ} (hG0 : 0 ≤ G) (hG1 : G ≤ 1) (hA₁ : 0 ≤ A₁)
    (hA₂ : 0 ≤ A₂) (hB₁ : 0 ≤ B₁) (hB₂ : 0 ≤ B₂) (hs : 0 ≤ s) (hst : s ≤ t) :
    hg G A₁ B₁ A₂ B₂ t ≤ hg G A₁ B₁ A₂ B₂ s := by
  have r₁ : s ^ B₁ ≤ t ^ B₁ := rpow_le_rpow hs hst hB₁
  have r₂ : s ^ B₂ ≤ t ^ B₂ := rpow_le_rpow hs hst hB₂
  have e₁ : exp (-A₁ * t ^ B₁) ≤ exp (-A₁ * s ^ B₁) := exp_le_exp.mpr (by nlinarith)
  have e₂ : exp (-A₂ * t ^ B₂) ≤ exp (-A₂ * s ^ B₂) := exp_le_exp.mpr (by nlinarith)
  unfold hg
  have := mul_le_mul_of_nonneg_left e₁ (by linarith : (0 : ℝ) ≤ 1 - G)
  have := mul_le_mul_of_nonneg_left e₂ hG0
  linarith

/-- A speck's share of the pixel it is drawn in: `min(1, px²)`. -/
theorem cover_mem (px : ℝ) : min 1 (px ^ 2) ∈ Set.Icc (0 : ℝ) 1 :=
  ⟨le_min zero_le_one (sq_nonneg px), min_le_left _ _⟩

/-- It is drawn at its own size or its floor, whichever is more: never smaller than it is. -/
theorem drawn_ge (own floor : ℝ) : own ≤ max own floor := le_max_left _ _

/-! ## A rock drawn smaller far off (`FAR`) -/

/-- GLSL's `mix(1, least, s)`. -/
def far (least s : ℝ) : ℝ := 1 * (1 - s) + least * s

theorem far_near (least : ℝ) : far least 0 = 1 := by
  simp [far]

theorem far_mem {least s : ℝ} (hl1 : least ≤ 1) (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    far least s ∈ Set.Icc least 1 := by
  unfold far
  constructor <;> nlinarith

/-! ## An orbit's line (`ORBIT_FADE`) -/

/-- `1 / (1 + x²)`, `x` the eye's distance in `ORBIT_FADE` of the orbit's radius. -/
noncomputable def fade (x : ℝ) : ℝ := 1 / (1 + x ^ 2)

theorem fade_zero : fade 0 = 1 := by
  simp [fade]

theorem fade_mem (x : ℝ) : fade x ∈ Set.Ioc 0 1 := by
  have h : 0 < 1 + x ^ 2 := by positivity
  unfold fade
  refine ⟨by positivity, ?_⟩
  rw [div_le_one h]
  nlinarith [sq_nonneg x]

theorem fade_anti {x y : ℝ} (h0 : 0 ≤ x) (hxy : x ≤ y) : fade y ≤ fade x := by
  unfold fade
  apply one_div_le_one_div_of_le (by positivity)
  nlinarith

/-! ## The sun's own light (`CORONA_FRAG`, no streamers) -/

/-- Four falls with the height `alt` over the limb: weights `w`, rates `k`. -/
noncomputable def glow (w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ alt : ℝ) : ℝ :=
  w₁ * exp (-alt * k₁) + w₂ * exp (-alt * k₂) + w₃ * exp (-alt * k₃) + w₄ * exp (-alt * k₄)

theorem glow_limb (w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ : ℝ) :
    glow w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ 0 = w₁ + w₂ + w₃ + w₄ := by
  simp [glow]

theorem glow_pos {w₁ w₂ w₃ w₄ : ℝ} (k₁ k₂ k₃ k₄ alt : ℝ) (h₁ : 0 < w₁) (h₂ : 0 < w₂)
    (h₃ : 0 < w₃) (h₄ : 0 < w₄) : 0 < glow w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ alt := by
  unfold glow
  positivity

theorem fall_anti {w k a b : ℝ} (hw : 0 ≤ w) (hk : 0 ≤ k) (hab : a ≤ b) :
    w * exp (-b * k) ≤ w * exp (-a * k) := by
  apply mul_le_mul_of_nonneg_left _ hw
  apply exp_le_exp.mpr
  nlinarith

theorem glow_anti {w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ a b : ℝ} (h₁ : 0 ≤ w₁) (h₂ : 0 ≤ w₂) (h₃ : 0 ≤ w₃)
    (h₄ : 0 ≤ w₄) (g₁ : 0 ≤ k₁) (g₂ : 0 ≤ k₂) (g₃ : 0 ≤ k₃) (g₄ : 0 ≤ k₄) (hab : a ≤ b) :
    glow w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ b ≤ glow w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ a := by
  unfold glow
  linarith [fall_anti h₁ g₁ hab, fall_anti h₂ g₂ hab, fall_anti h₃ g₃ hab, fall_anti h₄ g₄ hab]

/-- Never more than at the limb, for any height over it. -/
theorem glow_le {w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ alt : ℝ} (h₁ : 0 ≤ w₁) (h₂ : 0 ≤ w₂) (h₃ : 0 ≤ w₃)
    (h₄ : 0 ≤ w₄) (g₁ : 0 ≤ k₁) (g₂ : 0 ≤ k₂) (g₃ : 0 ≤ k₃) (g₄ : 0 ≤ k₄) (h : 0 ≤ alt) :
    glow w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄ alt ≤ w₁ + w₂ + w₃ + w₄ := by
  rw [← glow_limb w₁ w₂ w₃ w₄ k₁ k₂ k₃ k₄]
  exact glow_anti h₁ h₂ h₃ h₄ g₁ g₂ g₃ g₄ h

end

end BeltFines
