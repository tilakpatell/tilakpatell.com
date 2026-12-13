module

public import Proofs.Curve

/-!
# A landing carried up the lift, proved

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

The deck under the ship (`dockStates.js`'s `bayAt`). A home bay hangs under its station, so the
lift goes up: `hoist` is the square of the share of `[a, b]` gone (`share`, held to [0, 1];
`clamp_comm`: `span` holds it in the other order from `Curve.clamp01`'s `max 0 (min 1 x)`, and it
is the same share), `lower` the square of the share left, coming back down:

* `hoist_floor`, `hoist_top`: the deck is on the bay's floor until its seconds start and all the
  way up by their end, and `lower_starts_top`: the way down starts from all the way up, so the
  lift's ride is cut to and from the same place;
* `lower_down`: by the end of its seconds the deck is on the bay's floor again;
* `hoist_bounds`, `hoist_mono`, `lower_anti`: it is a share, never comes back down while going up,
  and never goes back up while coming down.

A seal that fails with the deck `p` of the way up lets it down by `failed`, `p · (1 − smooth k)`:

* `fail_from`: it starts from `p`, where the deck had got to: the ship is not put anywhere in one
  frame, neither back on the floor nor up at the top;
* `fail_down`, `fail_bounds`, `fail_anti`: it ends on the floor, is never over `p` nor under the
  floor, and only ever goes down;
* `fail_floor`: a ship whose deck had not left the floor stays on it.

The camera goes up with the ship (`dockRun.js`'s `hoistShot`): `ride` of the way, and looks up
after it by `follow` of the rest:

* `ride_keeps`: the ship is over where the camera looks by `(1 − ride) · (1 − follow)` of how far
  it has been lifted: never under it, and never more than the lift itself over it.

The stop past the mouth (`bayEntry.js`'s `settleAt`): `skid`, `D · (1 − (1 − u)ⁿ⁺¹)` in, at the
pace `pace`, `(n + 1) · D / T · (1 − u)ⁿ`, with `n` `v · T / D − 1` (`settleOf`):

* `skid_mouth`: it crosses the mouth at `v`, the speed it came at, however long `T` it is given
  to stop in: no jump in its speed there;
* `skid_starts`, `skid_stops`: it starts at the mouth and stops `D` in;
* `skid_on`, `skid_bounds`: it only ever goes on in, and never past `D`;
* `skid_even`: with `n` 1 it is braked evenly, `D · (2u − u²)`, and `skid_shape`: given at least
  the seconds that takes, `n` is 1 or more (the code's floor on it never bites then).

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

/-! ## The deck under the ship (`bayAt`'s `hoist`) -/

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

/-- The share of the seconds `[a, b]` gone by `t`, held to [0, 1]. -/
noncomputable def share (t a b : ℝ) : ℝ := max 0 (min 1 ((t - a) / (b - a)))

theorem share_bounds (t a b : ℝ) : 0 ≤ share t a b ∧ share t a b ≤ 1 :=
  ⟨le_max_left _ _, max_le zero_le_one (min_le_left _ _)⟩

theorem share_mono {t₁ t₂ a b : ℝ} (hab : a < b) (h : t₁ ≤ t₂) : share t₁ a b ≤ share t₂ a b := by
  unfold share
  apply max_le_max le_rfl
  apply min_le_min le_rfl
  apply div_le_div_of_nonneg_right _ (sub_pos.mpr hab).le
  linarith

theorem share_zero {t a b : ℝ} (hab : a < b) (h : t ≤ a) : share t a b = 0 := by
  unfold share
  have : (t - a) / (b - a) ≤ 0 :=
    div_nonpos_of_nonpos_of_nonneg (by linarith) (sub_pos.mpr hab).le
  rw [min_eq_right (by linarith), max_eq_left this]

theorem share_one {t a b : ℝ} (hab : a < b) (h : b ≤ t) : share t a b = 1 := by
  unfold share
  have : 1 ≤ (t - a) / (b - a) := by
    rw [one_le_div₀ (sub_pos.mpr hab)]
    linarith
  rw [min_eq_left this, max_eq_right zero_le_one]

/-- The deck going up over the seconds `[a, b]`, gathering way: 0 on the bay's floor, 1 as far up
as the bay shows it. -/
noncomputable def hoist (t a b : ℝ) : ℝ := share t a b ^ 2

/-- The deck coming back down over `[a, b]`, slowing onto the floor. -/
noncomputable def lower (t a b : ℝ) : ℝ := (1 - share t a b) ^ 2

theorem hoist_bounds (t a b : ℝ) : 0 ≤ hoist t a b ∧ hoist t a b ≤ 1 := by
  unfold hoist
  have h := share_bounds t a b
  exact ⟨sq_nonneg _, by nlinarith [h.1, h.2]⟩

theorem hoist_mono {t₁ t₂ a b : ℝ} (hab : a < b) (h : t₁ ≤ t₂) : hoist t₁ a b ≤ hoist t₂ a b := by
  unfold hoist
  have h1 := share_bounds t₁ a b
  have := share_mono hab h
  nlinarith [h1.1]

theorem hoist_floor {t a b : ℝ} (hab : a < b) (h : t ≤ a) : hoist t a b = 0 := by
  unfold hoist
  rw [share_zero hab h]
  ring

theorem hoist_top {t a b : ℝ} (hab : a < b) (h : b ≤ t) : hoist t a b = 1 := by
  unfold hoist
  rw [share_one hab h]
  ring

theorem lower_starts_top {t a b : ℝ} (hab : a < b) (h : t ≤ a) : lower t a b = 1 := by
  unfold lower
  rw [share_zero hab h]
  ring

theorem lower_down {t a b : ℝ} (hab : a < b) (h : b ≤ t) : lower t a b = 0 := by
  unfold lower
  rw [share_one hab h]
  ring

theorem lower_anti {t₁ t₂ a b : ℝ} (hab : a < b) (h : t₁ ≤ t₂) : lower t₂ a b ≤ lower t₁ a b := by
  unfold lower
  have h2 := share_bounds t₂ a b
  have := share_mono hab h
  nlinarith [h2.2]

/-- A seal that failed with its deck `p` of the way up: let down over `[a, b]`, eased. -/
noncomputable def failed (p t a b : ℝ) : ℝ := p * (1 - Curve.smooth ((t - a) / (b - a)))

theorem fail_from {p t a b : ℝ} (hab : a < b) (h : t ≤ a) : failed p t a b = p := by
  unfold failed
  rw [Curve.smooth_zero (div_nonpos_of_nonpos_of_nonneg (by linarith) (sub_pos.mpr hab).le)]
  ring

theorem fail_down {p t a b : ℝ} (hab : a < b) (h : b ≤ t) : failed p t a b = 0 := by
  unfold failed
  have : 1 ≤ (t - a) / (b - a) := by
    rw [one_le_div₀ (sub_pos.mpr hab)]
    linarith
  rw [Curve.smooth_one this]
  ring

theorem fail_bounds {p : ℝ} (t a b : ℝ) (hp : 0 ≤ p) :
    0 ≤ failed p t a b ∧ failed p t a b ≤ p := by
  unfold failed
  have h := Curve.smooth_bounds ((t - a) / (b - a))
  constructor
  · exact mul_nonneg hp (by linarith [h.2])
  · nlinarith [h.1]

theorem fail_anti {p t₁ t₂ a b : ℝ} (hp : 0 ≤ p) (hab : a < b) (h : t₁ ≤ t₂) :
    failed p t₂ a b ≤ failed p t₁ a b := by
  unfold failed
  have : Curve.smooth ((t₁ - a) / (b - a)) ≤ Curve.smooth ((t₂ - a) / (b - a)) := by
    apply Curve.smooth_mono
    apply div_le_div_of_nonneg_right _ (sub_pos.mpr hab).le
    linarith
  nlinarith

theorem fail_floor (t a b : ℝ) : failed 0 t a b = 0 := by
  unfold failed
  ring

/-! ## The camera going up with it (`hoistShot`) -/

/-- How far over where the camera looks a ship lifted `lift` is: the camera gone up `ride` of the
way, looking up after it by `follow` of the rest. -/
noncomputable def above (ride follow lift : ℝ) : ℝ :=
  lift - (ride * lift + follow * (lift - ride * lift))

theorem ride_keeps {ride follow lift : ℝ} (hr0 : 0 ≤ ride) (hr1 : ride ≤ 1) (hf0 : 0 ≤ follow)
    (hf1 : follow ≤ 1) (hl : 0 ≤ lift) :
    above ride follow lift = (1 - ride) * (1 - follow) * lift ∧ 0 ≤ above ride follow lift ∧
      above ride follow lift ≤ lift := by
  have he : above ride follow lift = (1 - ride) * (1 - follow) * lift := by
    unfold above
    ring
  have h1 : 0 ≤ (1 - ride) * (1 - follow) := mul_nonneg (by linarith) (by linarith)
  have h2 : (1 - ride) * (1 - follow) ≤ 1 := by nlinarith
  refine ⟨he, ?_, ?_⟩
  · rw [he]
    exact mul_nonneg h1 hl
  · rw [he]
    nlinarith

/-! ## The stop past the mouth (`settleAt`) -/

/-- How far in past the mouth the ship is, `u` of the way through its stop: `D` in all, its
braking shaped by `n`. -/
noncomputable def skid (D n u : ℝ) : ℝ := D * (1 - (1 - u) ^ (n + 1))

/-- Its speed there, the stop given `T` seconds. -/
noncomputable def pace (D T n u : ℝ) : ℝ := (n + 1) * D / T * (1 - u) ^ n

theorem skid_mouth {v D T : ℝ} (hD : D ≠ 0) (hT : T ≠ 0) : pace D T (v * T / D - 1) 0 = v := by
  unfold pace
  rw [sub_zero, Real.one_rpow]
  field_simp
  ring

theorem skid_starts (D n : ℝ) : skid D n 0 = 0 := by
  unfold skid
  rw [sub_zero, Real.one_rpow]
  ring

theorem skid_stops (D : ℝ) {n : ℝ} (hn : 0 ≤ n) : skid D n 1 = D := by
  unfold skid
  rw [sub_self, Real.zero_rpow (by linarith : n + 1 ≠ 0)]
  ring

theorem skid_on {D n u₁ u₂ : ℝ} (hD : 0 ≤ D) (hn : 0 ≤ n) (h : u₁ ≤ u₂) (h1 : u₂ ≤ 1) :
    skid D n u₁ ≤ skid D n u₂ := by
  unfold skid
  have : (1 - u₂) ^ (n + 1) ≤ (1 - u₁) ^ (n + 1) :=
    Real.rpow_le_rpow (by linarith) (by linarith) (by linarith)
  nlinarith

theorem skid_bounds {D n u : ℝ} (hD : 0 ≤ D) (hn : 0 ≤ n) (h0 : 0 ≤ u) (h1 : u ≤ 1) :
    0 ≤ skid D n u ∧ skid D n u ≤ D := by
  constructor
  · rw [← skid_starts D n]
    exact skid_on hD hn h0 h1
  · have h := skid_on hD hn h1 le_rfl
    rwa [skid_stops D hn] at h

theorem skid_even (D u : ℝ) : skid D 1 u = D * (2 * u - u ^ 2) := by
  unfold skid
  rw [show (1 : ℝ) + 1 = 2 by norm_num, Real.rpow_two]
  ring

theorem skid_shape {v D T : ℝ} (hv : 0 < v) (hD : 0 < D) (h : 2 * D / v ≤ T) :
    1 ≤ v * T / D - 1 := by
  rw [div_le_iff₀ hv] at h
  rw [le_sub_iff_add_le, le_div_iff₀ hD]
  nlinarith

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
