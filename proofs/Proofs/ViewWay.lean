module

public import Mathlib

/-!
# The way between the two views, proved

The veil between the classic site and the universe map lifts on a drawn frame
(`src/lib/viewWay.js`'s `liftAt`): `min most (max (started + cover) (drawn + settle))`, `most`
being `started + WAY.most`, or `started + WAY.making` while the map is made under it. The classic
page's scroll is kept across a visit to the map from its own section's top (`keepScroll`,
`scrollFor`). Stated over the reals and proved:

* `lift_ge_cover`: the veil never lifts before it has covered the page, whenever the view drew;
* `lift_le_most`: nor after its longest, whenever the view drew, or if it never does;
* `lift_after_drawn`: a view drawn with time to spare is lifted on no sooner than `settle` after
  its drawn frame, so the veil never lifts on a frame not yet drawn;
* `lift_on_drawn`: and, once the cover is whole, exactly `settle` after it: a wait on a picture,
  not on a clock;
* `lift_mono`: a view that draws later is never lifted on sooner;
* `making_waits_longer`: a map still being made is waited on at least as long as any other view;
* `scroll_same`, `scroll_offset`: a page kept `y − top` down its section is given back at
  `topNow + (y − top)`, which is `y` itself where the section has not moved, and as far down
  the section wherever it now begins; nothing is kept at or above the section's top
  (`nothing_at_top`).
-/

namespace ViewWay

public section

/-- `viewWay.js`'s `liftAt` once the view has drawn. -/
noncomputable def liftAt (started cover settle most drawn : ℝ) : ℝ :=
  min (started + most) (max (started + cover) (drawn + settle))

theorem lift_ge_cover {started cover settle most drawn : ℝ} (h : cover ≤ most) :
    started + cover ≤ liftAt started cover settle most drawn := by
  unfold liftAt
  exact le_min (by linarith) (le_max_left _ _)

theorem lift_le_most (started cover settle most drawn : ℝ) :
    liftAt started cover settle most drawn ≤ started + most := by
  unfold liftAt
  exact min_le_left _ _

theorem lift_after_drawn {started cover settle most drawn : ℝ}
    (h : drawn + settle ≤ started + most) :
    drawn + settle ≤ liftAt started cover settle most drawn := by
  unfold liftAt
  exact le_min h (le_max_right _ _)

theorem lift_on_drawn {started cover settle most drawn : ℝ}
    (hc : started + cover ≤ drawn + settle) (hm : drawn + settle ≤ started + most) :
    liftAt started cover settle most drawn = drawn + settle := by
  unfold liftAt
  rw [max_eq_right hc, min_eq_right hm]

theorem lift_mono (started cover settle most : ℝ) {d₁ d₂ : ℝ} (h : d₁ ≤ d₂) :
    liftAt started cover settle most d₁ ≤ liftAt started cover settle most d₂ := by
  unfold liftAt
  exact min_le_min le_rfl (max_le_max le_rfl (by linarith))

theorem making_waits_longer (started cover settle drawn : ℝ) {most making : ℝ}
    (h : most ≤ making) :
    liftAt started cover settle most drawn ≤ liftAt started cover settle making drawn := by
  unfold liftAt
  exact min_le_min (by linarith) le_rfl

/-- `keepScroll`'s offset down the page's own section, and `scrollFor`'s way back. -/
def kept (y top : ℝ) : ℝ := y - top

def back (topNow by' : ℝ) : ℝ := topNow + by'

theorem scroll_same (y top : ℝ) : back top (kept y top) = y := by
  unfold back kept
  ring

theorem scroll_offset (y top topNow : ℝ) : back topNow (kept y top) - topNow = y - top := by
  unfold back kept
  ring

theorem nothing_at_top {y top : ℝ} (h : y ≤ top) : kept y top ≤ 0 := by
  unfold kept
  linarith

end

end ViewWay
