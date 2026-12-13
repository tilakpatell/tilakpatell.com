module

public import Mathlib

/-!
# A pass through a ring, and what a crash throws up, proved

A planet's ring is a sheet of grains (`src/components/universe/ringPass.js`), and a crash's and
a pass's flakes fly by a closed form (`crashFlavour.js`'s `drift`, `crashBits.js`'s flakes).
Stated over the reals, the constants as variables:

* `met_exp`, `met_zero`, `met_one`, `met_mem`: `metAt`'s share met, `1 − (1 − α)^(1/μ)`, is
  the JS's `1 − exp(log1p(−α) / μ)`, nothing through nothing, all of a whole sheet, and in
  [0, 1];
* `met_mono`, `met_ge`, `met_anti`: more opacity meets more, a slant pass meets no less than
  a straight one, and a flatter slant (a smaller `μ`) meets more;
* `cross_mem`, `cross_on`, `cross_point_on`, `slant_mem`: `crossing`'s `t` for a step from one
  side to the other lies in [0, 1] (so its test never turns a crossing away), the point at it
  lies in the ring's plane, and its slant `μ` lies in [0, 1];
* `vel_zero`, `pos_zero`, `hasDerivAt_vel`, `hasDerivAt_pos`: `drift` starts where it is and
  solves `dv/dt = a − k·v`, its `x` moving at its `v`;
* `vel_add`, `pos_add`, `run_eq`: a step of `s` and then `t` is one step of `s + t`, so frames
  of any lengths that add up to the same time land a flake in the same place; likewise with
  no drag (`fall_add`);
* `sway_add`, `sway_integral`: the sway over a step is its speed's integral, and steps add up;
* `drawn_ahead`, `knock_ahead`, `knock_le`: a knock's normal, the hull's way plus a unit vector,
  never faces back; the knock never sends a grain backwards, and never faster than `2 s`.
-/

namespace Rings

public section

open Real
open scoped RealInnerProductSpace

/-! ## The share of the ship's front that meets a grain -/

/-- `ringPass.js`'s `metAt`: a sheet of opacity `a` flown through at a slant `m` (the `|cos|` of
the way to the normal, held over `RING_PASS.mu > 0`) meets `1 − (1 − a)^(1/m)` of the front. -/
noncomputable def met (a m : ℝ) : ℝ := 1 - (1 - a) ^ (1 / m)

/-- The JS's form, `1 − exp(log1p(−a) / m)`, below a whole sheet. -/
theorem met_exp {a m : ℝ} (ha : a < 1) : met a m = 1 - exp (log (1 - a) / m) := by
  unfold met
  rw [rpow_def_of_pos (by linarith), mul_one_div]

theorem met_zero (m : ℝ) : met 0 m = 0 := by
  simp [met]

/-- A whole sheet meets the whole front: the JS's `a >= 1` case. -/
theorem met_one {m : ℝ} (hm : 0 < m) : met 1 m = 1 := by
  have h : (1 : ℝ) / m ≠ 0 := by positivity
  unfold met
  rw [sub_self, zero_rpow h, sub_zero]

theorem met_mem {a m : ℝ} (h0 : 0 ≤ a) (h1 : a ≤ 1) (hm : 0 < m) : met a m ∈ Set.Icc 0 1 := by
  have p0 : 0 ≤ (1 - a) ^ (1 / m) := rpow_nonneg (by linarith) _
  have p1 : (1 - a) ^ (1 / m) ≤ 1 := rpow_le_one (by linarith) (by linarith) (by positivity)
  unfold met
  constructor <;> linarith

theorem met_mono {a b m : ℝ} (hab : a ≤ b) (hb : b ≤ 1) (hm : 0 < m) : met a m ≤ met b m := by
  have := rpow_le_rpow (by linarith : (0 : ℝ) ≤ 1 - b) (by linarith : 1 - b ≤ 1 - a)
    (by positivity : (0 : ℝ) ≤ 1 / m)
  unfold met
  linarith

/-- A slant pass (`m ≤ 1`) meets no less than the sheet's own opacity. -/
theorem met_ge {a m : ℝ} (h0 : 0 ≤ a) (h1 : a ≤ 1) (hm : 0 < m) (hm1 : m ≤ 1) :
    a ≤ met a m := by
  rcases eq_or_lt_of_le h1 with rfl | hlt
  · rw [met_one hm]
  · have e : 1 ≤ 1 / m := by rw [le_div_iff₀ hm]; linarith
    have := rpow_le_rpow_of_exponent_ge (by linarith : (0 : ℝ) < 1 - a) (by linarith) e
    rw [rpow_one] at this
    unfold met
    linarith

