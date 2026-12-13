module

public import Proofs.Sky

/-!
# The boost's maths, proved

The boost's two looks (the owner's pick, 2026-12-09:
`docs/decisions/2026-12-09-the-boost-look.md`) and the feel they share, stated over the reals and
proved. The third the owner picked, the Starlight shift, bent and tinted the sky and was taken out
the same day; its theorems went with it (they are in this file's history).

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
`burnReach_mono`, `glowCap_bounds`, `burn_full_length`. The feel (`src/lib/flight/speedFeel.js`):
a moment's curve, the surge's and the flare's and the lens's swell's (`surgeShape_bounds`,
`surge_lit_still`, `surge_sets_off_still`, `surge_step_le`: the camera never steps,
`surge_let_go`, `flare_bounds`), the drop-out's lurch (`lurch_bounds`, `lurch_ends`,
`lurch_sets_off_still`), the levels' and the chase camera's two eases (`follow_within`: never past
where they're going, `follow_sets_off_still`), and the rumble (`rumble_bounds` with
`rumble_under_crash`, and `shake_mono`).
-/

open Real Sky

namespace Boost

public section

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

/-! ## The surge and the moments (`speedFeel.js`) -/

/-- The curve inside a moment's, `4 s (1 − s)`: the surge's own till 2026-12-09. -/
def hump (s : ℝ) : ℝ := 4 * s * (1 - s)

theorem hump_bounds {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) : 0 ≤ hump s ∧ hump s ≤ 1 := by
  unfold hump
  constructor
  · nlinarith [mul_nonneg h0 (sub_nonneg.mpr h1)]
  · nlinarith [sq_nonneg (2 * s - 1)]

theorem hump_lipschitz {a b : ℝ} (ha0 : 0 ≤ a) (ha1 : a ≤ 1) (hb0 : 0 ≤ b) (hb1 : b ≤ 1) :
    |hump a - hump b| ≤ 4 * |a - b| := by
  have h : hump a - hump b = 4 * (a - b) * (1 - a - b) := by
    unfold hump
    ring
  have hab : |1 - a - b| ≤ 1 := abs_le.mpr ⟨by linarith, by linarith⟩
  rw [h, abs_mul, abs_mul, abs_of_pos (by norm_num : (0 : ℝ) < 4)]
  nlinarith [mul_nonneg (abs_nonneg (a - b)) (sub_nonneg.mpr hab)]

/-- A moment's curve, `speedFeel.js`'s `bump`: `(4 s (1 − s))²`, `s` 1 as the moment starts and
dying away. The surge as the camera takes it, and the flare and the lens's swell of the boost
lighting and of going into super speed. -/
def surgeShape (s : ℝ) : ℝ := hump s ^ 2

theorem surgeShape_bounds {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    0 ≤ surgeShape s ∧ surgeShape s ≤ 1 := by
  obtain ⟨ha, hb⟩ := hump_bounds h0 h1
  unfold surgeShape
  exact ⟨sq_nonneg _, by nlinarith⟩

/-- As the burn lights (`s` 1) the surge is nothing, so the camera starts where it was. -/
theorem surge_lit_still : surgeShape 1 = 0 := by norm_num [surgeShape, hump]

/-- All of it halfway, at `s` ½ (`ln 2 / rate` in). -/
theorem surge_most : surgeShape (1 / 2) = 1 := by norm_num [surgeShape, hump]

/-- Near its start it is under `16 (1 − s)²`: the square of how far `s` has come. -/
theorem surge_near_start {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1) :
    surgeShape s ≤ 16 * (1 - s) ^ 2 := by
  obtain ⟨ha, -⟩ := hump_bounds h0 h1
  have hb : hump s ≤ 4 * (1 - s) := by
    unfold hump
    nlinarith [mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1)]
  unfold surgeShape
  nlinarith [mul_le_mul hb hb ha (ha.trans hb)]

/-- So it sets off from still: lit `t` seconds ago and dying at `rate`, it is under
`16 (rate · t)²`, where `4 s (1 − s)` was all but `4 · rate · t` and set off at once. -/
theorem surge_sets_off_still {rate t : ℝ} (hr : 0 ≤ rate) (ht : 0 ≤ t) :
    surgeShape (exp (-(rate * t))) ≤ 16 * (rate * t) ^ 2 := by
  have hrt : 0 ≤ rate * t := mul_nonneg hr ht
  have h1 : exp (-(rate * t)) ≤ 1 := by
    rw [← Real.exp_zero]
    exact Real.exp_le_exp.mpr (by linarith)
  have hd : 1 - exp (-(rate * t)) ≤ rate * t := by
    linarith [Real.add_one_le_exp (-(rate * t))]
  have hd0 : 0 ≤ 1 - exp (-(rate * t)) := by linarith
  have hn := surge_near_start (exp_pos (-(rate * t))).le h1
  nlinarith [mul_le_mul hd hd hd0 hrt]

