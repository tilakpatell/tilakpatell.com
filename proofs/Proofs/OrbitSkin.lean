module

public import Mathlib

/-!
# A generated world from orbit, at High and Ultra, proved

Under a generated world's orbit map on High and Ultra (`src/components/galaxy/bodySkin.js`'s
`SKIN_HD`, its node twin `nodes/bodyShaders.js`), and the map cache that holds the maps
(`src/lib/land/flight/orbitMaps.js`). Stated over the reals with their constants as variables,
and proved:

* `weight_ge_one`, `weight_fine`: a map weighs at least one against the cache's cap, and a map
  of four times the texels of 512 × 256 weighs four;
* `wander_le`: the lookup's fine wander moves it by at most `wander · B` texels, `B` the fbm's
  bound, however near the camera comes;
* `under_bounds`, `under_none`, `under_all`, `under_mono`: the family's own ground comes in
  under the map between none and all of it, none while a texel is under `from` pixels across,
  all from `to`, and never less as the texel grows;
* `relief_le`: so the family's relief added is never more than `relief` times its own;
* `tone_bounds`: the family's tone moves the map's colour by a factor between
  `1 − 0.3 w` and `1 + 0.4 w`, `w` the tone's share at most: a detail, never a second map;
* `coast_ends`, `coast_near`: the coast moves nothing deep in the land or the sea (alpha 0 or
  1), and anywhere moves the alpha by at most `coast · B`, `B` the fbm's bound;
* `gloss_dry`, `gloss_nonneg`, `gloss_le`: dry land, far from the sea and not ice, takes no
  highlight; the highlight is never negative and never more than the largest of its glosses;
* `fresnel_bounds`, `ggx_nonneg`: Schlick's Fresnel off water's 0.02 lies between 0.02 and 1,
  and the GGX highlight is never negative;
* `body_bounds`: a cloud's own shade darkens it by at most `cloudShade`, never lightens it.

GLSL's `clamp`, `smoothstep`'s cubic and `smoothstep` are this file's own `clamp01`, `ease` and
`smooth`, copies of `Fine`'s, whose bodies are their own file's.
-/

namespace OrbitSkin

public section

/-! ## GLSL's `smoothstep` -/

/-- `clamp(x, 0, 1)`, as `Fine.clamp01` is. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

/-- The cubic of `smoothstep`, on t already clamped to [0, 1], as `Fine.ease` is. -/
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

/-- `smoothstep(a, b, x)`, as `Fine.smooth` is. -/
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

/-! ## The map cache -/

/-- `orbitMaps.js`'s `weightOf`: one at 512 × 256 or under, else its texels' worth. -/
noncomputable def weight (texels : ℝ) : ℝ := max 1 (texels / (512 * 256))

theorem weight_ge_one (t : ℝ) : 1 ≤ weight t := le_max_left _ _

theorem weight_fine : weight (1024 * 512) = 4 := by
  unfold weight
  norm_num

/-! ## The lookup's wander -/

/-- `skinWander`, along one axis, in texels: an fbm `n`, times `wander` and its fade `w`. -/
theorem wander_le {wander n w B : ℝ} (hv : 0 ≤ wander) (hn : |n| ≤ B) (hw0 : 0 ≤ w)
    (hw1 : w ≤ 1) : |n * (wander * w)| ≤ wander * B := by
  have hk : wander * w ≤ wander := by nlinarith
  rw [abs_mul, abs_of_nonneg (mul_nonneg hv hw0)]
  have hB : 0 ≤ B := le_trans (abs_nonneg n) hn
  nlinarith [abs_nonneg n]

/-! ## The family's ground under the map -/

/-- `under`: how much of the family's own ground shows, a texel `px` pixels across. -/
noncomputable def under (lo hi px : ℝ) : ℝ := smooth lo hi px

theorem under_bounds (lo hi px : ℝ) : 0 ≤ under lo hi px ∧ under lo hi px ≤ 1 :=
  smooth_bounds lo hi px

theorem under_none {lo hi px : ℝ} (hab : lo < hi) (h : px ≤ lo) : under lo hi px = 0 := by
  unfold under smooth
  have hk : 0 < hi - lo := sub_pos.mpr hab
  have : (px - lo) / (hi - lo) ≤ 0 := div_nonpos_of_nonpos_of_nonneg (by linarith) hk.le
  have hc : clamp01 ((px - lo) / (hi - lo)) = 0 := by
    unfold clamp01
    exact max_eq_left (le_trans (min_le_right _ _) this)
  rw [hc]
  unfold ease
  ring

