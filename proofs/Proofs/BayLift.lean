module

public import Proofs.Curve

/-!
# A landing carried down the lift, proved

A home bay's landing (`src/components/universe/places/`), stated over the reals with its
constants as variables, and proved.

The deck's camera (`dockRun.js`'s `trackView`) asks for a lens the ship fills `fill` of
(`SHOT.track.fill`): a half angle of `arctan (z / (fill · d))` for a ship of radius `z`, `d`
off, held between `LENS.long` and `LENS.bay`. A ship of radius `z`, `d` off, through a lens whose
half angle's tangent is `t`, takes `z / (d · t)` of the picture's height (`span`):

* `span_lens`: through the lens asked for, the ship is `fill` of the picture, however far it is;
* `long_keeps_small`: held at a wider lens than asked (the long lens's limit, a ship still far),
  it is no more than `fill`: the limit never makes it larger than meant;
* `bay_keeps_large`: held at a narrower one (the bay's own lens, a ship come near), it is at
  least `fill`;
* `still_bounds`, `still_long`: the share of the look kept off the ship (`still`) is between
  nothing and `c` (0.3), and nothing through the longest lens: the look is on the ship there.

The ship on the lift (`bayEntry.js`'s `liftRest`) is left as it stopped by `left`, all of it going
down and on the pad, and `1 − smooth (k / LEVEL)` of it `k` of the way back up:

* `left_start`: the way up begins with the ship as it lay, so nothing jumps as the lift starts;
* `left_squared`: from `LEVEL` of the way up it is square;
* `left_bounds`, `left_anti`: it is a share, and only ever squarer;
* `pose_le`: its yaw, list and pitch are never more than as it stopped;
* `off_le`: it is never further off the deck's middle than the deck has room for.

The deck in its well (`dockStates.js`'s `bayAt`): `sink` is `ease (span t [a, b])`, the
smoothstep of the share of `[a, b]` gone, going down, and one less it coming up (`clamp_comm`:
`span` holds the share to [0, 1] in the other order from `Curve.clamp01`'s `max 0 (min 1 x)`,
and it is the same share):

* `sink_down`, `rise_starts_down`: by the end of its seconds the deck is all the way down, and
  the way up starts from all the way down: the lift's ride is cut to and from the same place;
* `rise_up`: by the end of its seconds it is level with the bay's deck again;
* `sink_bounds`, `sink_mono`: it is a share, and never comes back up while going down.

The doors' shot (`dockRun.js`'s `doorsShot`) tilts by
`min (level + low · ℓ) (door − (1 − high) · ℓ)` for a half lens `ℓ`, the ship at the angle
`level` and the doors' middle at `door` (the code's `over`):

* `ship_in`: the ship is in the picture, whatever the lens;
* `doors_in`: so is the doors' middle, once the lens is at least `(door − level) / (low + high)`.

Outside these, held by the tests beside the code: the tilt's floor (the camera never looks
down), and a lens held at `LENS.wide` short of what the doors ask (a ship set down by the mouth:
the ship is kept, the doors' line may leave the picture's head).
-/

namespace BayLift

public section

/-! ## The deck camera's lens (`trackView`) -/

/-- The share of the picture's height a ship of radius `z` takes, `d` off, through a lens whose half
angle's tangent is `t`. -/
noncomputable def span (z d t : ℝ) : ℝ := z / (d * t)

/-- The tangent of the half angle `trackView` asks for: `atan2(z, fill · d)`. -/
noncomputable def lens (z fill d : ℝ) : ℝ := z / (fill * d)

theorem span_lens {z fill d : ℝ} (hz : 0 < z) (hf : 0 < fill) (hd : 0 < d) :
    span z d (lens z fill d) = fill := by
  unfold span lens
  field_simp

theorem span_le {z fill d t : ℝ} (hf : 0 < fill) (hd : 0 < d) (ht : 0 < t)
    (h : lens z fill d ≤ t) : span z d t ≤ fill := by
  unfold span
  unfold lens at h
  rw [div_le_iff₀ (mul_pos hf hd)] at h
  rw [div_le_iff₀ (mul_pos hd ht)]
  nlinarith

theorem span_ge {z fill d t : ℝ} (hf : 0 < fill) (hd : 0 < d) (ht : 0 < t)
    (h : t ≤ lens z fill d) : fill ≤ span z d t := by
  unfold span
  unfold lens at h
  rw [le_div_iff₀ (mul_pos hf hd)] at h
  rw [le_div_iff₀ (mul_pos hd ht)]
  nlinarith

/-- The lens asked for is a half angle whose tangent is `lens`. -/
theorem tan_asked (z fill d : ℝ) : Real.tan (Real.arctan (lens z fill d)) = lens z fill d :=
  Real.tan_arctan _

/-- Held at a half angle `a` no narrower than asked (`LENS.long`), the ship is no more than
`fill`. -/
theorem long_keeps_small {z fill d a : ℝ} (hz : 0 < z) (hf : 0 < fill) (hd : 0 < d)
    (ha : a < Real.pi / 2) (h : Real.arctan (lens z fill d) ≤ a) :
    span z d (Real.tan a) ≤ fill := by
  have hl : 0 < lens z fill d := div_pos hz (mul_pos hf hd)
  have hle : lens z fill d ≤ Real.tan a := by
    rw [← tan_asked z fill d]
    rcases h.eq_or_lt with h | h
    · rw [h]
    · exact (Real.tan_lt_tan_of_lt_of_lt_pi_div_two (Real.neg_pi_div_two_lt_arctan _) ha h).le
  exact span_le hf hd (lt_of_lt_of_le hl hle) hle

/-- Held at a half angle `a` no wider than asked (`LENS.bay`), the ship is at least `fill`. -/
theorem bay_keeps_large {z fill d a : ℝ} (hf : 0 < fill) (hd : 0 < d)
    (ha : 0 < a) (h : a ≤ Real.arctan (lens z fill d)) :
    fill ≤ span z d (Real.tan a) := by
  have ha2 : a < Real.pi / 2 := lt_of_le_of_lt h (Real.arctan_lt_pi_div_two _)
  have hle : Real.tan a ≤ lens z fill d := by
    rw [← tan_asked z fill d]
    rcases h.eq_or_lt with h | h
    · rw [h]
    · exact (Real.tan_lt_tan_of_lt_of_lt_pi_div_two (by linarith [Real.pi_pos])
        (Real.arctan_lt_pi_div_two _) h).le
  exact span_ge hf hd (Real.tan_pos_of_pos_of_lt_pi_div_two ha ha2) hle

/-- The share of the look kept where the ship will lie, not on the ship (`c` is 0.3). -/
noncomputable def still (c fov long bay : ℝ) : ℝ := c * (fov - long) / (bay - long)

theorem still_bounds {c fov long bay : ℝ} (hc : 0 ≤ c) (hlb : long < bay) (h0 : long ≤ fov)
    (h1 : fov ≤ bay) : 0 ≤ still c fov long bay ∧ still c fov long bay ≤ c := by
  unfold still
  have hb : 0 < bay - long := sub_pos.mpr hlb
  constructor
  · exact div_nonneg (mul_nonneg hc (sub_nonneg.mpr h0)) hb.le
  · rw [div_le_iff₀ hb]
    nlinarith

theorem still_long (c long bay : ℝ) : still c long long bay = 0 := by
  unfold still
  simp

/-! ## The ship on the lift (`liftRest`) -/

/-- How much of the way it stopped the ship still lies, `k` of the way back up. -/
noncomputable def left (k level : ℝ) : ℝ := 1 - Curve.smooth (k / level)

theorem left_start (level : ℝ) : left 0 level = 1 := by
  unfold left
  rw [zero_div, Curve.smooth_zero le_rfl]
  ring

theorem left_squared {k level : ℝ} (hl : 0 < level) (h : level ≤ k) : left k level = 0 := by
  unfold left
  rw [Curve.smooth_one ((one_le_div₀ hl).mpr h)]
  ring

theorem left_bounds (k level : ℝ) : 0 ≤ left k level ∧ left k level ≤ 1 := by
  unfold left
  have := Curve.smooth_bounds (k / level)
  constructor <;> linarith [this.1, this.2]

theorem left_anti {k₁ k₂ level : ℝ} (hl : 0 < level) (h : k₁ ≤ k₂) :
    left k₂ level ≤ left k₁ level := by
  unfold left
  have := Curve.smooth_mono (div_le_div_of_nonneg_right h hl.le)
  linarith

/-- A yaw, a list or a pitch, eased by `left`, is never more than as the ship stopped. -/
theorem pose_le (a : ℝ) {l : ℝ} (h0 : 0 ≤ l) (h1 : l ≤ 1) : |a * l| ≤ |a| := by
  rw [abs_mul, abs_of_nonneg h0]
  exact mul_le_of_le_one_right (abs_nonneg a) h1

/-- How far off the deck's middle the ship lies: its share of the bay's width, of the deck's
room. -/
noncomputable def off (across r room l : ℝ) : ℝ :=
  max (-1) (min 1 (across / r)) * max 0 room * l

theorem off_le (across r room : ℝ) {l : ℝ} (h0 : 0 ≤ l) (h1 : l ≤ 1) :
    |off across r room l| ≤ max 0 room := by
  unfold off
  have hr : 0 ≤ max 0 room := le_max_left _ _
  have hs : |max (-1) (min 1 (across / r))| ≤ 1 := by
    rw [abs_le]
    exact ⟨le_max_left _ _, max_le (by norm_num) (min_le_left _ _)⟩
  rw [abs_mul, abs_mul, abs_of_nonneg hr, abs_of_nonneg h0]
  calc |max (-1) (min 1 (across / r))| * max 0 room * l
      ≤ 1 * max 0 room * 1 := by
        apply mul_le_mul _ h1 h0 (by positivity)
        exact mul_le_mul_of_nonneg_right hs hr
    _ = max 0 room := by ring

/-! ## The deck in its well (`bayAt`'s `sink`) -/

/-- `dockStates.js`'s `span` holds a share to [0, 1] the other way round from `Curve.clamp01`'s
body: the same share. -/
theorem clamp_comm (x : ℝ) : min 1 (max 0 x) = max 0 (min 1 x) := by
  rcases le_total x 0 with h | h
  · rw [max_eq_left h, min_eq_right zero_le_one, min_eq_right (by linarith : x ≤ 1),
      max_eq_left h]
  · rw [max_eq_right h]
    rcases le_total x 1 with h1 | h1
    · rw [min_eq_right h1, max_eq_right h]
    · rw [min_eq_left h1, max_eq_right zero_le_one]

/-- The deck going down over the seconds `[a, b]`: 0 level with the bay's deck, 1 down in its
well. -/
noncomputable def sink (t a b : ℝ) : ℝ := Curve.smooth ((t - a) / (b - a))

/-- The deck coming back up over `[a, b]`. -/
noncomputable def rise (t a b : ℝ) : ℝ := 1 - sink t a b

theorem sink_bounds (t a b : ℝ) : 0 ≤ sink t a b ∧ sink t a b ≤ 1 := Curve.smooth_bounds _

theorem sink_mono {t₁ t₂ a b : ℝ} (hab : a < b) (h : t₁ ≤ t₂) : sink t₁ a b ≤ sink t₂ a b := by
  unfold sink
  apply Curve.smooth_mono
  apply div_le_div_of_nonneg_right _ (sub_pos.mpr hab).le
  linarith

theorem sink_level {t a b : ℝ} (hab : a < b) (h : t ≤ a) : sink t a b = 0 := by
  unfold sink
  exact Curve.smooth_zero (div_nonpos_of_nonpos_of_nonneg (by linarith) (sub_pos.mpr hab).le)

theorem sink_down {t a b : ℝ} (hab : a < b) (h : b ≤ t) : sink t a b = 1 := by
  unfold sink
  apply Curve.smooth_one
  rw [one_le_div₀ (sub_pos.mpr hab)]
  linarith

theorem rise_starts_down {t a b : ℝ} (hab : a < b) (h : t ≤ a) : rise t a b = 1 := by
  unfold rise
  rw [sink_level hab h]
  ring

theorem rise_up {t a b : ℝ} (hab : a < b) (h : b ≤ t) : rise t a b = 0 := by
  unfold rise
  rw [sink_down hab h]
  ring

/-! ## The doors' shot (`doorsShot`) -/

/-- How far up the camera looks: as far as keeps the ship in the picture's foot, and no further
than puts the doors' middle where it is wanted. -/
noncomputable def tilt (level door low high l : ℝ) : ℝ :=
  min (level + low * l) (door - (1 - high) * l)

theorem ship_in {level door low high l : ℝ} (hlo : level ≤ door) (hl : 0 ≤ l) (hlow0 : 0 ≤ low)
    (hlow1 : low ≤ 1) (hhigh0 : 0 ≤ high) : |level - tilt level door low high l| ≤ l := by
  unfold tilt
  rw [abs_le]
  constructor
  · have := min_le_left (level + low * l) (door - (1 - high) * l)
    nlinarith
  · rcases min_choice (level + low * l) (door - (1 - high) * l) with h | h <;> rw [h] <;> nlinarith

theorem doors_in {level door low high l : ℝ} (hl : 0 ≤ l) (hhigh0 : 0 ≤ high)
    (hhigh1 : high ≤ 1) (hneed : door - level ≤ (low + high) * l) :
    |door - tilt level door low high l| ≤ l := by
  unfold tilt
  rw [abs_le]
  constructor
  · have := min_le_right (level + low * l) (door - (1 - high) * l)
    nlinarith
  · rcases min_choice (level + low * l) (door - (1 - high) * l) with h | h <;> rw [h] <;> nlinarith

end

end BayLift
