module

public import Mathlib

/-!
# C-137's arcade and its map, proved

Space Mortyball (`src/components/rickmorty/world/games/mortyball.js`) knocks Morty's head about
a field, and the corner map and the town map (`src/components/rickmorty/world/mapLook.js`) fit
the town to a canvas. What their rules keep, stated over the reals and proved:

* `paddleBounce`: off the cruiser (`bounceOff`) the head goes at the speed it came, whatever the
  offset, and it climbs: the offset held to [-1, 1] and the cruiser's widest angle `θ` under a
  right angle, it goes up at least `s cos θ`, never flatter than `θ` from straight up;
* `wallBounce`: a wall turns one of its velocity's parts round, and keeps its speed;
* `rampSpeed`: the head's speed (`speedAt`), its least `lo` and its most `hi` eased between by
  the Gromflomites knocked out, stays in [`lo`, `hi`] and never falls as more are knocked out;
* `fitInside`: `fitWindow`'s scale and origin put every point of an area inside the canvas, its
  padding `p` clear on every side;
* `windowInside`: `streetWindow`'s window round Morty, slid in from the hedges, stays inside the
  street;
* `sauceEases` and `sauceCrowds`: Szechuan Palace's sauce rush (`town/sauce.js`) eases its pace
  by how far through the rush it is (`paceOf`, held to [0, 1]): a call's patience and the gap
  between calls stay between their ends and never grow as the clock runs, and the tables calling
  at once stay between theirs and never fall.
-/

open Real

namespace Arcade

public section

/-- `clamp` in `mortyball.js`: `x` held between `lo` and `hi`. -/
def clamp (x lo hi : ℝ) : ℝ := max lo (min x hi)

theorem clamp_mem {x lo hi : ℝ} (h : lo ≤ hi) : lo ≤ clamp x lo hi ∧ clamp x lo hi ≤ hi := by
  unfold clamp
  exact ⟨le_max_left _ _, max_le h (min_le_right _ _)⟩

theorem clamp_mono {x y lo hi : ℝ} (h : x ≤ y) : clamp x lo hi ≤ clamp y lo hi := by
  unfold clamp
  exact max_le_max le_rfl (min_le_min h le_rfl)

/-- `bounceOff`'s velocity off the cruiser: across `s sin a`, up `s cos a` (the field's `y` runs
down, so the JS writes `vy = -s cos a`). -/
noncomputable def bounce (s a : ℝ) : ℝ × ℝ := (s * Real.sin a, s * Real.cos a)

/-- Whatever the angle, the head keeps its speed. -/
theorem bounce_speed (s a : ℝ) : (bounce s a).1 ^ 2 + (bounce s a).2 ^ 2 = s ^ 2 := by
  unfold bounce
  have h := Real.sin_sq_add_cos_sq a
  linear_combination s ^ 2 * h

