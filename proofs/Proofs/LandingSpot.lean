module

public import Mathlib

/-!
# Where the ship comes down on a page, proved

A ship flown into a home station lands on that station's page
(`src/components/arrival/landingSpot.js`). How big she is drawn, the room her drawn-from point
has on the screen, and the cost that picks her ground, stated over the reals and proved:

* `size_bounds`: `hullSize`, a share of the screen's width clamped, is between its least and
  its most whatever the width;
* `near_in_room`: the place beside the title, clamped to the room, is in the room;
* `foot_inside`: a point in the room (`edge + left · size` to `width − edge − right · size`)
  keeps the footprint `edge` inside the screen on both sides; the same holds up and down;
* `foot_centred`: on a screen too small for the footprint the point is the room's middle, and
  the footprint is centred on the screen;
* `clear_first`: the cost is `cover · covered + way`, the way a share of the screen's diagonal
  (at most 1). Clear ground anywhere costs less than ground whose weighted cover is over
  `1 / cover`, however near the title that ground is;
* `decor_soft`: so decoration wholly covered (`WEIGHT.decor`, with `cover · decor > 1`) still
  loses to clear ground anywhere;
* `lighter_first`: at one place, the same share covered costs less the lighter the ground:
  decoration before words, words before a control, a control before a picture.
-/

namespace LandingSpot

public section

theorem size_bounds {share w least most : ℝ} (h : least ≤ most) :
    least ≤ max least (min most (share * w)) ∧ max least (min most (share * w)) ≤ most :=
  ⟨le_max_left _ _, max_le h (min_le_left _ _)⟩

theorem near_in_room {lo hi x : ℝ} (h : lo ≤ hi) :
    lo ≤ max lo (min hi x) ∧ max lo (min hi x) ≤ hi :=
  ⟨le_max_left _ _, max_le h (min_le_left _ _)⟩

theorem foot_inside {x edge left right size width : ℝ}
    (hlo : edge + left * size ≤ x) (hhi : x ≤ width - edge - right * size) :
    edge ≤ x - left * size ∧ x + right * size ≤ width - edge := by
  constructor <;> linarith

theorem foot_centred {edge left right size width : ℝ} :
    let x := ((edge + left * size) + (width - edge - right * size)) / 2
    ((x - left * size) + (x + right * size)) / 2 = width / 2 := by
  intro x
  simp only [x]
  ring

theorem clear_first {cover covered way far : ℝ} (hc : 0 < cover) (hcov : 1 / cover < covered)
    (hway : 0 ≤ way) (hfar : far ≤ 1) :
    cover * 0 + far < cover * covered + way := by
  have h : 1 < cover * covered := by
    have := mul_lt_mul_of_pos_left hcov hc
    rwa [mul_one_div_cancel (ne_of_gt hc)] at this
  linarith

theorem decor_soft {cover decor way far : ℝ} (hd : 1 < cover * decor)
    (hway : 0 ≤ way) (hfar : far ≤ 1) :
    cover * 0 + far < cover * (decor * 1) + way := by
  linarith

theorem lighter_first {cover light heavy share way : ℝ} (hc : 0 < cover) (hw : light < heavy)
    (hs : 0 < share) :
    cover * (light * share) + way < cover * (heavy * share) + way := by
  have := mul_lt_mul_of_pos_right hw hs
  have := mul_lt_mul_of_pos_left this hc
  linarith

end

end LandingSpot
