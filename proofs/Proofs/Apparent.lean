module

public import Mathlib
public import Proofs.Sky

/-!
# How a far body shows, proved

The law every far body on the universe map is drawn by (`src/lib/space/apparent.js`, and through
it `src/components/universe/farStars.js`), stated over the reals and proved:

* `px_anti`: a body further off is never drawn bigger (`apparentPx` falls with distance);
* `px_nonneg`: nor at less than nothing;
* `disc_bounds`, `disc_mono`: the disc's share of the hand-over lies in [0, 1] and never falls as
  the body grows on the screen;
* `weights_sum`: disc and point always make one whole;
* `flux_split`: so the light the disc and the point carry between them is the body's own, all the
  way through the hand-over;
* `flux_mono`: a body covering fewer pixels gives no more light;
* `flux_far`: so a body further off gives no more light, with no rule of its own for it;
* `peak_bounds`, `peak_mono`: a point's middle lies between nothing and its cap, and never rises
  as the light falls.
-/

open Real

namespace Apparent

public section

/-- `apparentPx(r, d, perRadian)`: the angle a body of radius `r` covers from `d`, in pixels. -/
noncomputable def px (r d k : ℝ) : ℝ := 2 * arctan (r / d) * k

theorem px_anti {r d₁ d₂ k : ℝ} (hr : 0 ≤ r) (hk : 0 ≤ k) (hd : 0 < d₁) (h : d₁ ≤ d₂) :
    px r d₂ k ≤ px r d₁ k := by
  unfold px
  have hq : r / d₂ ≤ r / d₁ := div_le_div_of_nonneg_left hr hd h
  have ha : arctan (r / d₂) ≤ arctan (r / d₁) := arctan_strictMono.monotone hq
  have h2 : 2 * arctan (r / d₂) ≤ 2 * arctan (r / d₁) := by linarith
  exact mul_le_mul_of_nonneg_right h2 hk

theorem px_nonneg {r d k : ℝ} (hr : 0 ≤ r) (hd : 0 < d) (hk : 0 ≤ k) : 0 ≤ px r d k := by
  unfold px
  have hq : 0 ≤ r / d := div_nonneg hr hd.le
  have ha : 0 ≤ arctan (r / d) := by
    have := arctan_strictMono.monotone hq
    simpa using this
  positivity

/-- `discWeight(px)`: wholly a point by 0.68 pixels, wholly a disc from 5.2 (Astra's). -/
noncomputable def disc (p : ℝ) : ℝ := Sky.smooth 0.68 5.2 p

/-- `pointWeight(px)`. -/
noncomputable def point (p : ℝ) : ℝ := 1 - disc p

theorem disc_bounds (p : ℝ) : 0 ≤ disc p ∧ disc p ≤ 1 := Sky.smooth_bounds _ _ _

theorem disc_mono {x y : ℝ} (h : x ≤ y) : disc x ≤ disc y :=
  Sky.smooth_mono (by norm_num) h

theorem weights_sum (p : ℝ) : disc p + point p = 1 := by
  unfold point
  ring

theorem point_bounds (p : ℝ) : 0 ≤ point p ∧ point p ≤ 1 := by
  have h := disc_bounds p
  unfold point
  constructor <;> linarith [h.1, h.2]

/-- `fluxOf(brightness, px)`: a surface brightness over the pixels a round face covers. -/
noncomputable def flux (b p : ℝ) : ℝ := b * (π / 4) * p ^ 2

theorem flux_split (b p : ℝ) : disc p * flux b p + point p * flux b p = flux b p := by
  unfold point
  ring

theorem flux_mono {b x y : ℝ} (hb : 0 ≤ b) (hx : 0 ≤ x) (hxy : x ≤ y) : flux b x ≤ flux b y := by
  unfold flux
  have hsq : x ^ 2 ≤ y ^ 2 := by nlinarith
  have hk : 0 ≤ b * (π / 4) := mul_nonneg hb (by positivity)
  exact mul_le_mul_of_nonneg_left hsq hk

theorem flux_far {b r d₁ d₂ k : ℝ} (hb : 0 ≤ b) (hr : 0 ≤ r) (hk : 0 ≤ k) (hd : 0 < d₁)
    (h : d₁ ≤ d₂) : flux b (px r d₂ k) ≤ flux b (px r d₁ k) :=
  flux_mono hb (px_nonneg hr (lt_of_lt_of_le hd h) hk) (px_anti hr hk hd h)

/-- `peakOf(flux, most)`: a point's middle, its light over the pixels it is summed on, capped. -/
noncomputable def peak (spread most f : ℝ) : ℝ := min most (max 0 f / spread)

theorem peak_bounds {spread most f : ℝ} (hs : 0 < spread) (hm : 0 ≤ most) :
    0 ≤ peak spread most f ∧ peak spread most f ≤ most := by
  unfold peak
  exact ⟨le_min hm (div_nonneg (le_max_left _ _) hs.le), min_le_left _ _⟩

theorem peak_mono {spread most f g : ℝ} (hs : 0 < spread) (h : f ≤ g) :
    peak spread most f ≤ peak spread most g := by
  unfold peak
  exact min_le_min le_rfl (div_le_div_of_nonneg_right (max_le_max le_rfl h) hs.le)

end

end Apparent
