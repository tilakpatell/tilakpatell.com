module

public import Proofs.Emerge
public import Proofs.PortalShot

/-!
# The Star Wars gate's gravity well, proved

The owner's ask (2026-12-10): "make the gravitational pull for Star Wars portal and make it even
better", picked as "Beam, then gravity": the beam hauls the ship in to its lock, and from there
the gate's gravity swirls it down into the eye. `src/components/universe/pull.js`'s `WELL`,
`wellRadius` and `wellTurn`, its step along the well's axis, and `portalShot.js`'s `wellEye`,
stated over the reals with their constants as variables, and proved:

* `radius_bounds`, `radius_lock`, `radius_eye`, `radius_half`: the ship's way off the well's axis
  (`W g · bump x`, `x` how far in it is from the lock to the eye, clamped) is never less than
  none nor more than `W` gate radii, none at the lock and at the eye (so it comes off the beam's
  line and goes into the eye on it), and all of it half way;
* `speed_nonneg`, `fall_bounds`, `fall_there`, `inward_mono`: the haul's speed in the well is never
  below none, so a step along the axis never takes it back out nor past the eye, lands it on the
  eye when it would reach it, and how far in it is only ever grows;
* `easeIn_bounds`, `turnRate_bounds`, `turnRate_still`: its turn round the axis, a second, is
  never below none nor more than `turnIn`, and none as gravity takes it;
* `ride_view`: the camera riding `back` behind the ship and `lift` above its line out from the
  gate's middle, looking at the middle, sees the ship below the view's middle and less than
  `arctan (lift / back)` below it, however far out and however wide it swirls.

The well's `bump` is `Emerge.bump` (`16 x² (1 − x)²`); the JS's is none outside `(0, 1)`, which is
`bump` of `x` clamped, as `bump 0` and `bump 1` are none. The clamp is
`Math.min(1, Math.max(0, x))`: this file's own copy of `Emerge.clamp01`, whose body is its own
file's.
-/

open Real

namespace Well

public section

/-! ## Its way off the axis (`wellRadius`) -/

/-- Clamped to `[0, 1]`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

/-- `W` gate radii of `g` at most, as `bump` has it, `x` of the way from the lock to the eye. -/
def radius (W g x : ℝ) : ℝ := W * g * Emerge.bump (clamp01 x)

theorem bump_clamped (x : ℝ) : 0 ≤ Emerge.bump (clamp01 x) ∧ Emerge.bump (clamp01 x) ≤ 1 :=
  Emerge.bump_bounds (clamp01_nonneg x) (clamp01_le_one x)

theorem radius_bounds {W g : ℝ} (hW : 0 ≤ W) (hg : 0 ≤ g) (x : ℝ) :
    0 ≤ radius W g x ∧ radius W g x ≤ W * g := by
  obtain ⟨b0, b1⟩ := bump_clamped x
  have hWg : 0 ≤ W * g := mul_nonneg hW hg
  unfold radius
  exact ⟨mul_nonneg hWg b0, by nlinarith⟩

theorem radius_lock (W g : ℝ) : radius W g 0 = 0 := by
  have : clamp01 0 = 0 := by norm_num [clamp01]
  rw [radius, this, Emerge.bump_zero, mul_zero]

theorem radius_eye (W g : ℝ) : radius W g 1 = 0 := by
  have : clamp01 1 = 1 := by norm_num [clamp01]
  rw [radius, this, Emerge.bump_one, mul_zero]

theorem radius_half (W g : ℝ) : radius W g (1 / 2) = W * g := by
  have : clamp01 (1 / 2) = 1 / 2 := by norm_num [clamp01]
  rw [radius, this, Emerge.bump_half, mul_one]

/-! ## In along the axis -/

