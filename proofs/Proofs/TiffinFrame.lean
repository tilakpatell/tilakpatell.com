module

public import Mathlib

/-!
# A Tiffin House station's view, fitted to the free part of the screen, proved

`frameStation` (`src/components/dickansh/tiffin/framing.js`) fits a station's work, a box
`[u0, u1] × [v0, v1]` in its view's tan space, into the part of the screen the HUD leaves free,
`[l, r] × [t, b]` in pixels: a point at `u` is drawn at `W/2 + u·k − x` across (and alike down),
with `k` the pixels for a unit of tan, chosen no bigger than the free width over the work's
width with its air (`pad`, one or more), and the offset `x = W/2 + uc·k − (l + r)/2`, `uc` the
work's middle. Over the reals (one axis; the other is the same with `v`, `t`, `b`):

* `placed_eq`: a point lands `(u − uc)·k` from the free part's middle, whatever the screen's width;
* `fits_left`, `fits_right`: with `k ≥ 0` and the work, padded, no wider than the free part at
  that `k`, both of its ends land inside the free part;
* `centred`: the work's ends are evenly either side of the free part's middle.

(`framing.js` floors `k` at the widest field of view it allows; on a free part too small for the
work at that field of view the second hypothesis fails, and the work is cut, not squeezed.)
-/

namespace TiffinFrame

public section

/-- Where a point at `u` lands across the screen: `W/2 + u·k − x`, `x` the view's offset. -/
noncomputable def placed (W k uc fc u : ℝ) : ℝ := W / 2 + u * k - (W / 2 + uc * k - fc)

theorem placed_eq (W k uc fc u : ℝ) : placed W k uc fc u = fc + (u - uc) * k := by
  unfold placed; ring

theorem fits_left {W k u0 u1 l r pad : ℝ} (hk : 0 ≤ k) (hu : u0 ≤ u1) (hp : 1 ≤ pad)
    (hfit : (u1 - u0) * pad * k ≤ r - l) :
    l ≤ placed W k ((u0 + u1) / 2) ((l + r) / 2) u0 := by
  rw [placed_eq]
  have hw : 0 ≤ (u1 - u0) * k := mul_nonneg (by linarith) hk
  have : (u1 - u0) * k ≤ (u1 - u0) * pad * k := by nlinarith
  nlinarith

theorem fits_right {W k u0 u1 l r pad : ℝ} (hk : 0 ≤ k) (hu : u0 ≤ u1) (hp : 1 ≤ pad)
    (hfit : (u1 - u0) * pad * k ≤ r - l) :
    placed W k ((u0 + u1) / 2) ((l + r) / 2) u1 ≤ r := by
  rw [placed_eq]
  have hw : 0 ≤ (u1 - u0) * k := mul_nonneg (by linarith) hk
  have : (u1 - u0) * k ≤ (u1 - u0) * pad * k := by nlinarith
  nlinarith

theorem centred (W k u0 u1 l r : ℝ) :
    (placed W k ((u0 + u1) / 2) ((l + r) / 2) u0 + placed W k ((u0 + u1) / 2) ((l + r) / 2) u1) / 2
      = (l + r) / 2 := by
  rw [placed_eq, placed_eq]; ring

end

end TiffinFrame
