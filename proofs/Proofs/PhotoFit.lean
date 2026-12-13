module

public import Mathlib

/-!
# His photos in the world's frames, proved

Dickansh's world hangs his photos in frames of every shape (`src/components/dickansh/photofit.js`'s
`coverCrop`): from a photo `w` by `h`, the rectangle of the frame's aspect `a` it shows is as wide
as the photo, `sw = w`, `sh = w / a`, unless that is taller than the photo; then as tall,
`sh = h`, `sw = h · a`. Along each side it starts as near centred on the focus `c` (his face, a
point of the photo) as the edges allow, `start L s c = min (L − s) (max 0 (c − s / 2))`. Stated
over the reals, the photo's sizes, the aspect and the focus as variables, and proved:

* `start_nonneg`, `start_end`: the rectangle starts inside the photo and ends inside it;
* `focus_in`: the focus lies inside it, so a face is never cut, wherever it is in the photo;
* `start_centred`: with room either side, the focus is its middle;
* `cover_pos`, `cover_le`, `cover_aspect`, `cover_full`: it is the frame's shape, inside the photo,
  and fills the photo one way or the other (the most of it any rectangle of that shape can show).
-/

namespace PhotoFit

public section

/-- `coverCrop`'s start along one side `L` long, for a span `s` and the focus at `c`. -/
noncomputable def start (L s c : ℝ) : ℝ := min (L - s) (max 0 (c - s / 2))

theorem start_nonneg {L s c : ℝ} (hs : s ≤ L) : 0 ≤ start L s c :=
  le_min (sub_nonneg.mpr hs) (le_max_left _ _)

theorem start_end (L s c : ℝ) : start L s c + s ≤ L := by
  unfold start
  have := min_le_left (L - s) (max 0 (c - s / 2))
  linarith

/-- The focus, anywhere in the photo, is inside the span shown. -/
theorem focus_in {L s c : ℝ} (hs0 : 0 ≤ s) (hc0 : 0 ≤ c) (hcL : c ≤ L) :
    start L s c ≤ c ∧ c ≤ start L s c + s := by
  unfold start
  constructor
  · rcases le_total (c - s / 2) 0 with h | h
    · rw [max_eq_left h]
      exact le_trans (min_le_right _ _) hc0
    · rw [max_eq_right h]
      exact le_trans (min_le_right _ _) (by linarith)
  · rcases le_total (L - s) (max 0 (c - s / 2)) with h | h
    · rw [min_eq_left h]
      linarith
    · rw [min_eq_right h]
      have := le_max_right 0 (c - s / 2)
      linarith

/-- With room either side, the focus is the middle of what is shown. -/
theorem start_centred {L s c : ℝ} (h0 : s / 2 ≤ c) (h1 : c + s / 2 ≤ L) :
    start L s c + s / 2 = c := by
  unfold start
  rw [max_eq_right (by linarith), min_eq_right (by linarith)]
  ring

/-- `coverCrop`'s span across: the photo's width, or its height times the aspect. -/
noncomputable def coverW (w h a : ℝ) : ℝ := if w / a ≤ h then w else h * a

/-- `coverCrop`'s span down. -/
noncomputable def coverH (w h a : ℝ) : ℝ := if w / a ≤ h then w / a else h

theorem cover_pos {w h a : ℝ} (hw : 0 < w) (hh : 0 < h) (ha : 0 < a) :
    0 < coverW w h a ∧ 0 < coverH w h a := by
  unfold coverW coverH
  split_ifs
  · exact ⟨hw, div_pos hw ha⟩
  · exact ⟨mul_pos hh ha, hh⟩

theorem cover_le {w h a : ℝ} (ha : 0 < a) :
    coverW w h a ≤ w ∧ coverH w h a ≤ h := by
  unfold coverW coverH
  split_ifs with hc
  · exact ⟨le_refl _, hc⟩
  · push Not at hc
    refine ⟨?_, le_refl _⟩
    have := (lt_div_iff₀ ha).mp hc
    linarith

theorem cover_aspect {w h a : ℝ} (ha : 0 < a) : coverW w h a = a * coverH w h a := by
  unfold coverW coverH
  split_ifs
  · field_simp
  · ring

/-- It fills the photo across or down: no rectangle of that shape inside the photo is bigger. -/
theorem cover_full (w h a : ℝ) : coverW w h a = w ∨ coverH w h a = h := by
  unfold coverW coverH
  split_ifs
  · exact Or.inl rfl
  · exact Or.inr rfl

end

end PhotoFit