/-- The haul's speed in the well, come round from one never below none toward one never below
none (`haulTarget`'s, the glide and the dive both forward), is never below none. -/
theorem speed_nonneg {v T k : ℝ} (hv : 0 ≤ v) (hT : 0 ≤ T) (h0 : 0 ≤ k) (h1 : k ≤ 1) :
    0 ≤ PortalShot.toward v T k :=
  le_trans (le_min hv hT) (PortalShot.toward_between h0 h1).1

/-- A step along the axis: `s` (the speed times the frame's time) in from `a`, to the eye if it
would reach it. -/
noncomputable def fall (a s : ℝ) : ℝ := if a ≤ s then 0 else a - s

theorem fall_bounds {a s : ℝ} (ha : 0 ≤ a) (hs : 0 ≤ s) : 0 ≤ fall a s ∧ fall a s ≤ a := by
  unfold fall
  split_ifs with h
  · exact ⟨le_rfl, ha⟩
  · constructor <;> linarith

theorem fall_there {a s : ℝ} (h : a ≤ s) : fall a s = 0 := by
  unfold fall
  simp [h]

/-- How far in it is, `1 − a / a₀` clamped, only ever grows as `a` falls. -/
theorem inward_mono {a b a₀ : ℝ} (h0 : 0 < a₀) (hab : b ≤ a) :
    clamp01 (1 - a / a₀) ≤ clamp01 (1 - b / a₀) := by
  have : b / a₀ ≤ a / a₀ := div_le_div_of_nonneg_right hab h0.le
  unfold clamp01
  exact max_le_max le_rfl (min_le_min le_rfl (by linarith))

/-! ## Round the axis (`wellTurn`) -/

/-- Eased in over `E` seconds from gravity's taking it: `min 1 (max 0 t / E)`. -/
noncomputable def easeIn (t E : ℝ) : ℝ := min 1 (max 0 t / E)

theorem easeIn_bounds {E : ℝ} (hE : 0 < E) (t : ℝ) : 0 ≤ easeIn t E ∧ easeIn t E ≤ 1 :=
  ⟨le_min zero_le_one (div_nonneg (le_max_left _ _) hE.le), min_le_left _ _⟩

/-- Its turn, a second, `ρ` off the axis: `S / ρ` (`ρ` no less than `m`), at most `T`, eased in. -/
noncomputable def turnRate (T S m E ρ t : ℝ) : ℝ := min T (S / max ρ m) * easeIn t E

theorem turnRate_bounds {T S m E : ℝ} (hT : 0 ≤ T) (hS : 0 ≤ S) (hm : 0 < m) (hE : 0 < E)
    (ρ t : ℝ) : 0 ≤ turnRate T S m E ρ t ∧ turnRate T S m E ρ t ≤ T := by
  obtain ⟨e0, e1⟩ := easeIn_bounds hE t
  have hq : 0 ≤ S / max ρ m := div_nonneg hS (le_trans hm.le (le_max_right _ _))
  have h0 : 0 ≤ min T (S / max ρ m) := le_min hT hq
  have h1 : min T (S / max ρ m) ≤ T := min_le_left _ _
  unfold turnRate
  exact ⟨mul_nonneg h0 e0, by nlinarith⟩

theorem turnRate_still (T S m E ρ : ℝ) : turnRate T S m E ρ 0 = 0 := by
  unfold turnRate easeIn
  simp

/-! ## The camera, riding behind the ship (`wellEye`) -/

/-- The camera rides `B` behind the ship on the line out from the gate's middle through it and
`L` above that line, looking at the middle, `d` beyond the ship. In the plane of that line and its
up, the ship is `B` ahead of the camera and `L` below, and the middle `B + d` ahead and `L` below:
the ship is below the view's middle by this angle. -/
noncomputable def below (B L d : ℝ) : ℝ := arctan (L / B) - arctan (L / (B + d))

/-- However far out it is, the ship is below the view's middle, and less than `arctan (L / B)`
below it: with `L / B` under the tangent of the view's half-height, it's always in view. -/
theorem ride_view {B L d : ℝ} (hB : 0 < B) (hL : 0 < L) (hd : 0 < d) :
    0 < below B L d ∧ below B L d < arctan (L / B) := by
  have h1 : L / (B + d) < L / B := div_lt_div_of_pos_left hL hB (by linarith)
  have h2 : 0 < arctan (L / (B + d)) := arctan_pos.mpr (div_pos hL (by linarith))
  unfold below
  exact ⟨by linarith [arctan_strictMono h1], by linarith⟩

end

end Well
