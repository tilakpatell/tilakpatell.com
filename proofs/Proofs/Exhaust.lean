module

public import Mathlib

/-!
# What comes out of an exhaust besides its flame, proved

The owner, 2026-12-09: sparks out of the exhaust, themed by whose ship it is; then, the films
and the show looked at, no sparks for Star Wars, sparks for the RV, no bubbles for Rick and
Morty. `src/components/universe/exhaustSparkRules.js`'s rules, stated over the reals with their
constants as variables, and proved:

* `sparkFade_bounds`, `sparkFade_zero`, `sparkFade_one`: a particle's light lies in [0, 1],
  from nothing at its birth to nothing at its end (no pop into being, none out of it);
* `sparkRate_bounds`, `sparkRate_mono_throttle`, `sparkRate_mono_boost`: how many a second
  lies between its idle and its boost's, and never falls as it burns harder;
* `lerp_between`: each colour of its ramp (`rampAt`) lies between the two stops it is
  between, so a ramp of colours never leaves them;
* `bankUnits_bounds`, `bankUnits_self`: a bank sheds as no more than four engines, and as
  itself up to four;
* `live_le_full`, `pool_room`: what a bank keeps alive is never more than four engines'
  worth at the full of the boost, and twice the most of any theme fits `SPARK_POOL`;
* `ringEvery_bounds`, `ringEvery_anti`, `ringEvery_full`: a portal swirl comes no faster than
  `fast` and no slower than `slow`, closer together the harder it boosts, `fast` at its full;
* `flareLight_bounds`, `flareLight_mono_throttle`, `flareLight_mono_boost`: a Star Wars
  flare is half lit idling and brighter the harder it burns, up to its boost's;
* `flareFacing_bounds`, `flareFacing_mono`, `flareFacing_off`, `flareFacing_on`: how much of
  it is seen lies in [0, 1], grows as you look into the engine, none side on, all astern;
* `flareFlicker_bounds`: its flicker never passes `FLICKER_TOP`, 1, nor falls below 0.76.

`exhaustSparkRules.js`'s `clamp01` is `Math.max(0, Math.min(1, x))`, `clamp01` here, and
`flareFacing`'s cubic is GLSL's `smoothstep`'s, `ease`: this file's own copies of
`Sky.clamp01` and `Sky.ease`, whose bodies are their own file's.
-/

namespace Exhaust

public section

/-- `exhaustSparkRules.js`'s `clamp01(x)`, `Math.max(0, Math.min(1, x))`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

theorem clamp01_zero : clamp01 0 = 0 := by
  unfold clamp01
  rw [min_eq_right zero_le_one]
  exact max_self 0

theorem clamp01_one : clamp01 1 = 1 := by
  unfold clamp01
  rw [min_self]
  exact max_eq_right zero_le_one

theorem clamp01_of_le_zero {x : ℝ} (h : x ≤ 0) : clamp01 x = 0 := by
  unfold clamp01
  exact max_eq_left (le_trans (min_le_right _ _) h)

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h]
  exact max_eq_right zero_le_one

/-! ## A particle's light (`sparkFade`) -/

/-- `sparkFade(k)`: up over its first `rise` of its life, then down as a square,
`min(1, x / rise) · (1 − x)²` with `x` its age clamped to [0, 1]. -/
noncomputable def sparkFade (rise k : ℝ) : ℝ :=
  min 1 (clamp01 k / rise) * ((1 - clamp01 k) * (1 - clamp01 k))

theorem sparkFade_bounds {rise : ℝ} (hr : 0 < rise) (k : ℝ) :
    0 ≤ sparkFade rise k ∧ sparkFade rise k ≤ 1 := by
  unfold sparkFade
  have h0 := clamp01_nonneg k
  have h1 := clamp01_le_one k
  have hd : 0 ≤ 1 - clamp01 k := by linarith
  have hdd : (1 - clamp01 k) * (1 - clamp01 k) ≤ 1 := by nlinarith
  have hu0 : 0 ≤ min 1 (clamp01 k / rise) := le_min zero_le_one (div_nonneg h0 hr.le)
  have hu1 : min 1 (clamp01 k / rise) ≤ 1 := min_le_left _ _
  constructor
  · exact mul_nonneg hu0 (mul_nonneg hd hd)
  · nlinarith [mul_nonneg hd hd, mul_le_mul hu1 hdd (mul_nonneg hd hd) zero_le_one]