theorem surgeShape_lipschitz {a b : ℝ} (ha0 : 0 ≤ a) (ha1 : a ≤ 1) (hb0 : 0 ≤ b) (hb1 : b ≤ 1) :
    |surgeShape a - surgeShape b| ≤ 8 * |a - b| := by
  obtain ⟨hfa0, hfa1⟩ := hump_bounds ha0 ha1
  obtain ⟨hfb0, hfb1⟩ := hump_bounds hb0 hb1
  have hd := hump_lipschitz ha0 ha1 hb0 hb1
  have hs : |hump a + hump b| ≤ 2 := abs_le.mpr ⟨by linarith, by linarith⟩
  have h : surgeShape a - surgeShape b = (hump a - hump b) * (hump a + hump b) := by
    unfold surgeShape
    ring
  rw [h, abs_mul]
  calc |hump a - hump b| * |hump a + hump b| ≤ 4 * |a - b| * 2 :=
        mul_le_mul hd hs (abs_nonneg _) (by positivity)
    _ = 8 * |a - b| := by ring

theorem surge_decays {s rate dt : ℝ} (hs : 0 ≤ s) (hr : 0 ≤ rate) (hdt : 0 ≤ dt) :
    0 ≤ s * exp (-(rate * dt)) ∧ s * exp (-(rate * dt)) ≤ s := by
  have h1 : exp (-(rate * dt)) ≤ 1 := by
    rw [← Real.exp_zero]
    exact Real.exp_le_exp.mpr (by nlinarith [mul_nonneg hr hdt])
  exact ⟨mul_nonneg hs (exp_pos _).le, by nlinarith [mul_nonneg hs (sub_nonneg.mpr h1)]⟩

/-- The camera never steps: a frame of `dt` moves the surge by at most `8 · rate · dt` (2.5 a
second: no more than a third of its whole at 60 frames a second, `surge_step_at_60`, and far
less in fact). -/
theorem surge_step_le {s rate dt : ℝ} (hs0 : 0 ≤ s) (hs1 : s ≤ 1) (hr : 0 ≤ rate)
    (hdt : 0 ≤ dt) :
    |surgeShape (s * exp (-(rate * dt))) - surgeShape s| ≤ 8 * (rate * dt) := by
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

theorem surge_step_at_60 : 8 * (2.5 * (1 / 60 : ℝ)) ≤ 1 / 3 := by norm_num

/-- Let go once `s` is under a thousandth (`speedFeel.js`), the curve steps by under
`1 / 50000`: not seen. -/
theorem surge_let_go {s : ℝ} (h0 : 0 ≤ s) (h1 : s ≤ 1 / 1000) : surgeShape s ≤ 1 / 50000 := by
  have hb : hump s ≤ 4 / 1000 := by
    unfold hump
    nlinarith
  have ha : 0 ≤ hump s := (hump_bounds h0 (by linarith)).1
  unfold surgeShape
  nlinarith [mul_le_mul hb hb ha (by norm_num)]

/-- A moment's flare of the bloom, `1 + (peak − 1) k` (`flareOf`): between the bloom's own and
its `peak`, on a curve `k` in [0, 1]. -/
theorem flare_bounds {peak k : ℝ} (hp : 1 ≤ peak) (h0 : 0 ≤ k) (h1 : k ≤ 1) :
    1 ≤ 1 + (peak - 1) * k ∧ 1 + (peak - 1) * k ≤ peak := by
  constructor <;> nlinarith [mul_nonneg (sub_nonneg.mpr hp) h0,
    mul_nonneg (sub_nonneg.mpr hp) (sub_nonneg.mpr h1)]

/-- The drop-out's lurch, `sin² (π (1 − b))`, `b` the brake run down from 1 to 0 over its time:
the lens pulled in by its `dip` times this, and the moment's flash and jolt on it too. -/
noncomputable def lurch (b : ℝ) : ℝ := sin (π * (1 - b)) ^ 2

theorem lurch_bounds (b : ℝ) : 0 ≤ lurch b ∧ lurch b ≤ 1 :=
  ⟨sq_nonneg _, sin_sq_le_one _⟩

/-- Nothing as it drops out and nothing once its time is up: the lens leaves where it was and
comes back to it. -/
theorem lurch_ends : lurch 1 = 0 ∧ lurch 0 = 0 := by
  unfold lurch
  constructor
  · simp
  · simp [sin_pi]