/-- The flatter the way through (a smaller `m`), the more is met. -/
theorem met_anti {a m m' : ℝ} (h0 : 0 ≤ a) (h1 : a ≤ 1) (hm : 0 < m) (hmm : m ≤ m') :
    met a m' ≤ met a m := by
  rcases eq_or_lt_of_le h1 with rfl | hlt
  · rw [met_one hm, met_one (lt_of_lt_of_le hm hmm)]
  · have e : 1 / m' ≤ 1 / m := one_div_le_one_div_of_le hm hmm
    have := rpow_le_rpow_of_exponent_ge (by linarith : (0 : ℝ) < 1 - a) (by linarith) e
    unfold met
    linarith

/-! ## Where a step meets the ring's plane -/

/-- `crossing`'s `t`: the share of the step from a height `h₀` over the plane to `h₁` at which
it meets it (`0` from the plane itself). -/
noncomputable def cross (h₀ h₁ : ℝ) : ℝ := if h₀ = 0 then 0 else h₀ / (h₀ - h₁)

/-- The JS's test that a step crosses: one end strictly above, the other on or below. -/
def crosses (h₀ h₁ : ℝ) : Prop := (0 < h₀ ∧ h₁ ≤ 0) ∨ (h₀ ≤ 0 ∧ 0 < h₁)

theorem crosses_ne {h₀ h₁ : ℝ} (hs : crosses h₀ h₁) : h₀ - h₁ ≠ 0 := by
  rcases hs with ⟨a, b⟩ | ⟨a, b⟩ <;> intro h <;> linarith

/-- The crossing found lies within the step, so the JS's `t ∈ [0, 1]` test never turns one
away. -/
theorem cross_mem {h₀ h₁ : ℝ} (hs : crosses h₀ h₁) : cross h₀ h₁ ∈ Set.Icc 0 1 := by
  unfold cross
  split_ifs with hz
  · exact ⟨le_rfl, zero_le_one⟩
  · rcases hs with ⟨a, b⟩ | ⟨a, b⟩
    · have hd : 0 < h₀ - h₁ := by linarith
      exact ⟨div_nonneg a.le hd.le, (div_le_one hd).mpr (by linarith)⟩
    · have hn : h₀ < 0 := lt_of_le_of_ne a hz
      have hd : 0 < h₁ - h₀ := by linarith
      rw [← neg_div_neg_eq h₀ (h₀ - h₁), neg_sub]
      exact ⟨div_nonneg (by linarith) hd.le, (div_le_one hd).mpr (by linarith)⟩

/-- The height at the crossing is nothing: it lies in the plane. -/
theorem cross_on {h₀ h₁ : ℝ} (hs : crosses h₀ h₁) : h₀ + cross h₀ h₁ * (h₁ - h₀) = 0 := by
  have hd := crosses_ne hs
  unfold cross
  split_ifs with hz
  · simp [hz]
  · field_simp
    ring

variable {E : Type*} [NormedAddCommGroup E] [InnerProductSpace ℝ E]

/-- In the ring's own frame (`q₀`, `q₁` the step's ends from its centre then and now, `n` its
normal), the point `crossing` gives is in the ring's plane. -/
theorem cross_point_on (q₀ q₁ n : E) (hs : crosses ⟪q₀, n⟫ ⟪q₁, n⟫) :
    ⟪q₀ + cross ⟪q₀, n⟫ ⟪q₁, n⟫ • (q₁ - q₀), n⟫ = 0 := by
  rw [inner_add_left, real_inner_smul_left, inner_sub_left]
  exact cross_on hs

/-- `crossing`'s `mu`, the `|cos|` of the step's way to a unit normal, lies in [0, 1]. -/
theorem slant_mem (d n : E) (hn : ‖n‖ = 1) (hd : d ≠ 0) : |⟪d, n⟫| / ‖d‖ ∈ Set.Icc 0 1 := by
  have hpos : 0 < ‖d‖ := norm_pos_iff.mpr hd
  refine ⟨by positivity, ?_⟩
  rw [div_le_one hpos]
  have := abs_real_inner_le_norm d n
  rwa [hn, mul_one] at this

/-! ## A flake's flight, solved -/