theorem sparkFade_zero (rise : ℝ) : sparkFade rise 0 = 0 := by
  unfold sparkFade
  rw [clamp01_zero, zero_div, min_eq_right zero_le_one, zero_mul]

theorem sparkFade_one (rise : ℝ) : sparkFade rise 1 = 0 := by
  unfold sparkFade
  rw [clamp01_one]
  ring

/-! ## How many a second (`sparkRate`) -/

/-- `sparkRate(look, throttle, boost)`:
`idle + (full − idle) · clamp01 throttle + (most − full) · clamp01 boost`. -/
def sparkRate (idle full most t b : ℝ) : ℝ :=
  idle + (full - idle) * clamp01 t + (most - full) * clamp01 b

theorem sparkRate_bounds {idle full most : ℝ} (h1 : idle ≤ full) (h2 : full ≤ most) (t b : ℝ) :
    idle ≤ sparkRate idle full most t b ∧ sparkRate idle full most t b ≤ most := by
  unfold sparkRate
  have ht0 := clamp01_nonneg t
  have ht1 := clamp01_le_one t
  have hb0 := clamp01_nonneg b
  have hb1 := clamp01_le_one b
  have d1 : 0 ≤ full - idle := by linarith
  have d2 : 0 ≤ most - full := by linarith
  constructor
  · nlinarith [mul_nonneg d1 ht0, mul_nonneg d2 hb0]
  · nlinarith [mul_le_mul_of_nonneg_left ht1 d1, mul_le_mul_of_nonneg_left hb1 d2]

theorem sparkRate_mono_throttle {idle full most t u : ℝ} (h1 : idle ≤ full) (h : t ≤ u)
    (b : ℝ) : sparkRate idle full most t b ≤ sparkRate idle full most u b := by
  unfold sparkRate
  have := mul_le_mul_of_nonneg_left (clamp01_mono h) (by linarith : (0 : ℝ) ≤ full - idle)
  linarith

theorem sparkRate_mono_boost {idle full most b c : ℝ} (h2 : full ≤ most) (h : b ≤ c)
    (t : ℝ) : sparkRate idle full most t b ≤ sparkRate idle full most t c := by
  unfold sparkRate
  have := mul_le_mul_of_nonneg_left (clamp01_mono h) (by linarith : (0 : ℝ) ≤ most - full)
  linarith

/-! ## A ramp's colour (`rampAt`) -/

/-- Between two stops `a` and `b` at `f` of the way: `a + (b − a) · f`. -/
def lerp (a b f : ℝ) : ℝ := a + (b - a) * f

theorem lerp_between {a b f : ℝ} (h0 : 0 ≤ f) (h1 : f ≤ 1) :
    min a b ≤ lerp a b f ∧ lerp a b f ≤ max a b := by
  unfold lerp
  rcases le_total a b with hab | hab
  · rw [min_eq_left hab, max_eq_right hab]
    constructor
    · nlinarith [mul_nonneg (sub_nonneg.mpr hab) h0]
    · nlinarith [mul_le_mul_of_nonneg_left h1 (sub_nonneg.mpr hab)]
  · rw [min_eq_right hab, max_eq_left hab]
    constructor
    · nlinarith [mul_le_mul_of_nonneg_left h1 (sub_nonneg.mpr hab)]
    · nlinarith [mul_nonneg (sub_nonneg.mpr hab) h0]

theorem lerp_start (a b : ℝ) : lerp a b 0 = a := by unfold lerp; ring

theorem lerp_end (a b : ℝ) : lerp a b 1 = b := by unfold lerp; ring

/-! ## A bank of nozzles (`bankUnits`) and the pool (`liveAt`, `SPARK_POOL`) -/

/-- `bankUnits(n)`: `min(max(0, n), 4)`, how many engines' worth a bank of `n` sheds. -/
def bankUnits (n : ℝ) : ℝ := min (max 0 n) 4

theorem bankUnits_bounds (n : ℝ) : 0 ≤ bankUnits n ∧ bankUnits n ≤ 4 :=
  ⟨le_min (le_max_left _ _) (by norm_num), min_le_right _ _⟩

theorem bankUnits_self {n : ℝ} (h0 : 0 ≤ n) (h4 : n ≤ 4) : bankUnits n = n := by
  unfold bankUnits
  rw [max_eq_right h0, min_eq_left h4]

