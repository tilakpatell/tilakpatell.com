module

public import Mathlib

/-!
# The Terminal’s core, coming up: its step and its look, proved

The data core in the Terminal station comes up once its three breakers are in, and goes down
again if they are not (`src/components/universe/places/home/terminal.js`’s `coreToward` and
`coreLook`). Over the reals:

* `towardUp p s = min 1 (p + s)` and `towardDown p s = max 0 (p - s)`: a frame’s step of the
  core’s power `p`, `s = dt / UP_TIME` (the code takes `max 0 dt`, so `s ≥ 0`). From a power in
  [0, 1] either stays in it (`up_bounds`, `down_bounds`), never goes the wrong way (`up_rises`,
  `down_falls`), never passes where it is going (`up_le_one`, `down_ge_zero`), and gets there
  in a frame long enough (`up_arrives`, `down_arrives`).
* `light dim k = dim + (1 - dim) k`, the same for the rings’ `spin`, and `beat from k =
  max 0 ((k - from) / (1 - from))`, `alarm k = 1 - k`: with `dim` and `from` in [0, 1) and `k`
  in [0, 1], each is a share (`light_bounds`, `beat_bounds`, `alarm_bounds`), the light and the
  beat never less for more power (`light_mono`, `beat_mono`), the alarm never more
  (`alarm_anti`), the beat nothing until `from` (`beat_none`) and all of it at full power
  (`beat_full`).
* `trail len d = (1 - d / len)²` on a stream of code `len` rows long, `d` rows behind its
  head (`terminalRain.js`’s `trail`, nothing outside [0, len]): all of it at the head
  (`trail_head`), nothing at the end (`trail_end`), a share (`trail_bounds`), and never
  brighter further back (`trail_anti`).
* The core’s light going with its pulse (`pulseLamp`): its weight `w = beat · c₁ · c₂`, each a
  share (the beat, how far it has come in from the top, how far it is from the well), is a share
  (`weight_bounds`); its height `rest + (along − rest) w` is between its rest and the pulse’s
  height held to the room’s air, so in the room wherever both are (`height_bounds`); its light
  `0.65 + 0.35 w` is in [0.65, 1] (`lift_bounds`).
-/

namespace HomeTerminal

public section

/-- A frame’s step up: `s` more, never past 1. -/
def towardUp (p s : ℝ) : ℝ := min 1 (p + s)

/-- A frame’s step down: `s` less, never past 0. -/
def towardDown (p s : ℝ) : ℝ := max 0 (p - s)

theorem up_le_one (p s : ℝ) : towardUp p s ≤ 1 := min_le_left _ _

theorem down_ge_zero (p s : ℝ) : 0 ≤ towardDown p s := le_max_left _ _

theorem up_rises {p s : ℝ} (hp : p ≤ 1) (hs : 0 ≤ s) : p ≤ towardUp p s := by
  unfold towardUp
  exact le_min hp (by linarith)

theorem down_falls {p s : ℝ} (hp : 0 ≤ p) (hs : 0 ≤ s) : towardDown p s ≤ p := by
  unfold towardDown
  exact max_le hp (by linarith)

theorem up_bounds {p s : ℝ} (h0 : 0 ≤ p) (h1 : p ≤ 1) (hs : 0 ≤ s) :
    0 ≤ towardUp p s ∧ towardUp p s ≤ 1 :=
  ⟨le_trans h0 (up_rises h1 hs), up_le_one p s⟩

theorem down_bounds {p s : ℝ} (h0 : 0 ≤ p) (h1 : p ≤ 1) (hs : 0 ≤ s) :
    0 ≤ towardDown p s ∧ towardDown p s ≤ 1 :=
  ⟨down_ge_zero p s, le_trans (down_falls h0 hs) h1⟩

theorem up_arrives {p s : ℝ} (h : 1 ≤ p + s) : towardUp p s = 1 := by
  unfold towardUp
  exact min_eq_left h

theorem down_arrives {p s : ℝ} (h : p ≤ s) : towardDown p s = 0 := by
  unfold towardDown
  exact max_eq_left (by linarith)

/-- How bright the core is at power `k`: `dim` down, all of it up. -/
def light (dim k : ℝ) : ℝ := dim + (1 - dim) * k

/-- How strong the pulse falling down it: nothing until `from`, all of it at full power. -/
noncomputable def beat («from» k : ℝ) : ℝ := max 0 ((k - «from») / (1 - «from»))

/-- How red the strips: all of it down, none up. -/
def alarm (k : ℝ) : ℝ := 1 - k

theorem light_bounds {dim k : ℝ} (hd0 : 0 ≤ dim) (hd1 : dim ≤ 1) (h0 : 0 ≤ k) (h1 : k ≤ 1) :
    0 ≤ light dim k ∧ light dim k ≤ 1 := by
  unfold light
  have hm : 0 ≤ 1 - dim := by linarith
  have a : 0 ≤ (1 - dim) * k := mul_nonneg hm h0
  have b : (1 - dim) * k ≤ 1 - dim := by nlinarith
  constructor <;> linarith