theorem under_all {lo hi px : ℝ} (hab : lo < hi) (h : hi ≤ px) : under lo hi px = 1 := by
  unfold under smooth
  have hk : 0 < hi - lo := sub_pos.mpr hab
  have : 1 ≤ (px - lo) / (hi - lo) := by
    rw [le_div_iff₀ hk]
    linarith
  have hc : clamp01 ((px - lo) / (hi - lo)) = 1 := by
    unfold clamp01
    rw [min_eq_left this]
    norm_num
  rw [hc]
  unfold ease
  ring

theorem under_mono {lo hi px qx : ℝ} (hab : lo < hi) (h : px ≤ qx) :
    under lo hi px ≤ under lo hi qx :=
  smooth_mono hab h

/-- The family's relief, `g` along one axis, added under the map: `relief · under · land · g`. -/
theorem relief_le {relief u land g : ℝ} (hr : 0 ≤ relief) (hu0 : 0 ≤ u) (hu1 : u ≤ 1)
    (hl0 : 0 ≤ land) (hl1 : land ≤ 1) : |g * (u * land * relief)| ≤ relief * |g| := by
  have hk0 : 0 ≤ u * land := mul_nonneg hu0 hl0
  have hk1 : u * land ≤ 1 := by nlinarith
  have hk : u * land * relief ≤ relief := by nlinarith
  rw [abs_mul, abs_of_nonneg (mul_nonneg hk0 hr)]
  calc |g| * (u * land * relief) ≤ |g| * relief := mul_le_mul_of_nonneg_left hk (abs_nonneg g)
    _ = relief * |g| := by ring

/-- The tone's factor, `mix(1, clamp(t, 0.7, 1.4), w)`, `t` the family's brightness over the
map's. -/
noncomputable def tone (t w : ℝ) : ℝ := 1 + (max 0.7 (min 1.4 t) - 1) * w

theorem tone_bounds (t : ℝ) {w : ℝ} (h0 : 0 ≤ w) :
    1 - 0.3 * w ≤ tone t w ∧ tone t w ≤ 1 + 0.4 * w := by
  unfold tone
  have a : (0.7 : ℝ) ≤ max 0.7 (min 1.4 t) := le_max_left _ _
  have b : max 0.7 (min 1.4 t) ≤ 1.4 := max_le (by norm_num) (min_le_left _ _)
  constructor <;> nlinarith

/-! ## The coast -/

/-- `skinCoast`: the alpha `a` moved by `coast · n · edge · w`, `edge = 4 a (1 − a)`. -/
def coastOf (coast a n w : ℝ) : ℝ := a + n * coast * (4 * a * (1 - a)) * w

theorem coast_ends (coast n w : ℝ) : coastOf coast 0 n w = 0 ∧ coastOf coast 1 n w = 1 := by
  unfold coastOf
  constructor <;> ring

theorem coast_near {coast a n w B : ℝ} (hc : 0 ≤ coast) (ha0 : 0 ≤ a) (ha1 : a ≤ 1)
    (hn : |n| ≤ B) (hw0 : 0 ≤ w) (hw1 : w ≤ 1) : |coastOf coast a n w - a| ≤ coast * B := by
  unfold coastOf
  have he0 : 0 ≤ 4 * a * (1 - a) := by nlinarith
  have he1 : 4 * a * (1 - a) ≤ 1 := by nlinarith [sq_nonneg (2 * a - 1)]
  have hk0 : 0 ≤ coast * (4 * a * (1 - a)) * w := mul_nonneg (mul_nonneg hc he0) hw0
  have hk1 : coast * (4 * a * (1 - a)) * w ≤ coast := by
    have : (4 * a * (1 - a)) * w ≤ 1 := by nlinarith
    nlinarith
  have hB : 0 ≤ B := le_trans (abs_nonneg n) hn
  calc |a + n * coast * (4 * a * (1 - a)) * w - a|
        = |n| * (coast * (4 * a * (1 - a)) * w) := by
        rw [show a + n * coast * (4 * a * (1 - a)) * w - a
          = n * (coast * (4 * a * (1 - a)) * w) by ring, abs_mul, abs_of_nonneg hk0]
    _ ≤ B * coast := by nlinarith [abs_nonneg n]
    _ = coast * B := by ring

/-! ## The highlight -/

/-- `gGloss`: `k (sea · gSea + max(ice · gIce, shore · gWet))`. -/
noncomputable def gloss (k sea ice shore gSea gIce gWet : ℝ) : ℝ :=
  k * (sea * gSea + max (ice * gIce) (shore * gWet))

theorem gloss_dry (k gSea gIce gWet : ℝ) : gloss k 0 0 0 gSea gIce gWet = 0 := by
  unfold gloss
  simp

