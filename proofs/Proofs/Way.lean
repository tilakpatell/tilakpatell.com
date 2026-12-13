module

public import Mathlib

/-!
# The way in under the cover, proved

The cloud a dive goes on falling through, and a page flown up to the screen
(`src/components/jumps/arrival.js`, drawn by `WayCover.jsx` and `wayCover.css`), stated over the
reals with their constants as variables:

* `seen_pos`, `seen_zero`, `seen_lt`, `seen_at`: a thing at depth `z` short of the eye is drawn
  `eye / (eye − z)` its size (`seen`), more than nothing, its own size at the screen, bigger the
  nearer it comes, and `1 / (1 + k)` its size `k` eyes back: a wisp from `far` (three eyes) a
  quarter, a page from `from` (two) a third;
* `depth_mem`, `depth_add_fall`, `depth_step`: a wisp's depth (`depthAt`) lies between `far` and
  `near`, comes round every `fall`, and within one fall moves at one speed, `(near − far) / fall`;
* `place_mem`, `delay_mem`, `phase_delay`: a wisp's place in the stream (`wispsOf`) lies in
  (−1, 1), its delay in (−fall, 0], so it was begun less than one fall ago, and its depth at the
  start is its place's share of the fall: the stream is full from its first frame;
* `place_gap`: one wisp's place is past the one before by `(1 − 2 jitter) / n` at least and
  `(1 + 2 jitter) / n` at most: with `jitter < 1/2`, no clump and no gap;
* `part_start`, `part_end`, `part_edge`, `part_mono`: the parting's mask (`partStops`) starts
  with its soft edge at the middle, so the screen is covered, ends with its hole at the far
  corner, so it is clear, keeps its edge `soft` wide, and only opens as it goes.
-/

namespace Way

public section

/-! ## The size a thing is drawn at (`seen`) -/

/-- `arrival.js`'s `seen`: the size a thing at depth `z` (toward the eye) is drawn at, seen
through a CSS perspective of `eye`. -/
noncomputable def seen (eye z : ℝ) : ℝ := eye / (eye - z)

theorem seen_pos {eye z : ℝ} (he : 0 < eye) (hz : z < eye) : 0 < seen eye z :=
  div_pos he (by linarith)

/-- At the screen a thing is its own size. -/
theorem seen_zero {eye : ℝ} (he : eye ≠ 0) : seen eye 0 = 1 := by
  simp [seen, he]

/-- The nearer it comes, the bigger it is drawn. -/
theorem seen_lt {eye z z' : ℝ} (he : 0 < eye) (hzz : z < z') (hz' : z' < eye) :
    seen eye z < seen eye z' := by
  unfold seen
  exact div_lt_div_of_pos_left he (by linarith) (by linarith)

/-- `k` eyes back, a thing is drawn `1 / (1 + k)` its size: `far` (−2700 at an `eye` of 900)
a quarter, a page's `from` (−1800) a third. -/
theorem seen_at {eye k : ℝ} (he : 0 < eye) (hk : -1 < k) : seen eye (-k * eye) = 1 / (1 + k) := by
  have h : 0 < 1 + k := by linarith
  unfold seen
  rw [show eye - -k * eye = eye * (1 + k) by ring]
  field_simp

/-! ## A wisp's fall (`depthAt`) -/

/-- `depthAt`: a wisp begun `d` seconds from the start falls from `far` to `near` in `fall`, and
round again. -/
noncomputable def depth (far near fall d t : ℝ) : ℝ :=
  far + (near - far) * Int.fract ((t - d) / fall)

theorem depth_mem {far near fall d t : ℝ} (h : far ≤ near) :
    depth far near fall d t ∈ Set.Icc far near := by
  have h0 := Int.fract_nonneg ((t - d) / fall)
  have h1 := (Int.fract_lt_one ((t - d) / fall)).le
  have hd : 0 ≤ near - far := by linarith
  unfold depth
  constructor
  · nlinarith
  · nlinarith

/-- It comes round every `fall`. -/
theorem depth_add_fall {far near fall d t : ℝ} (hf : fall ≠ 0) :
    depth far near fall d (t + fall) = depth far near fall d t := by
  unfold depth
  rw [show (t + fall - d) / fall = (t - d) / fall + 1 by field_simp; ring, Int.fract_add_one]