/-- Off the cruiser with the offset `u` held to [-1, 1] and its widest angle `θ` under a right
angle, the head climbs at least `s cos θ`, and that is more than nothing. -/
theorem bounce_climbs {s u θ : ℝ} (hs : 0 < s) (hu : |u| ≤ 1) (hθ : 0 < θ) (hθ' : θ < π / 2) :
    s * Real.cos θ ≤ (bounce s (u * θ)).2 ∧ 0 < s * Real.cos θ := by
  unfold bounce
  have hpos : 0 < Real.cos θ := Real.cos_pos_of_mem_Ioo ⟨by linarith, hθ'⟩
  refine ⟨mul_le_mul_of_nonneg_left ?_ hs.le, mul_pos hs hpos⟩
  rw [← Real.cos_abs (u * θ)]
  have ha : |u * θ| ≤ θ := by
    rw [abs_mul, abs_of_pos hθ]
    exact mul_le_of_le_one_left hθ.le hu
  exact Real.cos_le_cos_of_nonneg_of_le_pi (abs_nonneg _) (by linarith) ha

/-- The offset `clamp offset (-1) 1` the JS bends the head by is in [-1, 1]. -/
theorem offset_held (o : ℝ) : |clamp o (-1) 1| ≤ 1 := by
  have h := clamp_mem (x := o) (show (-1 : ℝ) ≤ 1 by norm_num)
  exact abs_le.mpr h

/-- `paddleBounce`: off the cruiser, wherever the head lands on it, its speed is kept and it
climbs no flatter than `θ` from straight up. -/
theorem paddleBounce {s θ : ℝ} (o : ℝ) (hs : 0 < s) (hθ : 0 < θ) (hθ' : θ < π / 2) :
    (bounce s (clamp o (-1) 1 * θ)).1 ^ 2 + (bounce s (clamp o (-1) 1 * θ)).2 ^ 2 = s ^ 2 ∧
      s * Real.cos θ ≤ (bounce s (clamp o (-1) 1 * θ)).2 ∧ 0 < s * Real.cos θ :=
  ⟨bounce_speed _ _, bounce_climbs hs (offset_held o) hθ hθ'⟩

/-- `wallBounce`: a wall (or a Gromflomite's side) turns the head's across part round, its top
or bottom its up part; either way its speed is kept. -/
theorem wallBounce (vx vy : ℝ) :
    (-vx) ^ 2 + vy ^ 2 = vx ^ 2 + vy ^ 2 ∧ vx ^ 2 + (-vy) ^ 2 = vx ^ 2 + vy ^ 2 := by
  constructor <;> ring

/-- `speedAt`: `lo` eased to `hi` over the first `ramp` Gromflomites knocked out, then held. -/
noncomputable def speedAt (lo hi ramp b : ℝ) : ℝ := lo + (hi - lo) * clamp (b / ramp) 0 1

/-- `rampSpeed`: the head's speed stays between its least and its most, and never falls as more
Gromflomites are knocked out. -/
theorem rampSpeed {lo hi ramp b b' : ℝ} (hl : lo ≤ hi) (hr : 0 < ramp) (hb : b ≤ b') :
    (lo ≤ speedAt lo hi ramp b ∧ speedAt lo hi ramp b ≤ hi) ∧
      speedAt lo hi ramp b ≤ speedAt lo hi ramp b' := by
  unfold speedAt
  obtain ⟨h0, h1⟩ := clamp_mem (x := b / ramp) (show (0 : ℝ) ≤ 1 by norm_num)
  have hd : 0 ≤ hi - lo := by linarith
  refine ⟨⟨?_, ?_⟩, ?_⟩
  · nlinarith
  · nlinarith
  · have hk := clamp_mono (lo := 0) (hi := 1) (div_le_div_of_nonneg_right hb hr.le)
    nlinarith

/-- `fitWindow`'s scale: the area's span `a0`..`a1` and `b0`..`b1` within a canvas `w` by `h`,
padded `p`. -/
noncomputable def scale (w h p a0 a1 b0 b1 : ℝ) : ℝ :=
  min ((w - 2 * p) / (a1 - a0)) ((h - 2 * p) / (b1 - b0))

/-- One axis of the fit: a scale `k` no more than the room over the span puts every point of
the span inside the padded canvas, once its middle is at the canvas's middle. -/
theorem fit_axis {w p a0 a1 k x : ℝ} (ha : a0 < a1) (hk : 0 ≤ k)
    (hkw : k ≤ (w - 2 * p) / (a1 - a0)) (hx : a0 ≤ x ∧ x ≤ a1) :
    p ≤ (w / 2 - (a0 + a1) / 2 * k) + x * k ∧ (w / 2 - (a0 + a1) / 2 * k) + x * k ≤ w - p := by
  have hd : 0 < a1 - a0 := by linarith
  have hkw' : k * (a1 - a0) ≤ w - 2 * p := (le_div_iff₀ hd).mp hkw
  obtain ⟨hx0, hx1⟩ := hx
  constructor <;> nlinarith

/-- `fitInside`: every point of the area lands inside the canvas, `p` clear of every edge. -/
theorem fitInside {w h p a0 a1 b0 b1 x z : ℝ} (ha : a0 < a1) (hb : b0 < b1)
    (hw : 2 * p ≤ w) (hh : 2 * p ≤ h) (hx : a0 ≤ x ∧ x ≤ a1) (hz : b0 ≤ z ∧ z ≤ b1) :
    let k := scale w h p a0 a1 b0 b1
    (p ≤ (w / 2 - (a0 + a1) / 2 * k) + x * k ∧ (w / 2 - (a0 + a1) / 2 * k) + x * k ≤ w - p) ∧
      (p ≤ (h / 2 - (b0 + b1) / 2 * k) + z * k ∧ (h / 2 - (b0 + b1) / 2 * k) + z * k ≤ h - p) := by
  intro k
  have hk : 0 ≤ k :=
    le_min (div_nonneg (by linarith) (by linarith)) (div_nonneg (by linarith) (by linarith))
  exact ⟨fit_axis ha hk (min_le_left _ _) hx, fit_axis hb hk (min_le_right _ _) hz⟩

/-- `streetWindow` on one axis: the window `min wide (s1 - s0)` across, its middle Morty's `at`
slid in from the street's edges `s0` and `s1`. -/
noncomputable def middle (s0 s1 wide at' : ℝ) : ℝ :=
  min (s1 - min wide (s1 - s0) / 2) (max (s0 + min wide (s1 - s0) / 2) at')

/-- `windowInside`: the corner map's window never runs past the street, however wide it is asked
for and wherever Morty stands. -/
theorem windowInside (s0 s1 wide at' : ℝ) :
    s0 ≤ middle s0 s1 wide at' - min wide (s1 - s0) / 2 ∧
      middle s0 s1 wide at' + min wide (s1 - s0) / 2 ≤ s1 := by
  unfold middle
  set v := min wide (s1 - s0)
  have hv : v ≤ s1 - s0 := min_le_right _ _
  constructor
  · have : s0 + v / 2 ≤ min (s1 - v / 2) (max (s0 + v / 2) at') :=
      le_min (by linarith) (le_max_left _ _)
    linarith
  · have : min (s1 - v / 2) (max (s0 + v / 2) at') ≤ s1 - v / 2 := min_le_left _ _
    linarith

/-- `paceOf` in `town/sauce.js`: how far through a rush of `time` seconds `t` is, held to [0, 1]. -/
noncomputable def paceOf (t time : ℝ) : ℝ := min 1 (max 0 (t / time))

/-- `lerp` in `town/sauce.js`: from `a` to `b` by `k`. -/
def lerp (a b k : ℝ) : ℝ := a + (b - a) * k

theorem pace_mem (t time : ℝ) : 0 ≤ paceOf t time ∧ paceOf t time ≤ 1 :=
  ⟨le_min zero_le_one (le_max_left _ _), min_le_left _ _⟩

theorem pace_mono {t t' time : ℝ} (ht : 0 < time) (h : t ≤ t') : paceOf t time ≤ paceOf t' time :=
  min_le_min le_rfl (max_le_max le_rfl (div_le_div_of_nonneg_right h ht.le))

/-- `sauceEases`: a call's patience (16 s down to 9) and the gap between calls (4.5 s down to
2.2), each eased from `a` down to `b`, stay between their ends, and never grow as the rush runs. -/
theorem sauceEases {a b time t t' : ℝ} (hab : b ≤ a) (ht : 0 < time) (htt : t ≤ t') :
    (b ≤ lerp a b (paceOf t time) ∧ lerp a b (paceOf t time) ≤ a) ∧
      lerp a b (paceOf t' time) ≤ lerp a b (paceOf t time) := by
  unfold lerp
  obtain ⟨h0, h1⟩ := pace_mem t time
  have hm := pace_mono ht htt
  refine ⟨⟨?_, ?_⟩, ?_⟩ <;> nlinarith

/-- `sauceCrowds`: the tables calling at once (two up to four), eased from `a` up to `b`, stay
between their ends, and never fall as the rush runs. -/
theorem sauceCrowds {a b time t t' : ℝ} (hab : a ≤ b) (ht : 0 < time) (htt : t ≤ t') :
    (a ≤ lerp a b (paceOf t time) ∧ lerp a b (paceOf t time) ≤ b) ∧
      lerp a b (paceOf t time) ≤ lerp a b (paceOf t' time) := by
  unfold lerp
  obtain ⟨h0, h1⟩ := pace_mem t time
  have hm := pace_mono ht htt
  refine ⟨⟨?_, ?_⟩, ?_⟩ <;> nlinarith

end

end Arcade
