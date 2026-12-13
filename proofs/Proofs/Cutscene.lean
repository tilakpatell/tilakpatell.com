module

public import Mathlib

/-!
# The entry cutscene’s clock, proved

The walk `src/lib/cutscene/clock.js`’s `sceneAt` makes through a scene’s clips, stated over the
naturals (whole milliseconds, as the JS keeps them) with the clips’ lengths as variables: the
`first` clip and the `branch` a choice picks, the `hold` loop (more than nothing), the `outro`,
and `most`, `SCENE.most`. The world is ready at `ready`; a world not ready by `most` is told
apart from one ready later by nothing here, since either way the hold is given up by `most`:

* `ceil_ge`, `start_ge_ready`: the outro starts (`outroStart`) no sooner than the world is ready
  or `most` is reached, whichever comes first, so the hold is never left before it has to be;
* `length_ge_path`: the scene (`sceneLength`) ends no sooner than `first + branch + outro`, so
  the whole path always plays;
* `length_le_most`: with the branch ending by `most`, it ends by `most + hold + outro`, so the
  hold only ever runs on to its next seam past `most`;
* `outro_at_seam`: the outro starts at `first + branch + n * hold` for some `n`, a seam of the
  loop, never mid-loop;
* `dissolve_after_ready`: the dissolve (`dissolveAt`, the outro’s last `dissolve`) starts no
  sooner than the world is ready, unless `most` has passed.
-/

namespace Cutscene

public section

/-- `outroStart`: the branch ends at `e` (first + branch); the hold is kept to the first seam, a
whole `hold` past `e`, at or after `wait` (the moment the world is ready, or `most`). -/
def outroStart (e hold wait : ℕ) : ℕ := e + (wait - e + hold - 1) / hold * hold

/-- `sceneLength`: the outro’s start, taking `wait = min ready most`, plus the outro. -/
def sceneLength (first branch hold outro ready most : ℕ) : ℕ :=
  outroStart (first + branch) hold (min ready most) + outro

/-- `dissolveAt`: the outro’s last `dissolve` begins that long before it ends. -/
def dissolveAt (first branch hold outro ready most dissolve : ℕ) : ℕ :=
  outroStart (first + branch) hold (min ready most) + (outro - dissolve)

/-- Rounding up to whole holds never falls short. -/
theorem ceil_ge {x hold : ℕ} (hh : 0 < hold) : x ≤ (x + hold - 1) / hold * hold := by
  have h1 := Nat.div_add_mod (x + hold - 1) hold
  have h2 := Nat.mod_lt (x + hold - 1) hh
  rw [mul_comm] at h1
  omega

/-- The outro starts no sooner than the moment it was waiting for. -/
theorem start_ge_until {e hold u : ℕ} (hh : 0 < hold) : u ≤ outroStart e hold u := by
  unfold outroStart
  have := ceil_ge (x := u - e) hh
  omega

/-- So not before the world is ready, or `most`, whichever comes first. -/
theorem start_ge_ready {e hold ready most : ℕ} (hh : 0 < hold) :
    min ready most ≤ outroStart e hold (min ready most) :=
  start_ge_until hh

/-- The scene ends no sooner than the whole path. -/
theorem length_ge_path {first branch hold outro ready most : ℕ} :
    first + branch + outro ≤ sceneLength first branch hold outro ready most := by
  unfold sceneLength outroStart
  omega

/-- With the branch over by `most`, the scene ends by `most + hold + outro`. -/
theorem length_le_most {first branch hold outro ready most : ℕ} (hh : 0 < hold)
    (hb : first + branch ≤ most) :
    sceneLength first branch hold outro ready most ≤ most + hold + outro := by
  unfold sceneLength outroStart
  have h1 := Nat.div_add_mod (min ready most - (first + branch) + hold - 1) hold
  have h2 := Nat.mod_lt (min ready most - (first + branch) + hold - 1) hh
  rw [mul_comm] at h1
  have h3 := min_le_right ready most
  omega

/-- The outro starts at a seam of the loop. -/
theorem outro_at_seam (first branch hold ready most : ℕ) :
    ∃ n : ℕ, outroStart (first + branch) hold (min ready most) = first + branch + n * hold :=
  ⟨_, rfl⟩

/-- The dissolve starts no sooner than the world is ready, unless `most` has passed. -/
theorem dissolve_after_ready {first branch hold outro ready most dissolve : ℕ} (hh : 0 < hold) :
    ready ≤ dissolveAt first branch hold outro ready most dissolve ∨
      most ≤ dissolveAt first branch hold outro ready most dissolve := by
  unfold dissolveAt
  have := start_ge_ready (e := first + branch) (ready := ready) (most := most) hh
  omega

end

end Cutscene
