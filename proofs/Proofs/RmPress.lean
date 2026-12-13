module

public import Mathlib

/-!
# C-137's waiting presses, proved

`src/components/rickmorty/world/presses.js` keeps an E pressed while the screen fades (or the
cruiser sets down) until it's over, and an F pressed in a duel's gap between shots until the gap
ends, each through `lib/press.js`'s `createCooldownPress`: a press at time `p` is taken at a
frame at time `t` when the moment has come (`on`) and `t − p ≤ buffer`. The frame loop
(`RmWorld.jsx`'s tick) moves the clock by at most `DT = 0.05` s a frame. Stated over the reals
with `presses.js`'s constants, and proved:

* `taken_of_window`: a press made no more than `w` before its moment comes, with `w + DT` no
  more than the buffer, is still held at the first frame after that moment (any frame before
  `f + DT`, the first after `f` being one);
* `act_door`, `act_hatch`: so an E pressed as a door's fade (0.26 s) or a hatch's (0.48 s)
  begins acts at the first frame after it ends, under `ACT_BUFFER = 0.6`;
* `fire_late`: an F pressed up to `FIRE_BUFFER − DT = 0.2` s before a duel's gap ends fires at
  its first frame after;
* `fire_gap`: a shot is fired only when `FIRE_GAP` has passed since the last, so two are never
  closer than 0.5 s, whatever is pressed;
* `stale`: a press older than the buffer is never taken.
-/

namespace RmPress

public section

/-- `RmWorld.jsx`'s frame cap: `Math.min(0.05, ms / 1000)`. -/
noncomputable def DT : ℝ := 0.05
/-- `presses.js`'s `ACT_BUFFER`. -/
noncomputable def ACT_BUFFER : ℝ := 0.6
/-- `presses.js`'s `FIRE_GAP` and `FIRE_BUFFER`. -/
noncomputable def FIRE_GAP : ℝ := 0.5
noncomputable def FIRE_BUFFER : ℝ := 0.25
/-- `sim.js`'s `FADE_MS` and `CLIMB_MS`, in seconds. -/
noncomputable def FADE : ℝ := 0.26
noncomputable def CLIMB : ℝ := 0.48

/-- `lib/press.js`'s `take` with no grace: the moment's here and the press is fresh enough. -/
def taken (on : Prop) (buffer p t : ℝ) : Prop := on ∧ t - p ≤ buffer

theorem taken_of_window {buffer w p f t : ℝ} (hw : f - p ≤ w) (hb : w + DT ≤ buffer)
    (hfirst : t < f + DT) : taken True buffer p t :=
  ⟨trivial, by linarith⟩

theorem stale {on : Prop} {buffer p t : ℝ} (h : buffer < t - p) : ¬ taken on buffer p t :=
  fun ⟨_, h'⟩ => absurd h' (not_le.mpr h)

theorem act_door {p f t : ℝ} (hp : f - p ≤ FADE) (hfirst : t < f + DT) :
    taken True ACT_BUFFER p t :=
  taken_of_window hp (by unfold FADE DT ACT_BUFFER; norm_num) hfirst

theorem act_hatch {p f t : ℝ} (hp : f - p ≤ CLIMB) (hfirst : t < f + DT) :
    taken True ACT_BUFFER p t :=
  taken_of_window hp (by unfold CLIMB DT ACT_BUFFER; norm_num) hfirst

theorem fire_late {p g t : ℝ} (hp : g - p ≤ FIRE_BUFFER - DT) (hfirst : t < g + DT) :
    taken True FIRE_BUFFER p t :=
  taken_of_window hp (by linarith) hfirst

/-- `presses.js`'s `canFire`, its clock part: the gap since the last shot has passed. -/
def canFire (last t : ℝ) : Prop := FIRE_GAP ≤ t - last

theorem fire_gap {last t : ℝ} (h : canFire last t) : (1 : ℝ) / 2 ≤ t - last := by
  unfold canFire FIRE_GAP at h
  linarith

end

end RmPress