/-- `drift`'s velocity after `t` under a pull `a` and a drag `k`: `a/k + (v − a/k)·e^(−k·t)`. -/
noncomputable def vel (v a k t : ℝ) : ℝ := a / k + (v - a / k) * exp (-(k * t))

/-- `drift`'s place after `t`: `x + a/k·t + (v − a/k)·(1 − e^(−k·t))/k`. -/
noncomputable def pos (x v a k t : ℝ) : ℝ :=
  x + a / k * t + (v - a / k) * (1 - exp (-(k * t))) / k

theorem vel_zero (v a k : ℝ) : vel v a k 0 = v := by
  simp [vel]

theorem pos_zero (x v a k : ℝ) : pos x v a k 0 = x := by
  simp [pos]

theorem hasDerivAt_exp_neg (k t : ℝ) :
    HasDerivAt (fun s => exp (-(k * s))) (exp (-(k * t)) * -k) t := by
  have h : HasDerivAt (fun s => -(k * s)) (-k) t := by
    have h0 := (hasDerivAt_mul_const k).neg (x := t)
    simp only [mul_comm _ k] at h0
    exact h0
  exact h.exp

/-- `drift`'s velocity solves `dv/dt = a − k·v`. -/
theorem hasDerivAt_vel (v a : ℝ) {k : ℝ} (hk : k ≠ 0) (t : ℝ) :
    HasDerivAt (vel v a k) (a - k * vel v a k t) t := by
  have h := ((hasDerivAt_exp_neg k t).const_mul (v - a / k)).const_add (a / k)
  have e : a - k * vel v a k t = (v - a / k) * (exp (-(k * t)) * -k) := by
    simp only [vel]
    field_simp
    ring
  rw [e]
  exact h

/-- And its place moves at that velocity. -/
theorem hasDerivAt_pos (x v a : ℝ) {k : ℝ} (hk : k ≠ 0) (t : ℝ) :
    HasDerivAt (pos x v a k) (vel v a k t) t := by
  have h1 := ((hasDerivAt_id t).const_mul (a / k)).const_add x
  have h2 := (((hasDerivAt_exp_neg k t).const_sub 1).const_mul (v - a / k)).div_const k
  have h := h1.add h2
  have e : vel v a k t = a / k * 1 + (v - a / k) * -(exp (-(k * t)) * -k) / k := by
    simp only [vel]
    field_simp
  have f : pos x v a k = fun s => x + a / k * id s + (v - a / k) * (1 - exp (-(k * s))) / k := by
    funext s
    simp only [pos, id]
  rw [e, f]
  exact h

/-- A step of `s` and then one of `t` is a step of `s + t`: the velocity. -/
theorem vel_add (v a k s t : ℝ) : vel (vel v a k s) a k t = vel v a k (s + t) := by
  unfold vel
  rw [show -(k * (s + t)) = -(k * s) + -(k * t) by ring, exp_add]
  ring

/-- And the place. -/
theorem pos_add (x v a k s t : ℝ) :
    pos (pos x v a k s) (vel v a k s) a k t = pos x v a k (s + t) := by
  unfold pos vel
  rw [show -(k * (s + t)) = -(k * s) + -(k * t) by ring, exp_add]
  ring

/-- One frame of `h`: `[x, v]` on by `drift`. -/
noncomputable def step (a k h : ℝ) (p : ℝ × ℝ) : ℝ × ℝ := (pos p.1 p.2 a k h, vel p.2 a k h)

/-- Frames of the lengths `hs`, one after another. -/
noncomputable def run (a k : ℝ) : List ℝ → ℝ × ℝ → ℝ × ℝ
  | [], p => p
  | h :: hs, p => run a k hs (step a k h p)

/-- Frames of any lengths land a flake where one step of their sum does: the same place at 30
frames a second as at 240. -/
theorem run_eq (a k : ℝ) (hs : List ℝ) (x v : ℝ) :
    run a k hs (x, v) = (pos x v a k hs.sum, vel v a k hs.sum) := by
  induction hs generalizing x v with
  | nil => simp [run, pos_zero, vel_zero]
  | cons h hs ih =>
    simp only [run, step, List.sum_cons]
    rw [ih, pos_add, vel_add]

