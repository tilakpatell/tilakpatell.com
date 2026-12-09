module

public import Mathlib

/-!
# A room fetched ahead of Morty, proved

Dimension C-137 builds a room the first time it is wanted
(`src/components/rickmorty/world/boot.js`). Its fetch starts once Morty is within `near` metres
of the ring of a door to it (`doorsNear`, a door of radius `r`: the fetch starts at a distance
`d ≤ r + near` from the door), and the room is entered only once he is on the ring (`d ≤ r`)
and the door's fade, `fade` seconds, has run. Over the reals, with Morty never faster than `v`
(`MORTY.run`, 7 m/s) and `boot.js`'s `NEAR_DOOR`, 8 m:

* `lead_ge`: from the moment the fetch can first start, at the edge, `d = r + near`, to the room
  being shown is at least `near / v + fade` seconds, however he goes: he covers at most `v` metres a
  second, and the fade comes after he reaches the ring;
* `lead_c137`: with C-137's numbers (`near` 8, `v` 7, the fade 0.26 s), that is over 1.4 s;
* `lead_mono`: a nearer start (a wider `near`) never gives the fetch less time.
-/

namespace Doors

public section

/-- Seconds from the fetch's start to the room shown: the time `t` he took to the ring,
and the fade. -/
def lead (t fade : ℝ) : ℝ := t + fade

/-- Covering `near` metres at no more than `v` a second takes at least `near / v`, and the
fade follows. -/
theorem lead_ge {near v t fade : ℝ} (hv : 0 < v) (hrun : near ≤ v * t) :
    near / v + fade ≤ lead t fade := by
  unfold lead
  have : near / v ≤ t := by rw [div_le_iff₀ hv]; linarith
  linarith

/-- C-137's numbers: 8 m at 7 m/s and a 0.26 s fade, over 1.4 s. -/
theorem lead_c137 {t : ℝ} (hrun : (8 : ℝ) ≤ 7 * t) : (1.4 : ℝ) < lead t 0.26 := by
  have h := lead_ge (near := 8) (v := 7) (fade := 0.26) (by norm_num) hrun
  have : (1.4 : ℝ) < 8 / 7 + 0.26 := by norm_num
  linarith

/-- A wider `near` gives the fetch at least as long. -/
theorem lead_mono {a b v fade : ℝ} (hv : 0 < v) (hab : a ≤ b) : a / v + fade ≤ b / v + fade := by
  have : a / v ≤ b / v := div_le_div_of_nonneg_right hab hv.le
  linarith

end

end Doors
