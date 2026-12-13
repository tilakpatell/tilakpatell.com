module

public import Proofs.Arrive

/-!
# The incursion's distances, proved

The Doomsday page's masthead: two Earths as near each other as the clock says
(`src/components/avengers/incursion/rules.js`). Its rules over the reals, the constants as
variables (`TOUCH`, `FAR`, `FROM`, `APPROACH`, an effect's `from` and `span`), and proved:

* `gapOf_bounds`, `gapOf_zero`, `gapOf_one`, `gapOf_mono`: the gap between the two surfaces
  lies between the touch and the furthest, is the touch with nothing held and the furthest with
  everything, and only widens as more fronts are held, whatever number it is handed;
* `ramp_bounds`, `ramp_anti`, `ramp_off`, `ramp_whole`: each effect of the collision (the air
  meeting, the tide, the drag, the dark, the cracks, the melt, the debris) lies in [0, 1], is
  nothing at its `from` and whole a `span` in, and only grows as the gap closes;
* `approach_between`, `approach_start`, `approach_lands`, `approach_anti`: the arrival starts at
  `FROM`, lands on the reading and never goes past it, only closing.

`rules.js`'s `clamp01` and `ease` are this file's own copies of `Arrive.clamp01` and
`Arrive.ease` (whose bodies are that module's), and its arrival's `1 − (1 − k)³` is one less
`Arrive.late`, whose lemmas this file uses.
-/

namespace Incursion

public section

/-! ## The clamp and the ease (`clamp01`, `ease`) -/

/-- `Math.min(1, Math.max(0, v))`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

theorem clamp01_zero : clamp01 0 = 0 := by
  unfold clamp01
  rw [min_eq_right zero_le_one]
  exact max_self 0

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h]
  exact max_eq_right zero_le_one

/-- The smoothstep's cubic, on `t` already in [0, 1]. -/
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

/-! ## The gap for a reading (`gapOf`) -/

/-- `gapOf(sep)`: from `touch` to `far` along the smoothstep of the clamped separation. -/
def gapOf (touch far sep : ℝ) : ℝ := touch + (far - touch) * ease (clamp01 sep)

theorem ease_clamp_bounds (x : ℝ) : 0 ≤ ease (clamp01 x) ∧ ease (clamp01 x) ≤ 1 :=
  ease_bounds (clamp01_nonneg x) (clamp01_le_one x)

theorem gapOf_bounds {touch far : ℝ} (h : touch ≤ far) (sep : ℝ) :
    touch ≤ gapOf touch far sep ∧ gapOf touch far sep ≤ far := by
  unfold gapOf
  obtain ⟨h0, h1⟩ := ease_clamp_bounds sep
  have hd : 0 ≤ far - touch := sub_nonneg.mpr h
  constructor
  · nlinarith [mul_nonneg hd h0]
  · nlinarith [mul_nonneg hd (sub_nonneg.mpr h1)]

theorem gapOf_zero (touch far : ℝ) : gapOf touch far 0 = touch := by
  unfold gapOf
  rw [clamp01_zero]
  unfold ease
  ring

theorem gapOf_one (touch far : ℝ) : gapOf touch far 1 = far := by
  unfold gapOf
  rw [clamp01_of_one_le (le_refl 1)]
  unfold ease
  ring

theorem gapOf_mono {touch far : ℝ} (h : touch ≤ far) {a b : ℝ} (hab : a ≤ b) :
    gapOf touch far a ≤ gapOf touch far b := by
  unfold gapOf
  have he : ease (clamp01 a) ≤ ease (clamp01 b) :=
    ease_mono (clamp01_nonneg a) (clamp01_mono hab) (clamp01_le_one b)
  have hd : 0 ≤ far - touch := sub_nonneg.mpr h
  nlinarith [mul_le_mul_of_nonneg_left he hd]

/-! ## An effect of the collision (`ramp`) -/

/-- `ramp(gap, from, span)`: nothing at `from`, whole `span` in, clamped. -/
noncomputable def ramp (fr span gap : ℝ) : ℝ := clamp01 ((fr - gap) / span)

theorem ramp_bounds (fr span gap : ℝ) : 0 ≤ ramp fr span gap ∧ ramp fr span gap ≤ 1 :=
  ⟨clamp01_nonneg _, clamp01_le_one _⟩

theorem ramp_anti {fr span : ℝ} (hs : 0 < span) {g h : ℝ} (hgh : g ≤ h) :
    ramp fr span h ≤ ramp fr span g := by
  unfold ramp
  apply clamp01_mono
  apply div_le_div_of_nonneg_right _ hs.le
  linarith

theorem ramp_off {fr span gap : ℝ} (h : fr ≤ gap) (hs : 0 < span) : ramp fr span gap = 0 := by
  unfold ramp clamp01
  have : (fr - gap) / span ≤ 0 := div_nonpos_of_nonpos_of_nonneg (by linarith) hs.le
  rw [min_eq_right (le_trans this zero_le_one)]
  exact max_eq_left this

theorem ramp_whole {fr span gap : ℝ} (hs : 0 < span) (h : gap ≤ fr - span) :
    ramp fr span gap = 1 := by
  unfold ramp
  apply clamp01_of_one_le
  rw [le_div_iff₀ hs]
  linarith

/-! ## The arrival (`approachGap`) -/

/-- `approachGap(t, dest)`: from `FROM` to the reading `dest` by `1 − (1 − k)³` of the time
gone, which is `dest + (FROM − dest) · late`. -/
noncomputable def approach (fromG time dest t : ℝ) : ℝ :=
  fromG + (dest - fromG) * (1 - Arrive.late time t)

theorem approach_eq (fromG time dest t : ℝ) :
    approach fromG time dest t = dest + (fromG - dest) * Arrive.late time t := by
  unfold approach
  ring

theorem approach_between {fromG dest : ℝ} (h : dest ≤ fromG) (time t : ℝ) :
    dest ≤ approach fromG time dest t ∧ approach fromG time dest t ≤ fromG := by
  rw [approach_eq]
  obtain ⟨l0, l1⟩ := Arrive.late_bounds time t
  have hd : 0 ≤ fromG - dest := sub_nonneg.mpr h
  constructor
  · nlinarith [mul_nonneg hd l0]
  · nlinarith [mul_nonneg hd (sub_nonneg.mpr l1)]

theorem approach_start (fromG time dest : ℝ) : approach fromG time dest 0 = fromG := by
  rw [approach_eq, Arrive.late_start]
  ring

theorem approach_lands {fromG time dest t : ℝ} (ht : 0 < time) (h : time ≤ t) :
    approach fromG time dest t = dest := by
  rw [approach_eq, Arrive.late_done ht h]
  ring

theorem approach_anti {fromG time dest : ℝ} (h : dest ≤ fromG) (ht : 0 < time) {a b : ℝ}
    (hab : a ≤ b) :
    approach fromG time dest b ≤ approach fromG time dest a := by
  rw [approach_eq, approach_eq]
  have hl := Arrive.late_anti ht hab
  have hd : 0 ≤ fromG - dest := sub_nonneg.mpr h
  nlinarith [mul_le_mul_of_nonneg_left hl hd]

end

end Incursion