theorem light_mono {dim a b : ℝ} (hd1 : dim ≤ 1) (hab : a ≤ b) : light dim a ≤ light dim b := by
  unfold light
  have hm : 0 ≤ 1 - dim := by linarith
  nlinarith

theorem light_full (dim : ℝ) : light dim 1 = 1 := by
  unfold light; ring

theorem alarm_bounds {k : ℝ} (h0 : 0 ≤ k) (h1 : k ≤ 1) : 0 ≤ alarm k ∧ alarm k ≤ 1 := by
  unfold alarm
  constructor <;> linarith

theorem alarm_anti {a b : ℝ} (hab : a ≤ b) : alarm b ≤ alarm a := by
  unfold alarm; linarith

theorem beat_none {f k : ℝ} (hf : f < 1) (hk : k ≤ f) : beat f k = 0 := by
  unfold beat
  have hpos : 0 < 1 - f := by linarith
  have : (k - f) / (1 - f) ≤ 0 := div_nonpos_of_nonpos_of_nonneg (by linarith) hpos.le
  exact max_eq_left this

theorem beat_full {f : ℝ} (hf : f < 1) : beat f 1 = 1 := by
  unfold beat
  have hpos : (1 - f) ≠ 0 := by linarith
  rw [div_self hpos]
  exact max_eq_right zero_le_one

theorem beat_bounds {f k : ℝ} (hf : f < 1) (h1 : k ≤ 1) : 0 ≤ beat f k ∧ beat f k ≤ 1 := by
  unfold beat
  have hpos : 0 < 1 - f := by linarith
  refine ⟨le_max_left _ _, max_le zero_le_one ?_⟩
  rw [div_le_one hpos]
  linarith

theorem beat_mono {f a b : ℝ} (hf : f < 1) (hab : a ≤ b) : beat f a ≤ beat f b := by
  unfold beat
  have hpos : 0 < 1 - f := by linarith
  apply max_le_max le_rfl
  exact div_le_div_of_nonneg_right (by linarith) hpos.le


/-- The light `d` rows behind a stream’s head, on the stream (0 ≤ d ≤ len). -/
noncomputable def trail (len d : ℝ) : ℝ := (1 - d / len) ^ 2

theorem trail_head (len : ℝ) : trail len 0 = 1 := by
  unfold trail; simp

theorem trail_end {len : ℝ} (hl : 0 < len) : trail len len = 0 := by
  unfold trail; rw [div_self hl.ne']; ring

theorem trail_bounds {len d : ℝ} (hl : 0 < len) (h0 : 0 ≤ d) (h1 : d ≤ len) :
    0 ≤ trail len d ∧ trail len d ≤ 1 := by
  unfold trail
  have a : 0 ≤ d / len := div_nonneg h0 hl.le
  have b : d / len ≤ 1 := (div_le_one hl).mpr h1
  constructor
  · exact sq_nonneg _
  · nlinarith

theorem trail_anti {len a b : ℝ} (hl : 0 < len) (ha : 0 ≤ a) (hab : a ≤ b) (hb : b ≤ len) :
    trail len b ≤ trail len a := by
  unfold trail
  have x : a / len ≤ b / len := div_le_div_of_nonneg_right hab hl.le
  have y : b / len ≤ 1 := (div_le_one hl).mpr hb
  have z : 0 ≤ a / len := div_nonneg ha hl.le
  nlinarith

/-! ## The core’s light going with its pulse (`pulseLamp`) -/

theorem weight_bounds {b c d : ℝ} (hb0 : 0 ≤ b) (hb1 : b ≤ 1) (hc0 : 0 ≤ c) (hc1 : c ≤ 1)
    (hd0 : 0 ≤ d) (hd1 : d ≤ 1) : 0 ≤ b * c * d ∧ b * c * d ≤ 1 := by
  refine ⟨mul_nonneg (mul_nonneg hb0 hc0) hd0, ?_⟩
  have h : b * c ≤ 1 := by nlinarith
  nlinarith [mul_nonneg hb0 hc0]

/-- Where the core’s light is: its rest, moved toward the pulse’s height by the weight. -/
def height (rest along w : ℝ) : ℝ := rest + (along - rest) * w

theorem height_bounds {lo hi rest along w : ℝ} (hr0 : lo ≤ rest) (hr1 : rest ≤ hi)
    (ha0 : lo ≤ along) (ha1 : along ≤ hi) (hw0 : 0 ≤ w) (hw1 : w ≤ 1) :
    lo ≤ height rest along w ∧ height rest along w ≤ hi := by
  unfold height
  constructor <;> nlinarith

theorem lift_bounds {w : ℝ} (hw0 : 0 ≤ w) (hw1 : w ≤ 1) :
    (0.65 : ℝ) ≤ 0.65 + 0.35 * w ∧ 0.65 + 0.35 * w ≤ 1 := by
  constructor <;> linarith

end

end HomeTerminal
