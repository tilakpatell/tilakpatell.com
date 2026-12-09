module

public import Proofs.Sky

/-!
# The boost's maths, proved

The boost's three looks (the owner's pick, 2026-12-09:
`docs/decisions/2026-12-09-the-boost-look.md`) and the feel they share, stated over the reals and
proved.

The Starlight shift (`src/lib/three/starShift.js`'s `bendLight` and `shiftTint`, and their GLSL
twins in `STAR_SHIFT_GLSL`):

* `bend_bounds`, `bend_den_pos`: the bent cosine is a cosine, its sum never divided by nothing;
* `bend_toward`: every light is bent toward the heading, never away;
* `bend_strictMono`: a light nearer the heading stays nearer, so the sky never folds;
* `bend_ahead`, `bend_behind`, `bend_at_rest`: the heading and the point behind stay put, and
  at rest nothing moves;
* `bend_unbend`: every seen light came from one place, so the sky has no hole and no double;
* `seen_unit`, `seen_cos`: the light is drawn at its own distance, at the bent angle;
* `tint_glow_bounds`, `channel_pos`, `tintK_mono`, `tint_at_rest`: its colour, brighter ahead,
  dimmer round the rim but never below nothing (`unclamped_rim_negative`: the first version was).

The Edge rush (`src/components/universe/rush.js`'s `rushed`):

* `weights_pos`, `mean_bounds`: each colour is a weighted mean of what it reads, so the rush moves
  light and never makes or takes it;
* `red_over_blue_mono`: the further back a read, the redder its share (the fringe);
* `readAt_between`, `rush_step_le`, `taps_bounds`: every read lies between the pixel and the
  point flown at, never past it;
* `taps_length`: the cost, one read a tap, whatever the rush and with the fringe;
* `rush_still_middle`: the middle holds still.

The heat haze (`rush.js`'s `hazed`): `noise2_unit` and `haze_shift_le`, the picture moved no more
than half its `wave`. The Engine burn (`src/components/universe/engines.js`): `burnReach_bounds`,
`burnReach_mono`, `glowCap_bounds`, `burn_full_length`. The surge and the rumble
(`src/lib/flight/speedFeel.js`): `surgeShape_bounds`, `surge_lit_still`, `surge_step_le` (the
camera never steps), `rumble_bounds` with `rumble_under_crash`, `shake_mono`, and `beta_bounds`.
-/

open Real Sky

namespace Boost

public section

/-! ## The Starlight shift's bend (`bendLight`, `starBend`) -/

/-- `bendLight`'s cosine: a light at cosine `c` from the heading, seen at a share `b` of light's
speed along it, is seen at `(c + b) / (1 + b c)` (relativistic aberration). -/
noncomputable def bend (b c : ℝ) : ℝ := (c + b) / (1 + b * c)

theorem bend_den_pos {b c : ℝ} (hb0 : 0 ≤ b) (hb1 : b < 1) (hc : -1 ≤ c) : 0 < 1 + b * c := by
  nlinarith [mul_nonneg hb0 (show 0 ≤ c + 1 by linarith)]

theorem bend_at_rest (c : ℝ) : bend 0 c = c := by simp [bend]

theorem bend_ahead {b : ℝ} (hb : -1 < b) : bend b 1 = 1 := by
  change (1 + b) / (1 + b * 1) = 1
  rw [mul_one]
  exact div_self (by linarith : (0 : ℝ) < 1 + b).ne'

theorem bend_behind {b : ℝ} (hb : b < 1) : bend b (-1) = -1 := by
  change (-1 + b) / (1 + b * -1) = -1
  have h : (0 : ℝ) < 1 + b * -1 := by linarith
  rw [div_eq_iff h.ne']
  ring

theorem bend_bounds {b c : ℝ} (hb0 : 0 ≤ b) (hb1 : b < 1) (hc0 : -1 ≤ c) (hc1 : c ≤ 1) :
    -1 ≤ bend b c ∧ bend b c ≤ 1 := by
  have hd := bend_den_pos hb0 hb1 hc0
  unfold bend
  constructor
  · rw [le_div_iff₀ hd]
    nlinarith [mul_nonneg (show 0 ≤ 1 + b by linarith) (show 0 ≤ 1 + c by linarith)]
  · rw [div_le_iff₀ hd]
    nlinarith [mul_nonneg (show 0 ≤ 1 - b by linarith) (show 0 ≤ 1 - c by linarith)]

theorem bend_toward {b c : ℝ} (hb0 : 0 ≤ b) (hb1 : b < 1) (hc0 : -1 ≤ c) (hc1 : c ≤ 1) :
    c ≤ bend b c := by
  have hd := bend_den_pos hb0 hb1 hc0
  unfold bend
  rw [le_div_iff₀ hd]
  nlinarith [mul_nonneg hb0 (mul_nonneg (show 0 ≤ 1 - c by linarith) (show 0 ≤ 1 + c by linarith))]

theorem bend_strictMono {b c d : ℝ} (hb0 : 0 ≤ b) (hb1 : b < 1) (hc : -1 ≤ c) (hcd : c < d) :
    bend b c < bend b d := by
  have h1 := bend_den_pos hb0 hb1 hc
  have h2 := bend_den_pos hb0 hb1 (show -1 ≤ d by linarith)
  have hb2 : 0 < 1 - b ^ 2 := by nlinarith [mul_pos (sub_pos.mpr hb1) (show 0 < 1 + b by linarith)]
  unfold bend
  rw [div_lt_div_iff₀ h1 h2]
  nlinarith [mul_pos (sub_pos.mpr hcd) hb2]

/-- Bent back at `−b` and on again at `b`, a light is where it was: the bend is one to one and
onto, so no two stars are drawn at one place and no place on the sky is left without its star. -/
theorem bend_unbend {b s : ℝ} (hb0 : 0 ≤ b) (hb1 : b < 1) (hs1 : s ≤ 1) :
    bend b (bend (-b) s) = s := by
  have hd : 0 < 1 - b * s := by nlinarith [mul_nonneg hb0 (show 0 ≤ 1 - s by linarith)]
  have hu : bend (-b) s * (1 - b * s) = s - b := by
    change (s + -b) / (1 + -b * s) * (1 - b * s) = s - b
    rw [show (1 : ℝ) + -b * s = 1 - b * s by ring, div_mul_cancel₀ _ hd.ne']
    ring
  have hb2 : 0 < 1 - b ^ 2 := by nlinarith [mul_pos (sub_pos.mpr hb1) (show 0 < 1 + b by linarith)]
  have hpos : 0 < 1 + b * bend (-b) s := by
    have h : (1 + b * bend (-b) s) * (1 - b * s) = 1 - b ^ 2 := by linear_combination b * hu
    nlinarith
  change (bend (-b) s + b) / (1 + b * bend (-b) s) = s
  rw [div_eq_iff hpos.ne']
  linear_combination hu

/-- The light is drawn at its own distance: `fwd · cs + u · √(1 − cs²)`, `u` the unit way across
the heading in the plane of the light and the heading (`bendLight`'s `p / l`), is a unit way. -/
theorem seen_unit {E : Type*} [NormedAddCommGroup E] [InnerProductSpace ℝ E] {f u : E}
    (hf : ‖f‖ = 1) (hu : ‖u‖ = 1) (hfu : inner ℝ f u = 0) {cs : ℝ} (hcs : cs ^ 2 ≤ 1) :
    ‖cs • f + √(1 - cs ^ 2) • u‖ = 1 := by
  have hs : √(1 - cs ^ 2) ^ 2 = 1 - cs ^ 2 := Real.sq_sqrt (by linarith)
  have h : ‖cs • f + √(1 - cs ^ 2) • u‖ ^ 2 = 1 := by
    rw [norm_add_sq_real, norm_smul, norm_smul, real_inner_smul_left, real_inner_smul_right, hfu,
      hf, hu, Real.norm_eq_abs, Real.norm_eq_abs, mul_pow, mul_pow, sq_abs, sq_abs, hs]
    ring
  nlinarith [norm_nonneg (cs • f + √(1 - cs ^ 2) • u)]

/-- …and at the bent angle: its cosine with the heading is `cs`. -/
theorem seen_cos {E : Type*} [NormedAddCommGroup E] [InnerProductSpace ℝ E] {f u : E}
    (hf : ‖f‖ = 1) (hfu : inner ℝ f u = 0) (cs s : ℝ) :
    inner ℝ f (cs • f + s • u) = cs := by
  rw [inner_add_right, real_inner_smul_right, real_inner_smul_right, real_inner_self_eq_norm_sq,
    hf, hfu]
  ring

/-! ## The Starlight shift's colour (`shiftTint`, `starTint`) -/

/-- GLSL's `clamp(x, -1.0, 1.0)`. -/
def clampOne (x : ℝ) : ℝ := max (-1) (min 1 x)

theorem clampOne_bounds (x : ℝ) : -1 ≤ clampOne x ∧ clampOne x ≤ 1 :=
  ⟨le_max_left _ _, max_le (by norm_num) (min_le_left _ _)⟩

theorem clampOne_mono {x y : ℝ} (h : x ≤ y) : clampOne x ≤ clampOne y :=
  max_le_max (le_refl _) (min_le_min (le_refl _) h)

/-- `shiftTint`'s `k`: how far a light seen at cosine `c` is toward the blue (above 0) or the red,
from `ahead` (0.82) on, at the share `b` and times the `tint` (1.7), held to ±1 after them. -/
noncomputable def tintK (ahead tint b c : ℝ) : ℝ :=
  clampOne (clampOne ((c - ahead) / (1 - ahead)) * b * tint)

/-- The light's brightness at `k`: `1 + g k` (`g` 0.9). -/
def glow (g k : ℝ) : ℝ := 1 + g * k

theorem glow_bounds {g k : ℝ} (hg : 0 ≤ g) (hk : -1 ≤ k ∧ k ≤ 1) :
    1 - g ≤ glow g k ∧ glow g k ≤ 1 + g := by
  unfold glow
  constructor
  · nlinarith [mul_nonneg hg (show 0 ≤ k + 1 by linarith [hk.1])]
  · nlinarith [mul_nonneg hg (show 0 ≤ 1 - k by linarith [hk.2])]

/-- With `g` 0.9 a light is never under a tenth of itself, nor over 1.9 of it. -/
theorem tint_glow_bounds {g ahead tint b c : ℝ} (hg : 0 ≤ g) :
    1 - g ≤ glow g (tintK ahead tint b c) ∧ glow g (tintK ahead tint b c) ≤ 1 + g :=
  glow_bounds hg (clampOne_bounds _)

/-- A colour's channel at `k`: `glow · (1 + (x − 1)|k|)`, `x` that channel of the colour it goes
toward (`BLUE` or `RED`, each channel of them over nothing). -/
noncomputable def channel (g x k : ℝ) : ℝ := glow g k * (1 + (x - 1) * |k|)

theorem channel_pos {g x k : ℝ} (hg0 : 0 ≤ g) (hg1 : g < 1) (hx : 0 < x)
    (hk : -1 ≤ k ∧ k ≤ 1) : 0 < channel g x k := by
  unfold channel
  have h1 : 0 < glow g k := by linarith [(glow_bounds hg0 hk).1]
  have ha : |k| ≤ 1 := abs_le.mpr hk
  have h2 : 0 < 1 + (x - 1) * |k| := by
    rcases le_total x 1 with h | h <;>
      nlinarith [mul_nonneg (sub_nonneg.mpr h) (sub_nonneg.mpr ha),
        mul_nonneg (sub_nonneg.mpr h) (abs_nonneg k)]
  exact mul_pos h1 h2

/-- Nearer the heading, never redder: `k` never falls as the cosine rises. -/
theorem tintK_mono {ahead tint b c d : ℝ} (ha : ahead < 1) (hbt : 0 ≤ b * tint) (hcd : c ≤ d) :
    tintK ahead tint b c ≤ tintK ahead tint b d := by
  unfold tintK
  apply clampOne_mono
  rw [mul_assoc, mul_assoc]
  apply mul_le_mul_of_nonneg_right _ hbt
  apply clampOne_mono
  rw [div_le_div_iff_of_pos_right (by linarith)]
  linarith

theorem tint_at_rest (ahead tint c : ℝ) : tintK ahead tint 0 c = 0 := by
  simp [tintK, clampOne]

/-- Without the hold to ±1 after the share (the first version), the rim's light went below
nothing at the top of super speed (`b` 0.75): why `tintK` holds it. -/
theorem unclamped_rim_negative :
    1 + 0.9 * (clampOne ((-1 - 0.82) / (1 - 0.82)) * 0.75 * 1.7) < (0 : ℝ) := by
  norm_num [clampOne]

/-! ## The Edge rush (`rushed`) -/

/-- A read's weights, red, green and blue, by how far back along the way it reads (`t`, 0 to 1):
`(1 − 0.6 t) (0.3 + (t, 1 − |2t − 1|, 1 − t))`. -/
noncomputable def wRed (t : ℝ) : ℝ := (1 - 3 / 5 * t) * (3 / 10 + t)

/-- …green… -/
noncomputable def wGreen (t : ℝ) : ℝ := (1 - 3 / 5 * t) * (3 / 10 + (1 - |2 * t - 1|))

/-- …and blue. -/
noncomputable def wBlue (t : ℝ) : ℝ := (1 - 3 / 5 * t) * (3 / 10 + (1 - t))

theorem weights_pos {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) :
    0 < wRed t ∧ 0 < wGreen t ∧ 0 < wBlue t := by
  have ha : 0 < 1 - 3 / 5 * t := by linarith
  have hg : |2 * t - 1| ≤ 1 := abs_le.mpr ⟨by linarith, by linarith⟩
  exact ⟨mul_pos ha (by linarith), mul_pos ha (by linarith), mul_pos ha (by linarith)⟩

/-- The fringe: the further back a read, the more red it gives against blue. -/
theorem red_over_blue_mono {s t : ℝ} (h0 : 0 ≤ s) (hst : s < t) (h1 : t ≤ 1) :
    wRed s / wBlue s < wRed t / wBlue t := by
  have hA : ∀ u : ℝ, 0 ≤ u → u ≤ 1 → wRed u / wBlue u = (3 / 10 + u) / (13 / 10 - u) := by
    intro u _ hu1
    unfold wRed wBlue
    rw [mul_div_mul_left _ _ (by linarith : (0 : ℝ) < 1 - 3 / 5 * u).ne']
    congr 1
    ring
  rw [hA s h0 (by linarith), hA t (by linarith) h1,
    div_lt_div_iff₀ (by linarith) (by linarith)]
  nlinarith

/-- Each colour of the rush is a weighted mean of its reads (`acc / ws`), the weights all over
nothing: so it lies between the least and the most it read. The rush moves light along the
picture; it never makes light, nor takes it. -/
theorem mean_bounds {ι : Type*} (s : Finset ι) (hs : s.Nonempty) (w x : ι → ℝ) {lo hi : ℝ}
    (hw : ∀ i ∈ s, 0 < w i) (hx : ∀ i ∈ s, lo ≤ x i ∧ x i ≤ hi) :
    lo ≤ (∑ i ∈ s, w i * x i) / ∑ i ∈ s, w i ∧ (∑ i ∈ s, w i * x i) / ∑ i ∈ s, w i ≤ hi := by
  have hW : 0 < ∑ i ∈ s, w i := Finset.sum_pos hw hs
  constructor
  · rw [le_div_iff₀ hW, Finset.mul_sum]
    exact Finset.sum_le_sum fun i hi' => by nlinarith [(hx i hi').1, hw i hi']
  · rw [div_le_iff₀ hW, Finset.mul_sum]
    exact Finset.sum_le_sum fun i hi' => by nlinarith [(hx i hi').2, hw i hi']

/-- A read's place along one axis of the canvas: `uv − (uv − v) a`, back toward the point flown
at, `v`, by `a` (`k · length · t`). -/
def readAt (uv v a : ℝ) : ℝ := uv - (uv - v) * a

theorem readAt_between {uv v a : ℝ} (h0 : 0 ≤ a) (h1 : a ≤ 1) :
    min uv v ≤ readAt uv v a ∧ readAt uv v a ≤ max uv v := by
  unfold readAt
  rcases le_total uv v with h | h
  · rw [min_eq_left h, max_eq_right h]
    constructor <;>
      nlinarith [mul_nonneg (sub_nonneg.mpr h) h0,
        mul_nonneg (sub_nonneg.mpr h) (sub_nonneg.mpr h1)]
  · rw [min_eq_right h, max_eq_left h]
    constructor <;>
      nlinarith [mul_nonneg (sub_nonneg.mpr h) h0,
        mul_nonneg (sub_nonneg.mpr h) (sub_nonneg.mpr h1)]

/-- `rushed`'s `k`: the rush `r` over its `full` (0.6), times the edge's `e` squared. -/
noncomputable def rushK (full r e : ℝ) : ℝ := r / full * e ^ 2

/-- A read goes back at most `length / full` of the way (0.1 / 0.6, a sixth): with `rush_step_le`
and `readAt_between`, never past the point flown at. -/
theorem rush_step_le {full len r e t : ℝ} (hf : 0 < full) (hr0 : 0 ≤ r) (hr1 : r ≤ 1)
    (he0 : 0 ≤ e) (he1 : e ≤ 1) (ht0 : 0 ≤ t) (ht1 : t ≤ 1) (hl : 0 ≤ len) :
    0 ≤ rushK full r e * len * t ∧ rushK full r e * len * t ≤ len / full := by
  have he2 : e ^ 2 ≤ 1 := by nlinarith
  have hq : r / full ≤ 1 / full := by rw [div_le_div_iff_of_pos_right hf]; exact hr1
  have hk0 : 0 ≤ rushK full r e := mul_nonneg (div_nonneg hr0 hf.le) (sq_nonneg e)
  have hk1 : rushK full r e ≤ 1 / full := by
    unfold rushK
    calc r / full * e ^ 2 ≤ 1 / full * 1 :=
          mul_le_mul hq he2 (sq_nonneg e) (div_nonneg zero_le_one hf.le)
      _ = 1 / full := mul_one _
  refine ⟨mul_nonneg (mul_nonneg hk0 hl) ht0, ?_⟩
  have h1 : rushK full r e * len ≤ 1 / full * len := mul_le_mul_of_nonneg_right hk1 hl
  have h2 : rushK full r e * len * t ≤ rushK full r e * len := by
    nlinarith [mul_nonneg (mul_nonneg hk0 hl) (sub_nonneg.mpr ht1)]
  calc rushK full r e * len * t ≤ 1 / full * len := h2.trans h1
    _ = len / full := by ring

theorem tap_bounds {n i : ℕ} {j : ℝ} (hi : i < n) (hj0 : 0 ≤ j) (hj1 : j < 1) :
    0 ≤ ((i : ℝ) + j) / n ∧ ((i : ℝ) + j) / n < 1 := by
  have hn : (0 : ℝ) < n := by exact_mod_cast Nat.zero_lt_of_lt hi
  have hi' : (i : ℝ) + 1 ≤ n := by exact_mod_cast Nat.succ_le_of_lt hi
  refine ⟨div_nonneg (add_nonneg (Nat.cast_nonneg i) hj0) hn.le, ?_⟩
  rw [div_lt_one hn]
  linarith

/-- The rush's reads at one pixel: one a tap, at `t = (i + j) / n` (`j` the blue noise's). -/
noncomputable def taps (n : ℕ) (j : ℝ) : List ℝ :=
  (List.range n).map fun i : ℕ => ((i : ℝ) + j) / n

/-- Its cost: `RUSH_TAPS` reads, whatever the rush, and the fringe none more. -/
theorem taps_length (n : ℕ) (j : ℝ) : (taps n j).length = n := by simp [taps]

theorem taps_bounds {n : ℕ} {j : ℝ} (hj0 : 0 ≤ j) (hj1 : j < 1) :
    ∀ t ∈ taps n j, 0 ≤ t ∧ t < 1 := by
  intro t ht
  simp only [taps, List.mem_map, List.mem_range] at ht
  obtain ⟨i, hi, rfl⟩ := ht
  exact tap_bounds hi hj0 hj1

/-- GLSL's `mix(a, b, t)`. -/
def mix (a b t : ℝ) : ℝ := a + (b - a) * t

/-- GLSL's `smoothstep(a, b, x)`, as `Sky.smooth` is (whose body is its own file's). -/
noncomputable def edge (a b x : ℝ) : ℝ :=
  max 0 (min 1 ((x - a) / (b - a))) ^ 2 * (3 - 2 * max 0 (min 1 ((x - a) / (b - a))))

theorem edge_below {a b x : ℝ} (hab : a < b) (hx : x ≤ a) : edge a b x = 0 := by
  have h : (x - a) / (b - a) ≤ 0 := by
    rw [div_le_iff₀ (by linarith)]
    linarith
  have hc : max 0 (min 1 ((x - a) / (b - a))) = 0 := by
    rw [min_eq_right (by linarith)]
    exact max_eq_left h
  simp [edge, hc]

/-- The middle holds still: within the edge's `a` (0.16) of it, the rush leaves the picture as
it was. -/
theorem rush_still_middle {full r lin acc a b x : ℝ} (hab : a < b) (hx : x ≤ a) :
    mix lin acc (min 1 (4 * rushK full r (edge a b x))) = lin := by
  rw [edge_below hab hx]
  simp [rushK, mix]

/-! ## The heat haze (`hazed`) -/

theorem mix_unit {a b t : ℝ} (ha : 0 ≤ a ∧ a ≤ 1) (hb : 0 ≤ b ∧ b ≤ 1) (ht : 0 ≤ t ∧ t ≤ 1) :
    0 ≤ mix a b t ∧ mix a b t ≤ 1 := by
  unfold mix
  constructor <;>
    nlinarith [mul_nonneg ha.1 (sub_nonneg.mpr ht.2), mul_nonneg hb.1 ht.1,
      mul_nonneg (sub_nonneg.mpr ha.2) (sub_nonneg.mpr ht.2), mul_nonneg (sub_nonneg.mpr hb.2) ht.1]

/-- `hazeNoise`: the four corners' hashes mixed by the eased place between them. -/
def noise2 (h00 h10 h01 h11 fx fy : ℝ) : ℝ :=
  mix (mix h00 h10 (ease fx)) (mix h01 h11 (ease fx)) (ease fy)

theorem noise2_unit {h00 h10 h01 h11 fx fy : ℝ} (h1 : 0 ≤ h00 ∧ h00 ≤ 1) (h2 : 0 ≤ h10 ∧ h10 ≤ 1)
    (h3 : 0 ≤ h01 ∧ h01 ≤ 1) (h4 : 0 ≤ h11 ∧ h11 ≤ 1) (hx : 0 ≤ fx ∧ fx ≤ 1)
    (hy : 0 ≤ fy ∧ fy ≤ 1) : 0 ≤ noise2 h00 h10 h01 h11 fx fy ∧ noise2 h00 h10 h01 h11 fx fy ≤ 1 :=
  mix_unit (mix_unit h1 h2 (ease_bounds hx.1 hx.2)) (mix_unit h3 h4 (ease_bounds hx.1 hx.2))
    (ease_bounds hy.1 hy.2)

/-- The haze's weight: `exp(−r²) (1 − h)`, `h` how far down the flame (0 to 1). -/
theorem haze_weight_unit {r h : ℝ} (h0 : 0 ≤ h) (h1 : h ≤ 1) :
    0 ≤ exp (-(r ^ 2)) * (1 - h) ∧ exp (-(r ^ 2)) * (1 - h) ≤ 1 := by
  have he : exp (-(r ^ 2)) ≤ 1 := by
    rw [← Real.exp_zero]
    exact Real.exp_le_exp.mpr (by nlinarith [sq_nonneg r])
  have hp := exp_pos (-(r ^ 2))
  constructor <;> nlinarith [mul_nonneg hp.le h0]

/-- The haze moves the picture, along each axis, no more than half its `wave` (0.006): a
shimmer, never a tear. -/
theorem haze_shift_le {n wave K m : ℝ} (hn : 0 ≤ n ∧ n ≤ 1) (hw : 0 ≤ wave)
    (hK : 0 ≤ K ∧ K ≤ 1) (hm : 0 ≤ m ∧ m ≤ 1) : |(n - 1 / 2) * wave * K * m| ≤ wave / 2 := by
  rw [abs_mul, abs_mul, abs_mul, abs_of_nonneg hw, abs_of_nonneg hK.1, abs_of_nonneg hm.1]
  have h1 : |n - 1 / 2| ≤ 1 / 2 := abs_le.mpr ⟨by linarith [hn.1], by linarith [hn.2]⟩
  calc |n - 1 / 2| * wave * K * m ≤ 1 / 2 * wave * 1 * 1 := by
        refine mul_le_mul ?_ hm.2 hm.1 (by linarith)
        refine mul_le_mul ?_ hK.2 hK.1 (by linarith)
        exact mul_le_mul_of_nonneg_right h1 hw
    _ = wave / 2 := by ring

/-! ## The Engine burn (`burnReach`, `glowCap`) -/

/-- `Math.max(0, Math.min(1, x))`, the engines' own (as `Sky.clamp01`). -/
def unit (x : ℝ) : ℝ := max 0 (min 1 x)

theorem unit_nonneg (x : ℝ) : 0 ≤ unit x := le_max_left _ _

theorem unit_le_one (x : ℝ) : unit x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem unit_mono {x y : ℝ} (h : x ≤ y) : unit x ≤ unit y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

/-- `burnReach(boost)`: how many times its cap a flame reaches, `1 + reach · clamp01 boost`. -/
def burnReach (reach b : ℝ) : ℝ := 1 + reach * unit b

theorem burnReach_bounds {reach b : ℝ} (hr : 0 ≤ reach) :
    1 ≤ burnReach reach b ∧ burnReach reach b ≤ 1 + reach := by
  unfold burnReach
  have h0 := unit_nonneg b
  have h1 := unit_le_one b
  constructor
  · nlinarith [mul_nonneg hr h0]
  · nlinarith [mul_le_mul_of_nonneg_left h1 hr]

theorem burnReach_mono {reach a b : ℝ} (hr : 0 ≤ reach) (h : a ≤ b) :
    burnReach reach a ≤ burnReach reach b := by
  unfold burnReach
  linarith [mul_le_mul_of_nonneg_left (unit_mono h) hr]

/-- `glowCap(boost)`: the brightest a glow is let be, `cap · (1 + glow · clamp01 boost)`. -/
def glowCap (cap glow b : ℝ) : ℝ := cap * (1 + glow * unit b)

theorem glowCap_bounds {cap glow b : ℝ} (hc : 0 ≤ cap) (hg : 0 ≤ glow) :
    cap ≤ glowCap cap glow b ∧ glowCap cap glow b ≤ cap * (1 + glow) := by
  unfold glowCap
  have h0 := unit_nonneg b
  have h1 := unit_le_one b
  constructor
  · nlinarith [mul_nonneg hc (mul_nonneg hg h0)]
  · nlinarith [mul_nonneg hc (mul_nonneg hg (sub_nonneg.mpr h1))]

/-- At the full of the boost the flame is three quarters of its ship (`FLAME_CAP` 0.75,
`BURN.reach` 0): shorter than the ship. The first burn's reach of 2 made it 2.55, the owner's
“a bit to long”; the second's, 0.8 on a cap of 0.85, 1.53, and “when it's super long it
looks weird”. -/
theorem burn_full_length :
    (0.6 : ℝ) < 0.75 * burnReach 0 1 ∧ 0.75 * burnReach 0 1 < 1 ∧
      (1.5 : ℝ) < 0.85 * burnReach 0.8 1 ∧ (2.5 : ℝ) < 0.85 * burnReach 2 1 := by
  norm_num [burnReach, unit]

/-! ## The surge, the rumble and the share of light's speed (`speedFeel.js`) -/

/-- The surge as the camera takes it: `4 s (1 − s)`, `s` lit at 1 and dying away. -/
def surgeShape (s : ℝ) : ℝ := 4 * s * (1 - s)

theorem surgeShape_bounds {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    0 ≤ surgeShape s ∧ surgeShape s ≤ 1 := by
  unfold surgeShape
  constructor
  · nlinarith [mul_nonneg h0 (sub_nonneg.mpr h1)]
  · nlinarith [sq_nonneg (2 * s - 1)]

/-- As the burn lights (`s` 1) the surge is nothing, so the camera starts where it was. -/
theorem surge_lit_still : surgeShape 1 = 0 := by norm_num [surgeShape]

theorem surgeShape_lipschitz {a b : ℝ} (ha0 : 0 ≤ a) (ha1 : a ≤ 1) (hb0 : 0 ≤ b) (hb1 : b ≤ 1) :
    |surgeShape a - surgeShape b| ≤ 4 * |a - b| := by
  have h : surgeShape a - surgeShape b = 4 * (a - b) * (1 - a - b) := by
    unfold surgeShape
    ring
  have hab : |1 - a - b| ≤ 1 := abs_le.mpr ⟨by linarith, by linarith⟩
  rw [h, abs_mul, abs_mul, abs_of_pos (by norm_num : (0 : ℝ) < 4)]
  nlinarith [mul_nonneg (abs_nonneg (a - b)) (sub_nonneg.mpr hab)]

theorem surge_decays {s rate dt : ℝ} (hs : 0 ≤ s) (hr : 0 ≤ rate) (hdt : 0 ≤ dt) :
    0 ≤ s * exp (-(rate * dt)) ∧ s * exp (-(rate * dt)) ≤ s := by
  have h1 : exp (-(rate * dt)) ≤ 1 := by
    rw [← Real.exp_zero]
    exact Real.exp_le_exp.mpr (by nlinarith [mul_nonneg hr hdt])
  exact ⟨mul_nonneg hs (exp_pos _).le, by nlinarith [mul_nonneg hs (sub_nonneg.mpr h1)]⟩

/-- The camera never steps: a frame of `dt` moves the surge by at most `4 · rate · dt` (3.5 a
second: under a quarter of its whole at 60 frames a second, `surge_step_at_60`). -/
theorem surge_step_le {s rate dt : ℝ} (hs0 : 0 ≤ s) (hs1 : s ≤ 1) (hr : 0 ≤ rate)
    (hdt : 0 ≤ dt) :
    |surgeShape (s * exp (-(rate * dt))) - surgeShape s| ≤ 4 * (rate * dt) := by
  obtain ⟨h0, h1⟩ := surge_decays hs0 hr hdt
  have hl := surgeShape_lipschitz h0 (h1.trans hs1) hs0 hs1
  have he : 1 - rate * dt ≤ exp (-(rate * dt)) := by
    linarith [Real.add_one_le_exp (-(rate * dt))]
  have hrd : 0 ≤ rate * dt := mul_nonneg hr hdt
  have hd : |s * exp (-(rate * dt)) - s| ≤ rate * dt := by
    rw [abs_sub_comm, abs_of_nonneg (by linarith)]
    nlinarith [mul_le_mul_of_nonneg_left (show 1 - exp (-(rate * dt)) ≤ rate * dt by linarith) hs0,
      mul_le_mul_of_nonneg_right hs1 hrd]
  linarith

theorem surge_step_at_60 : 4 * (3.5 * (1 / 60 : ℝ)) < 1 / 4 := by norm_num

/-- `speedFeel.js`'s rumble: `still · rush · (steady + lit · s)` (0.25 and 0.3). -/
def rumble (steady lit still rush s : ℝ) : ℝ := still * rush * (steady + lit * s)

theorem rumble_bounds {steady lit still rush s : ℝ} (hst : 0 ≤ steady) (hl : 0 ≤ lit)
    (h1 : 0 ≤ still ∧ still ≤ 1) (h2 : 0 ≤ rush ∧ rush ≤ 1) (h3 : 0 ≤ s ∧ s ≤ 1) :
    0 ≤ rumble steady lit still rush s ∧ rumble steady lit still rush s ≤ steady + lit := by
  unfold rumble
  have hx0 : 0 ≤ steady + lit * s := by nlinarith [mul_nonneg hl h3.1]
  have hx1 : steady + lit * s ≤ steady + lit := by nlinarith [mul_le_mul_of_nonneg_left h3.2 hl]
  have hsr0 : 0 ≤ still * rush := mul_nonneg h1.1 h2.1
  have hsr : still * rush ≤ 1 := by nlinarith [mul_le_mul h1.2 h2.2 h2.1 zero_le_one]
  refine ⟨mul_nonneg hsr0 hx0, ?_⟩
  calc still * rush * (steady + lit * s) ≤ 1 * (steady + lit) :=
        mul_le_mul hsr hx1 hx0 zero_le_one
    _ = steady + lit := one_mul _

/-- At its most, the boost's rumble (0.55) is under a crash's knock (0.9). -/
theorem rumble_under_crash : (0.25 : ℝ) + 0.3 < 0.9 := by norm_num

/-- The shake goes with the square of its trauma (`lib/three/feel.js`): less trauma, less shake. -/
theorem shake_mono {o a b : ℝ} (ho : 0 ≤ o) (ha : 0 ≤ a) (hab : a ≤ b) : o * a ^ 2 ≤ o * b ^ 2 :=
  mul_le_mul_of_nonneg_left (by nlinarith) ho

/-- `speedFeel.js`'s β: `still · min most (rushβ · rush + warpβ · warp)`, never past `most`
(0.75), so under light's own speed and the bend is defined (`bend_den_pos`). -/
noncomputable def beta (most rb wb still rush warp : ℝ) : ℝ :=
  still * min most (rb * rush + wb * warp)

theorem beta_bounds {most rb wb still rush warp : ℝ} (hm : 0 ≤ most) (hrb : 0 ≤ rb)
    (hwb : 0 ≤ wb) (h1 : 0 ≤ still ∧ still ≤ 1) (h2 : 0 ≤ rush) (h3 : 0 ≤ warp) :
    0 ≤ beta most rb wb still rush warp ∧ beta most rb wb still rush warp ≤ most := by
  unfold beta
  have hx : 0 ≤ min most (rb * rush + wb * warp) :=
    le_min hm (add_nonneg (mul_nonneg hrb h2) (mul_nonneg hwb h3))
  have hy : min most (rb * rush + wb * warp) ≤ most := min_le_left _ _
  exact ⟨mul_nonneg h1.1 hx, by nlinarith [mul_le_mul h1.2 hy hx zero_le_one]⟩

end

end Boost