/-- Within one fall a wisp moves at one speed: `h` later it is `(near − far) h / fall` nearer. -/
theorem depth_step {far near fall d t h : ℝ} (hf : 0 < fall) (hh : 0 ≤ h)
    (hin : Int.fract ((t - d) / fall) + h / fall < 1) :
    depth far near fall d (t + h) = depth far near fall d t + (near - far) * h / fall := by
  have e : Int.fract ((t + h - d) / fall) = Int.fract ((t - d) / fall) + h / fall := by
    rw [Int.fract_eq_iff]
    refine ⟨by positivity, hin, ⌊(t - d) / fall⌋, ?_⟩
    rw [show (t + h - d) / fall = (t - d) / fall + h / fall by ring]
    have := Int.floor_add_fract ((t - d) / fall)
    linarith
  unfold depth
  rw [e]
  ring

/-! ## The stream, full and even from its first frame (`wispsOf`) -/

/-- Wisp `i` of `n`'s place in the stream, moved `j` (a share of a gap) off even. -/
noncomputable def place (n i j : ℝ) : ℝ := (i + j) / n

/-- Its delay: begun `place` of a fall ago, or a fall more when its place is under nothing. -/
noncomputable def delay (fall p : ℝ) : ℝ := -p * fall - if p < 0 then fall else 0

/-- With a jitter under one, every place lies in (−1, 1). -/
theorem place_mem {n i j J : ℝ} (hn : 0 < n) (hi0 : 0 ≤ i) (hi : i ≤ n - 1) (hJ : J < 1)
    (hj : |j| ≤ J) : place n i j ∈ Set.Ioo (-1) 1 := by
  have hj' := abs_le.mp hj
  unfold place
  constructor
  · rw [lt_div_iff₀ hn]
    linarith
  · rw [div_lt_one hn]
    linarith

/-- So every wisp was begun less than one fall ago, and none is yet to begin. -/
theorem delay_mem {fall p : ℝ} (hf : 0 < fall) (hp : p ∈ Set.Ioo (-1) 1) :
    delay fall p ∈ Set.Ioc (-fall) 0 := by
  obtain ⟨h0, h1⟩ := hp
  unfold delay
  split_ifs with hn
  · constructor <;> nlinarith
  · have hn' : 0 ≤ p := not_lt.mp hn
    constructor <;> nlinarith

/-- And its depth at the start is its place's share of the way down. -/
theorem phase_delay {fall p : ℝ} (hf : 0 < fall) :
    Int.fract ((0 - delay fall p) / fall) = Int.fract p := by
  unfold delay
  split_ifs with hn
  · rw [show (0 - (-p * fall - fall)) / fall = p + 1 by field_simp; ring, Int.fract_add_one]
  · rw [show (0 - (-p * fall - 0)) / fall = p by field_simp; ring]

/-- One wisp's place is past the one before by between `(1 − 2 J) / n` and `(1 + 2 J) / n`. -/
theorem place_gap {n i j j' J : ℝ} (hn : 0 < n) (hj : |j| ≤ J) (hj' : |j'| ≤ J) :
    (1 - 2 * J) / n ≤ place n (i + 1) j' - place n i j ∧
      place n (i + 1) j' - place n i j ≤ (1 + 2 * J) / n := by
  have a := abs_le.mp hj
  have b := abs_le.mp hj'
  have e : place n (i + 1) j' - place n i j = (1 + j' - j) / n := by
    unfold place
    field_simp
    ring
  rw [e]
  constructor
  · exact div_le_div_of_nonneg_right (by linarith) hn.le
  · exact div_le_div_of_nonneg_right (by linarith) hn.le

/-! ## The cloud parting (`partStops`) -/

/-- `partStops`: at share `p` of its way, the mask is clear to `p` of the way to the far corner
and the cover whole from `p + soft`. -/
def part (soft p : ℝ) : ℝ × ℝ := (p * 100, (p + soft) * 100)

/-- From `PART_FROM`, `−soft`, the soft edge is at the middle: the screen is covered. -/
theorem part_start (soft : ℝ) : (part soft (-soft)).2 = 0 := by
  simp [part]

/-- At its end the hole reaches the far corner: the screen is clear. -/
theorem part_end (soft : ℝ) : (part soft 1).1 = 100 := by
  simp [part]

/-- Its soft edge keeps one width all the way. -/
theorem part_edge (soft p : ℝ) : (part soft p).2 - (part soft p).1 = soft * 100 := by
  simp only [part]
  ring

/-- And it only opens. -/
theorem part_mono {soft p q : ℝ} (h : p ≤ q) :
    (part soft p).1 ≤ (part soft q).1 ∧ (part soft p).2 ≤ (part soft q).2 := by
  simp only [part]
  constructor <;> linarith

end

end Way