/-- A kind's share of `liveAt`: its rate on `units` engines, alive for its mean `life`, is
never more than its boost's rate on four. -/
theorem live_le_full {idle full most life u : ℝ} (h0 : 0 ≤ idle) (h1 : idle ≤ full)
    (h2 : full ≤ most) (hl : 0 ≤ life) (hu0 : 0 ≤ u) (hu4 : u ≤ 4) (t b : ℝ) :
    sparkRate idle full most t b * u * life ≤ most * 4 * life := by
  obtain ⟨hr0, hr1⟩ := sparkRate_bounds h1 h2 t b
  have hr : 0 ≤ sparkRate idle full most t b := le_trans h0 hr0
  have hm : 0 ≤ most := le_trans hr hr1
  exact mul_le_mul_of_nonneg_right (mul_le_mul hr1 hu4 hu0 hm) hl

/-- The pool holds a ship's main engines and its boosters, both at four engines' worth at the
full of the boost, in the theme that keeps the most alive: the embers' sparks (230 a second,
living 0.3 to 0.85 s) and slow embers (26, 0.8 to 1.6 s), 1,307.6 in all, under 1,408; the
portal's green sparks (160, 0.3 to 0.7 s) are 640; a Star Wars flare is held, not pooled. -/
theorem pool_room :
    2 * (230 * 4 * ((0.3 + 0.85) / 2) + 26 * 4 * ((0.8 + 1.6) / 2)) < (1408 : ℝ) ∧
      2 * (160 * 4 * ((0.3 + 0.7) / 2)) < (1408 : ℝ) := by
  norm_num

/-! ## A portal swirl (`ringEvery`) -/

/-- `ringEvery(boost)` from `from` (`RING_BOOST`) on: `slow + (fast − slow) · s`, `s` how far
the boost is from `from` to its full (below `from` it is `Infinity`: none). -/
noncomputable def ringEvery (start slow fast b : ℝ) : ℝ :=
  slow + (fast - slow) * ((clamp01 b - start) / (1 - start))

theorem share_bounds {start b : ℝ} (hs : start < 1) (hb : start ≤ clamp01 b) :
    0 ≤ (clamp01 b - start) / (1 - start) ∧ (clamp01 b - start) / (1 - start) ≤ 1 := by
  have hd : 0 < 1 - start := by linarith
  constructor
  · exact div_nonneg (by linarith) hd.le
  · rw [div_le_one hd]
    linarith [clamp01_le_one b]

theorem ringEvery_bounds {start slow fast b : ℝ} (hs : start < 1) (hf : fast ≤ slow)
    (hb : start ≤ clamp01 b) :
    fast ≤ ringEvery start slow fast b ∧ ringEvery start slow fast b ≤ slow := by
  unfold ringEvery
  obtain ⟨s0, s1⟩ := share_bounds hs hb
  have d : 0 ≤ slow - fast := by linarith
  constructor
  · nlinarith [mul_le_mul_of_nonneg_left s1 d]
  · nlinarith [mul_nonneg d s0]