/-- And it sets off from still: under `(π (1 − b))²`, the square of how far the brake has run
(`sin`, the lurch's till 2026-12-09, set off at its fastest). -/
theorem lurch_sets_off_still {b : ℝ} (h0 : 0 ≤ b) (h1 : b ≤ 1) :
    lurch b ≤ (π * (1 - b)) ^ 2 := by
  have hx0 : 0 ≤ π * (1 - b) := mul_nonneg pi_pos.le (by linarith)
  have hxpi : π * (1 - b) ≤ π := by nlinarith [pi_pos]
  have hs0 := sin_nonneg_of_nonneg_of_le_pi hx0 hxpi
  have hs := sin_le hx0
  unfold lurch
  nlinarith [mul_le_mul hs hs hs0 hx0]

/-! ## The levels and the pace: two eases one after the other (`speedFeel.js`'s `follow`) -/

/-- One exponential ease, a frame of `dt` at `k` a second, from `a` toward `b`. -/
noncomputable def ease1 (k dt a b : ℝ) : ℝ := a + (b - a) * (1 - exp (-(k * dt)))

/-- Its share of the way a frame: none to all of it, and no more than `k dt`. -/
theorem share_bounds {k dt : ℝ} (hk : 0 ≤ k) (hdt : 0 ≤ dt) :
    0 ≤ 1 - exp (-(k * dt)) ∧ 1 - exp (-(k * dt)) ≤ 1 ∧ 1 - exp (-(k * dt)) ≤ k * dt := by
  have hkd : 0 ≤ k * dt := mul_nonneg hk hdt
  have h1 : exp (-(k * dt)) ≤ 1 := by
    rw [← Real.exp_zero]
    exact Real.exp_le_exp.mpr (by linarith)
  refine ⟨by linarith, by linarith [exp_pos (-(k * dt))], ?_⟩
  linarith [Real.add_one_le_exp (-(k * dt))]

/-- An ease never passes where it's going: it lies between where it was and that. -/
theorem ease1_between {k dt a b : ℝ} (hk : 0 ≤ k) (hdt : 0 ≤ dt) :
    min a b ≤ ease1 k dt a b ∧ ease1 k dt a b ≤ max a b := by
  obtain ⟨w0, w1, -⟩ := share_bounds hk hdt
  unfold ease1
  rcases le_total a b with h | h
  · rw [min_eq_left h, max_eq_right h]
    constructor <;> nlinarith [mul_nonneg (sub_nonneg.mpr h) w0,
      mul_nonneg (sub_nonneg.mpr h) (sub_nonneg.mpr w1)]
  · rw [min_eq_right h, max_eq_left h]
    constructor <;> nlinarith [mul_nonneg (sub_nonneg.mpr h) w0,
      mul_nonneg (sub_nonneg.mpr h) (sub_nonneg.mpr w1)]

/-- `follow`: the middle `m` eases toward `b`, then the level `v` toward the middle as it now is.
(`speedFeel.js` takes `k` by the way each goes, quicker up than down: these hold for any.) -/
noncomputable def follow (k dt m v b : ℝ) : ℝ × ℝ :=
  (ease1 k dt m b, ease1 k dt v (ease1 k dt m b))

/-- Where both halves and the speed's level lie in `[lo, hi]`, both halves stay there: a level
never passes where it's going (the blur never past 1, the lens never past its widest). -/
theorem follow_within {k dt m v b lo hi : ℝ} (hk : 0 ≤ k) (hdt : 0 ≤ dt)
    (hm : lo ≤ m ∧ m ≤ hi) (hv : lo ≤ v ∧ v ≤ hi) (hb : lo ≤ b ∧ b ≤ hi) :
    (lo ≤ (follow k dt m v b).1 ∧ (follow k dt m v b).1 ≤ hi) ∧
      (lo ≤ (follow k dt m v b).2 ∧ (follow k dt m v b).2 ≤ hi) := by
  have h1 := ease1_between (a := m) (b := b) hk hdt
  have hm' : lo ≤ ease1 k dt m b ∧ ease1 k dt m b ≤ hi :=
    ⟨(le_min hm.1 hb.1).trans h1.1, h1.2.trans (max_le hm.2 hb.2)⟩
  have h2 := ease1_between (a := v) (b := ease1 k dt m b) hk hdt
  exact ⟨hm', (le_min hv.1 hm'.1).trans h2.1, h2.2.trans (max_le hv.2 hm'.2)⟩

/-- From still it sets off with no speed: held at `a` and the speed's level leaping to `b`, the
level moves a frame by no more than `(k dt)²` of the leap, where one ease alone moved all but
`k dt` of it. -/
theorem follow_sets_off_still {k dt a b : ℝ} (hk : 0 ≤ k) (hdt : 0 ≤ dt) :
    |(follow k dt a a b).2 - a| ≤ (k * dt) ^ 2 * |b - a| := by
  obtain ⟨w0, -, wk⟩ := share_bounds hk hdt
  have h : (follow k dt a a b).2 - a = (b - a) * (1 - exp (-(k * dt))) ^ 2 := by
    simp only [follow, ease1]
    ring
  have hw : (1 - exp (-(k * dt))) ^ 2 ≤ (k * dt) ^ 2 := by
    nlinarith [mul_le_mul wk wk w0 (mul_nonneg hk hdt)]
  rw [h, abs_mul, abs_of_nonneg (sq_nonneg (1 - exp (-(k * dt))))]
  nlinarith [mul_le_mul_of_nonneg_right hw (abs_nonneg (b - a))]

/-! ## The rumble (`speedFeel.js`) -/

/-- `speedFeel.js`'s rumble: `still · rush · (steady + lit · s)` (0.25 and 0.3), `s` the surge's
curve (`surgeShape_bounds`: in [0, 1]). -/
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

end

end Boost