theorem gloss_nonneg {k sea ice shore gSea gIce gWet : ℝ} (hk : 0 ≤ k) (hs : 0 ≤ sea)
    (hi : 0 ≤ ice) (gs : 0 ≤ gSea) (gi : 0 ≤ gIce) : 0 ≤ gloss k sea ice shore gSea gIce gWet := by
  unfold gloss
  exact mul_nonneg hk
    (add_nonneg (mul_nonneg hs gs) (le_trans (mul_nonneg hi gi) (le_max_left _ _)))

/-- With the sea and the land's share summing to one (`sea + land = 1`, ice and shore each the
land's at most), the highlight is never more than the largest of its glosses. -/
theorem gloss_le {k sea land ice shore gSea gIce gWet M : ℝ} (hk0 : 0 ≤ k) (hk1 : k ≤ 1)
    (hs : 0 ≤ sea) (hsum : sea + land = 1) (hi0 : 0 ≤ ice) (hi1 : ice ≤ land)
    (hh0 : 0 ≤ shore) (hh1 : shore ≤ land) (gs : 0 ≤ gSea) (gi : 0 ≤ gIce)
    (ms : gSea ≤ M) (mi : gIce ≤ M) (mw : gWet ≤ M) :
    gloss k sea ice shore gSea gIce gWet ≤ M := by
  unfold gloss
  have hM : 0 ≤ M := le_trans gs ms
  have h1 : sea * gSea ≤ sea * M := mul_le_mul_of_nonneg_left ms hs
  have h2 : max (ice * gIce) (shore * gWet) ≤ land * M :=
    max_le (le_trans (mul_le_mul_of_nonneg_left mi hi0) (mul_le_mul_of_nonneg_right hi1 hM))
      (le_trans (mul_le_mul_of_nonneg_left mw hh0) (mul_le_mul_of_nonneg_right hh1 hM))
  have h3 : sea * gSea + max (ice * gIce) (shore * gWet) ≤ M := by nlinarith
  have h4 : 0 ≤ sea * gSea + max (ice * gIce) (shore * gWet) :=
    add_nonneg (mul_nonneg hs gs) (le_trans (mul_nonneg hi0 gi) (le_max_left _ _))
  nlinarith

/-- Schlick's Fresnel off water's 0.02, `x = 1 − v·h`. -/
def fresnel (x : ℝ) : ℝ := 0.02 + 0.98 * x ^ 5

theorem fresnel_bounds {x : ℝ} (h0 : 0 ≤ x) (h1 : x ≤ 1) : 0.02 ≤ fresnel x ∧ fresnel x ≤ 1 := by
  unfold fresnel
  have a : 0 ≤ x ^ 5 := pow_nonneg h0 5
  have b : x ^ 5 ≤ 1 := pow_le_one₀ h0 h1
  constructor <;> nlinarith

/-- `skinGgx`: `a² / (π d²) · vis · F · n·l`, `d = (n·h)² (a² − 1) + 1`,
`vis = 0.5 / max(mix(2 nl nv, nl + nv, a), 1e-4)`. -/
noncomputable def ggx (a nh nl nv x : ℝ) : ℝ :=
  a ^ 4 / (Real.pi * ((nh * nh) * (a ^ 4 - 1) + 1) ^ 2) *
    (0.5 / max ((1 - a) * (2 * nl * nv) + a * (nl + nv)) 1e-4) * fresnel x * nl

theorem ggx_nonneg {a nh nl nv x : ℝ} (hl : 0 ≤ nl) (hx : 0 ≤ x) : 0 ≤ ggx a nh nl nv x := by
  unfold ggx
  have hm : 0 < max ((1 - a) * (2 * nl * nv) + a * (nl + nv)) 1e-4 :=
    lt_of_lt_of_le (by norm_num) (le_max_right _ _)
  have hf : 0 ≤ fresnel x := by unfold fresnel; nlinarith [pow_nonneg hx 5]
  apply mul_nonneg _ hl
  apply mul_nonneg _ hf
  apply mul_nonneg
  · exact div_nonneg (by positivity) (by positivity)
  · exact div_nonneg (by norm_num) hm.le

/-! ## The clouds' own shade -/

/-- `skinCloudBody`: `1 − cloudShade · clamp(shade / 0.7 − cloud, 0, 1)`. -/
noncomputable def body (cs shade cloud : ℝ) : ℝ := 1 - cs * clamp01 (shade / 0.7 - cloud)

theorem body_bounds {cs : ℝ} (h : 0 ≤ cs) (shade cloud : ℝ) :
    1 - cs ≤ body cs shade cloud ∧ body cs shade cloud ≤ 1 := by
  unfold body
  have a := clamp01_nonneg (shade / 0.7 - cloud)
  have b := clamp01_le_one (shade / 0.7 - cloud)
  constructor <;> nlinarith

end

end OrbitSkin
