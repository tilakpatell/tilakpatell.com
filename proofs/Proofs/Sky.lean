module

public import Mathlib

/-!
# The universe sky's size and light rules, proved

The rules a far galaxy is drawn by on the universe map's sky
(`src/components/universe/sky/galaxies.js`, `src/components/universe/sky/deep.js`, and their GLSL
twins in `deep.js`'s `DEEP_GLSL`), stated over the reals and proved:

* `drawn_ge_span`: a galaxy is never drawn smaller than it is (`galaxyDrawn(span) ≥ span`);
* `drawn_mono`: nearer is never drawn smaller (`galaxyDrawn` is monotone in its span);
* `drawn_meets`: its two pieces meet where they hand over, so it has no jump there;
* `light_bounds`: `galaxyLight` lies between its floor and 1;
* `smooth_bounds`, `smooth_mono`: GLSL's `smoothstep` lies in [0, 1] and never falls;
* `fade_bounds`, `fade_anti`: the deep field's fade lies in [0, 1] and never rises with distance;
* `avoid_bounds`: the band's dimming lies between `1 − avoid` and 1;
* `inside_bounds`: the dimming from inside a galaxy lies between `1 − inside` and 1;
* `show_bounds`: so a deep galaxy's light (all of them multiplied) lies in [0, 1];
* `toe_keeps`, `toe_black`, `toe_bounds`: the map's lens's toe (`src/components/universe/post.js`'s
  `toe` and `MAP_LENS`) leaves what is at or over its top as drawn, takes what is at or under its
  foot to black, and never lights or flips what it is given; `dark_kept`: so the sky's blue-black
  between the stars (`sky/shaders.js`'s, a luminance of about 0.005) comes through as drawn.
-/

open Real

namespace Sky

public section

/-- `clamp x 0 1`, as GLSL and the JS (`Math.min(1, Math.max(0, x))`) have it. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

/-! ## The size a galaxy is drawn at (`galaxyDrawn`) -/

/-- `galaxyDrawn(span)`: as big as it is from `near` on; under it, `near · (span / near) ^ grow`. -/
noncomputable def drawn (near grow s : ℝ) : ℝ :=
  if near ≤ s then s else near * (s / near) ^ grow

theorem drawn_ge_span {near grow s : ℝ} (hn : 0 < near) (hg1 : grow ≤ 1) (hs : 0 ≤ s) :
    s ≤ drawn near grow s := by
  unfold drawn
  split_ifs with h
  · exact le_refl s
  · rw [not_le] at h
    have h0 : 0 ≤ s / near := div_nonneg hs hn.le
    have h1 : s / near ≤ 1 := (div_le_one hn).mpr h.le
    have hx : s / near ≤ (s / near) ^ grow := Real.self_le_rpow_of_le_one h0 h1 hg1
    have he : near * (s / near) = s := by field_simp
    calc s = near * (s / near) := he.symm
      _ ≤ near * (s / near) ^ grow := mul_le_mul_of_nonneg_left hx hn.le

theorem drawn_mono {near grow a b : ℝ} (hn : 0 < near) (hg : 0 ≤ grow) (ha : 0 ≤ a) (hab : a ≤ b) :
    drawn near grow a ≤ drawn near grow b := by
  unfold drawn
  split_ifs with h1 h2 h2
  · exact hab
  · exact absurd (le_trans h1 hab) h2
  · -- a under near, b over it: a's drawing is under near, which is under b
    rw [not_le] at h1
    have h0 : 0 ≤ a / near := div_nonneg ha hn.le
    have hle : a / near ≤ 1 := (div_le_one hn).mpr h1.le
    have hp : (a / near) ^ grow ≤ 1 := Real.rpow_le_one h0 hle hg
    calc near * (a / near) ^ grow ≤ near * 1 := mul_le_mul_of_nonneg_left hp hn.le
      _ = near := mul_one near
      _ ≤ b := h2
  · -- both under near: the power keeps the order of its bases
    have h0 : 0 ≤ a / near := div_nonneg ha hn.le
    have hq : a / near ≤ b / near := div_le_div_of_nonneg_right hab hn.le
    exact mul_le_mul_of_nonneg_left (Real.rpow_le_rpow h0 hq hg) hn.le

/-- Where the two pieces hand over (`span = near`) they agree: the power's piece reaches
`near` there. -/
theorem drawn_meets {near grow : ℝ} (hn : 0 < near) :
    near * (near / near) ^ grow = drawn near grow near := by
  unfold drawn
  simp [div_self hn.ne']

/-! ## How bright its picture is (`galaxyLight`) -/

/-- `galaxyLight(span)`: the floor `L`, and up to 1 by the log of the span between `least`
and `near`. -/
noncomputable def light (L least near s : ℝ) : ℝ :=
  L + (1 - L) * clamp01 (Real.log (s / least) / Real.log (near / least))

theorem light_bounds {L least near s : ℝ} (hL1 : L ≤ 1) :
    L ≤ light L least near s ∧ light L least near s ≤ 1 := by
  unfold light
  have c0 := clamp01_nonneg (Real.log (s / least) / Real.log (near / least))
  have c1 := clamp01_le_one (Real.log (s / least) / Real.log (near / least))
  have k : 0 ≤ 1 - L := by linarith
  constructor
  · nlinarith [mul_nonneg k c0]
  · nlinarith [mul_le_mul_of_nonneg_left c1 k]

/-! ## GLSL's `smoothstep`, and the deep field's fade (`deepFade`) -/

/-- The cubic of `smoothstep`, on t already clamped to [0, 1]. -/
def ease (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem ease_bounds {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ ease t ∧ ease t ≤ 1 := by
  unfold ease
  constructor
  · have : 0 ≤ 3 - 2 * t := by linarith
    exact mul_nonneg (mul_nonneg h0 h0) this
  · -- 1 − t²(3 − 2t) = (1 − t)²(1 + 2t)
    have h2 : (0 : ℝ) ≤ 1 + 2 * t := by linarith
    nlinarith [mul_nonneg (mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1)) h2]

theorem ease_mono {t u : ℝ} (h0 : 0 ≤ t) (htu : t ≤ u) (h1 : u ≤ 1) : ease t ≤ ease u := by
  unfold ease
  -- u²(3 − 2u) − t²(3 − 2t) = (u − t)(3(u + t) − 2(u² + ut + t²)),
  -- and the second factor is ≥ 0 on [0, 1]
  have hd : 0 ≤ u - t := sub_nonneg.mpr htu
  have hu0 : 0 ≤ u := le_trans h0 htu
  have hf : 0 ≤ 3 * (u + t) - 2 * (u * u + u * t + t * t) := by nlinarith
  nlinarith [mul_nonneg hd hf]

/-- `smoothstep(a, b, x)`. -/
noncomputable def smooth (a b x : ℝ) : ℝ := ease (clamp01 ((x - a) / (b - a)))

theorem smooth_bounds (a b x : ℝ) : 0 ≤ smooth a b x ∧ smooth a b x ≤ 1 :=
  ease_bounds (clamp01_nonneg _) (clamp01_le_one _)

theorem smooth_mono {a b x y : ℝ} (hab : a < b) (hxy : x ≤ y) : smooth a b x ≤ smooth a b y := by
  unfold smooth
  have hk : 0 < b - a := sub_pos.mpr hab
  have hq : (x - a) / (b - a) ≤ (y - a) / (b - a) := div_le_div_of_nonneg_right (by linarith) hk.le
  exact ease_mono (clamp01_nonneg _) (clamp01_mono hq) (clamp01_le_one _)

/-- `deepFade(dist, rings)`: whole to `soft` of the field's reach, none at it. -/
noncomputable def fade (soft reach d : ℝ) : ℝ := 1 - smooth (soft * reach) reach d

theorem fade_bounds (soft reach d : ℝ) : 0 ≤ fade soft reach d ∧ fade soft reach d ≤ 1 := by
  unfold fade
  have := smooth_bounds (soft * reach) reach d
  constructor <;> linarith [this.1, this.2]

theorem fade_anti {soft reach d e : ℝ} (hs : soft < 1) (hr : 0 < reach) (hde : d ≤ e) :
    fade soft reach e ≤ fade soft reach d := by
  unfold fade
  have hab : soft * reach < reach := by nlinarith
  linarith [smooth_mono hab hde]

/-! ## The band's dimming (`avoidance`) and from inside a galaxy (`deepInside`) -/

/-- `avoidance(lat, width, band)`, with `w = width · avoidWide` and `A = avoid`. -/
noncomputable def avoid (A band lat w : ℝ) : ℝ :=
  1 - A * clamp01 band * Real.exp (-(lat * lat) / (w * w))

theorem avoid_bounds {A band lat w : ℝ} (hA0 : 0 ≤ A) :
    1 - A ≤ avoid A band lat w ∧ avoid A band lat w ≤ 1 := by
  unfold avoid
  have hy : -(lat * lat) / (w * w) ≤ 0 :=
    div_nonpos_of_nonpos_of_nonneg (by nlinarith [mul_self_nonneg lat]) (mul_self_nonneg w)
  have e0 : 0 < Real.exp (-(lat * lat) / (w * w)) := Real.exp_pos _
  have e1 : Real.exp (-(lat * lat) / (w * w)) ≤ 1 := Real.exp_le_one_iff.mpr hy
  have c0 := clamp01_nonneg band
  have c1 := clamp01_le_one band
  have p0 : 0 ≤ clamp01 band * Real.exp (-(lat * lat) / (w * w)) := mul_nonneg c0 e0.le
  have p1 : clamp01 band * Real.exp (-(lat * lat) / (w * w)) ≤ 1 := by nlinarith
  constructor
  · nlinarith [mul_le_mul_of_nonneg_left p1 hA0]
  · nlinarith [mul_nonneg hA0 p0]

/-- `deepInside(band)`. -/
def inside (I band : ℝ) : ℝ := 1 - I * clamp01 band

theorem inside_bounds {I band : ℝ} (hI0 : 0 ≤ I) :
    1 - I ≤ inside I band ∧ inside I band ≤ 1 := by
  unfold inside
  have c0 := clamp01_nonneg band
  have c1 := clamp01_le_one band
  constructor
  · nlinarith [mul_le_mul_of_nonneg_left c1 hI0]
  · nlinarith [mul_nonneg hI0 c0]

/-! ## A deep galaxy's light, all of it together (`DEEP_VERT`'s `show`) -/

theorem show_bounds {L least near s soft reach d A band lat w I hidden : ℝ}
    (hL0 : 0 ≤ L) (hL1 : L ≤ 1) (hA0 : 0 ≤ A) (hA1 : A ≤ 1) (hI0 : 0 ≤ I) (hI1 : I ≤ 1)
    (hh0 : 0 ≤ hidden) (hh1 : hidden ≤ 1) :
    0 ≤ light L least near s * fade soft reach d * avoid A band lat w * inside I band
        * (1 - hidden) ∧
      light L least near s * fade soft reach d * avoid A band lat w * inside I band
        * (1 - hidden) ≤ 1 := by
  obtain ⟨l0, l1⟩ := light_bounds (least := least) (near := near) (s := s) hL1
  obtain ⟨f0, f1⟩ := fade_bounds soft reach d
  obtain ⟨a0, a1⟩ := avoid_bounds (band := band) (lat := lat) (w := w) hA0
  obtain ⟨i0, i1⟩ := inside_bounds (band := band) hI0
  have l0' : 0 ≤ light L least near s := le_trans hL0 l0
  have a0' : 0 ≤ avoid A band lat w := le_trans (by linarith) a0
  have i0' : 0 ≤ inside I band := le_trans (by linarith) i0
  have k0 : 0 ≤ 1 - hidden := by linarith
  have k1 : 1 - hidden ≤ 1 := by linarith
  -- a product of numbers in [0, 1] is in [0, 1]
  have unit : ∀ x y : ℝ, 0 ≤ x → x ≤ 1 → 0 ≤ y → y ≤ 1 → 0 ≤ x * y ∧ x * y ≤ 1 :=
    fun x y x0 x1 y0 y1 =>
      ⟨mul_nonneg x0 y0, by nlinarith⟩
  obtain ⟨p0, p1⟩ := unit _ _ l0' l1 f0 f1
  obtain ⟨q0, q1⟩ := unit _ _ p0 p1 a0' a1
  obtain ⟨r0, r1⟩ := unit _ _ q0 q1 i0' i1
  exact unit _ _ r0 r1 k0 k1

/-! ## The map's lens's toe (`post.js`'s `toe`, `MAP_LENS.toe`) -/

/-- `toe(l, lo, hi)`: the luminance times `smoothstep(lo, hi, l)`. -/
noncomputable def toe (lo hi l : ℝ) : ℝ := l * smooth lo hi l

/-- At or over its top, a luminance comes through as drawn. -/
theorem toe_keeps {lo hi l : ℝ} (h : lo < hi) (hl : hi ≤ l) : toe lo hi l = l := by
  unfold toe smooth clamp01 ease
  have hk : 0 < hi - lo := sub_pos.mpr h
  have h1 : 1 ≤ (l - lo) / (hi - lo) := (one_le_div hk).mpr (by linarith)
  rw [min_eq_left h1, max_eq_right zero_le_one]
  ring

/-- At or under its foot, it is black. -/
theorem toe_black {lo hi l : ℝ} (h : lo < hi) (hl : l ≤ lo) : toe lo hi l = 0 := by
  unfold toe smooth clamp01 ease
  have hk : 0 < hi - lo := sub_pos.mpr h
  have h0 : (l - lo) / (hi - lo) ≤ 0 := div_nonpos_of_nonpos_of_nonneg (by linarith) hk.le
  rw [min_eq_right (h0.trans zero_le_one), max_eq_left h0]
  ring

/-- It never lights what it is given, nor takes it under black. -/
theorem toe_bounds {lo hi l : ℝ} (hl : 0 ≤ l) : 0 ≤ toe lo hi l ∧ toe lo hi l ≤ l := by
  unfold toe
  obtain ⟨s0, s1⟩ := smooth_bounds lo hi l
  exact ⟨mul_nonneg hl s0, mul_le_of_le_one_right hl s1⟩

/-- `MAP_LENS.toe` (`[0.0005, 0.004]`) leaves the sky's dark between the stars,
`vec3(0.0035, 0.005, 0.011)` as a luminance, as drawn. -/
theorem dark_kept :
    toe 0.0005 0.004 (0.2126 * 0.0035 + 0.7152 * 0.005 + 0.0722 * 0.011) =
      0.2126 * 0.0035 + 0.7152 * 0.005 + 0.0722 * 0.011 :=
  toe_keeps (by norm_num) (by norm_num)

end

end Sky