/-- With no drag (`drift`'s `k ≤ 0` case) the fall is `x + v·t + a·t²/2`. -/
noncomputable def fall (x v a t : ℝ) : ℝ × ℝ := (x + v * t + a * t ^ 2 / 2, v + a * t)

theorem fall_add (x v a s t : ℝ) :
    fall (fall x v a s).1 (fall x v a s).2 a t = fall x v a (s + t) := by
  simp only [fall, Prod.mk.injEq]
  constructor <;> ring

/-! ## A flutter's sway -/

/-- `crashBits.js`'s sway over a step from age `b` to `c`: `A·(sin(ω·c + φ) − sin(ω·b + φ))`,
`A` the flutter times the flake's scale, `ω` `SWAY`. -/
noncomputable def sway (A ω φ b c : ℝ) : ℝ := A * (sin (ω * c + φ) - sin (ω * b + φ))

theorem sway_add (A ω φ a b c : ℝ) : sway A ω φ a b + sway A ω φ b c = sway A ω φ a c := by
  unfold sway
  ring

/-- The sway over a step is the integral of its speed, `A·ω·cos(ω·t + φ)`. -/
theorem sway_integral (A ω φ b c : ℝ) :
    ∫ t in b..c, A * (cos (ω * t + φ) * ω) = sway A ω φ b c := by
  have hd : ∀ t ∈ Set.uIcc b c,
      HasDerivAt (fun s => A * sin (ω * s + φ)) (A * (cos (ω * t + φ) * ω)) t := by
    intro t _
    have h : HasDerivAt (fun s => ω * s + φ) ω t := by
      simpa using ((hasDerivAt_id t).const_mul ω).add_const φ
    exact h.sin.const_mul A
  rw [intervalIntegral.integral_eq_sub_of_hasDerivAt hd
    (Continuous.intervalIntegrable (by fun_prop) b c)]
  unfold sway
  ring

/-! ## A grain knocked off the hull -/

/-- A knock's normal is drawn as the hull's way `u` plus a unit vector `r` (then made a unit,
which is a positive scale): it never faces back. -/
theorem drawn_ahead (u r : E) (hu : ‖u‖ = 1) (hr : ‖r‖ = 1) : 0 ≤ ⟪u + r, u⟫ := by
  rw [inner_add_left, real_inner_self_eq_norm_sq, hu]
  have h := neg_le_of_abs_le (abs_real_inner_le_norm r u)
  rw [hr, hu] at h
  linarith

/-- `crashBits.js`'s knock: a grain struck by a far heavier hull going at `s` along `u`, off a
face of normal `m`, leaves with `(1 + e)·s·max(0, m·u)·m`, `e` its bounce. -/
noncomputable def knock (e s : ℝ) (m u : E) : E := ((1 + e) * s * max 0 ⟪m, u⟫) • m

/-- It never sends a grain backwards. -/
theorem knock_ahead (e s : ℝ) (m u : E) (he : 0 ≤ 1 + e) (hs : 0 ≤ s) :
    0 ≤ ⟪knock e s m u, u⟫ := by
  unfold knock
  rw [real_inner_smul_left]
  have h : 0 ≤ max 0 ⟪m, u⟫ * ⟪m, u⟫ := by
    rcases le_total 0 ⟪m, u⟫ with hi | hi
    · rw [max_eq_right hi]
      exact mul_self_nonneg _
    · rw [max_eq_left hi]
      simp
  calc (0 : ℝ) ≤ (1 + e) * s * (max 0 ⟪m, u⟫ * ⟪m, u⟫) :=
        mul_nonneg (mul_nonneg he hs) h
    _ = (1 + e) * s * max 0 ⟪m, u⟫ * ⟪m, u⟫ := by ring

/-- Nor faster than twice the hull, with a bounce `e ≤ 1`. -/
theorem knock_le (e s : ℝ) (m u : E) (he0 : 0 ≤ e) (he1 : e ≤ 1) (hs : 0 ≤ s)
    (hm : ‖m‖ = 1) (hu : ‖u‖ = 1) : ‖knock e s m u‖ ≤ 2 * s := by
  unfold knock
  have hi : ⟪m, u⟫ ≤ 1 := by
    have h := real_inner_le_norm m u
    rw [hm, hu] at h
    linarith
  have h0 : 0 ≤ max 0 ⟪m, u⟫ := le_max_left _ _
  have h1 : max 0 ⟪m, u⟫ ≤ 1 := max_le zero_le_one hi
  have hc : 0 ≤ (1 + e) * s := mul_nonneg (by linarith) hs
  rw [norm_smul, hm, mul_one, Real.norm_eq_abs, abs_of_nonneg (mul_nonneg hc h0)]
  have := mul_le_mul_of_nonneg_left h1 hc
  nlinarith

end

end Rings