theorem ringEvery_anti {start slow fast a b : ℝ} (hs : start < 1) (hf : fast ≤ slow)
    (hab : a ≤ b) : ringEvery start slow fast b ≤ ringEvery start slow fast a := by
  unfold ringEvery
  have hd : 0 < 1 - start := by linarith
  have hs' : (clamp01 a - start) / (1 - start) ≤ (clamp01 b - start) / (1 - start) :=
    div_le_div_of_nonneg_right (by linarith [clamp01_mono hab]) hd.le
  nlinarith [mul_le_mul_of_nonneg_left hs' (by linarith : (0 : ℝ) ≤ slow - fast)]

theorem ringEvery_full {start slow fast : ℝ} (hs : start < 1) :
    ringEvery start slow fast 1 = fast := by
  unfold ringEvery
  rw [clamp01_one, div_self (by linarith : (1 : ℝ) - start ≠ 0)]
  ring

/-! ## A Star Wars flare (`flareLight`, `flareFacing`, `flareFlicker`) -/

/-- `flareLight(throttle, boost)`: `idle + (1 − idle) · clamp01 throttle + more · clamp01 boost`
(`FLARE_IDLE` and `FLARE_BOOST`, a half each). -/
def flareLight (idle more t b : ℝ) : ℝ := idle + (1 - idle) * clamp01 t + more * clamp01 b

theorem flareLight_bounds {idle more : ℝ} (hi1 : idle ≤ 1) (hm : 0 ≤ more) (t b : ℝ) :
    idle ≤ flareLight idle more t b ∧ flareLight idle more t b ≤ 1 + more := by
  unfold flareLight
  have ht0 := clamp01_nonneg t
  have ht1 := clamp01_le_one t
  have hb0 := clamp01_nonneg b
  have hb1 := clamp01_le_one b
  have d : 0 ≤ 1 - idle := by linarith
  constructor
  · nlinarith [mul_nonneg d ht0, mul_nonneg hm hb0]
  · nlinarith [mul_le_mul_of_nonneg_left ht1 d, mul_le_mul_of_nonneg_left hb1 hm]

theorem flareLight_mono_throttle {idle more t u : ℝ} (hi1 : idle ≤ 1) (h : t ≤ u) (b : ℝ) :
    flareLight idle more t b ≤ flareLight idle more u b := by
  unfold flareLight
  have := mul_le_mul_of_nonneg_left (clamp01_mono h) (by linarith : (0 : ℝ) ≤ 1 - idle)
  linarith

theorem flareLight_mono_boost {idle more b c : ℝ} (hm : 0 ≤ more) (h : b ≤ c) (t : ℝ) :
    flareLight idle more t b ≤ flareLight idle more t c := by
  unfold flareLight
  have := mul_le_mul_of_nonneg_left (clamp01_mono h) hm
  linarith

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

/-- `flareFacing(c)`: the smoothstep from `lo` (`FACING_FROM`) to `hi` (`FACING_FULL`) of the
cosine between the engine's aft and the way to the camera. -/
noncomputable def flareFacing (lo hi c : ℝ) : ℝ := ease (clamp01 ((c - lo) / (hi - lo)))

theorem flareFacing_bounds (lo hi c : ℝ) : 0 ≤ flareFacing lo hi c ∧ flareFacing lo hi c ≤ 1 :=
  ease_bounds (clamp01_nonneg _) (clamp01_le_one _)

theorem flareFacing_mono {lo hi c d : ℝ} (hlh : lo < hi) (hcd : c ≤ d) :
    flareFacing lo hi c ≤ flareFacing lo hi d := by
  unfold flareFacing
  have hw : 0 < hi - lo := by linarith
  exact ease_mono (clamp01_nonneg _)
    (clamp01_mono (div_le_div_of_nonneg_right (by linarith) hw.le)) (clamp01_le_one _)

theorem flareFacing_off {lo hi c : ℝ} (hlh : lo < hi) (hc : c ≤ lo) : flareFacing lo hi c = 0 := by
  unfold flareFacing
  have hw : 0 < hi - lo := by linarith
  rw [clamp01_of_le_zero (div_nonpos_of_nonpos_of_nonneg (by linarith) hw.le)]
  unfold ease
  ring

theorem flareFacing_on {lo hi c : ℝ} (hlh : lo < hi) (hc : hi ≤ c) : flareFacing lo hi c = 1 := by
  unfold flareFacing
  have hw : 0 < hi - lo := by linarith
  rw [clamp01_of_one_le ((one_le_div hw).mpr (by linarith))]
  unfold ease
  ring

/-- `flareFlicker(t, seed)`: `0.88 + 0.07 sin(23 t + 11 seed) + 0.05 sin(37.7 t + 5.3 seed)`. -/
noncomputable def flareFlicker (t seed : ℝ) : ℝ :=
  0.88 + 0.07 * Real.sin (t * 23 + seed * 11) + 0.05 * Real.sin (t * 37.7 + seed * 5.3)

theorem flareFlicker_bounds (t seed : ℝ) :
    (0.76 : ℝ) ≤ flareFlicker t seed ∧ flareFlicker t seed ≤ 1 := by
  unfold flareFlicker
  have a0 := Real.neg_one_le_sin (t * 23 + seed * 11)
  have a1 := Real.sin_le_one (t * 23 + seed * 11)
  have b0 := Real.neg_one_le_sin (t * 37.7 + seed * 5.3)
  have b1 := Real.sin_le_one (t * 37.7 + seed * 5.3)
  constructor <;> linarith

end

end Exhaust
