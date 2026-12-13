module

public import Mathlib

/-!
# The draw into a great portal's pull, proved

The owner's ask (2026-12-09): "Fix the jump spawn for the portals to Rick and Morty and Star
Wars … make it seamless with the jump and when we go forward and the portal is pulling you in".
A jump parks the ship `GATE_OUT` of the pull's reach (`src/components/universe/nav.js`), and
going forward the portal draws it in to its pull (`src/components/universe/pull.js`'s `DRAW`,
`drawTarget` and its step). Stated over the reals with their constants as variables, and proved:

* `into_bounds`, `into_edge`, `into_reach`, `into_mono`: how far across the draw the ship is lies
  in `[0, 1]`, none at its edge (`out` reaches) and all of it at the pull's reach, and only grows
  the nearer it is;
* `target_bounds`, `target_edge`, `target_reach`, `target_mono`: the speed the draw wants lies
  between `least` and `most`, is `least` at its edge and out past it, `most` (the pull's own
  speed there) at the reach and in, and only rises the nearer;
* `drawn_bounds`, `drawn_start`, `drawn_held`, `drawn_handover`: wound up over `wind` seconds,
  its speed is never below none nor above `most`, none as it starts (the push's own speed is the
  ship's), the speed wanted once wound up, and the pull's own at the reach: where the pull takes
  over, its way in goes on at the speed it had, with no lurch;
* `beam_reach`: the gate's own haul (`hauledAt`) is its `least` at its reach, the speed the draw
  comes to there.

`pull.js`'s `ease` is GLSL's `smoothstep`'s cubic and its clamp is `Math.min(1, Math.max(0, x))`:
this file's own copies, as a `module`'s bodies are its own file's.
-/

namespace Draw

public section

/-! ## The clamp and the ease (`clamp01`, `ease`) -/

/-- `Math.min(1, Math.max(0, x))`. -/
def clamp01 (x : ℝ) : ℝ := max 0 (min 1 x)

theorem clamp01_nonneg (x : ℝ) : 0 ≤ clamp01 x := le_max_left _ _

theorem clamp01_le_one (x : ℝ) : clamp01 x ≤ 1 := max_le zero_le_one (min_le_left _ _)

theorem clamp01_mono {x y : ℝ} (h : x ≤ y) : clamp01 x ≤ clamp01 y :=
  max_le_max (le_refl 0) (min_le_min (le_refl 1) h)

theorem clamp01_of_nonpos {x : ℝ} (h : x ≤ 0) : clamp01 x = 0 := by
  unfold clamp01
  rw [min_eq_right (by linarith), max_eq_left h]

theorem clamp01_of_one_le {x : ℝ} (h : 1 ≤ x) : clamp01 x = 1 := by
  unfold clamp01
  rw [min_eq_left h, max_eq_right zero_le_one]

/-- `smoothstep`'s cubic. -/
def ease (t : ℝ) : ℝ := t * t * (3 - 2 * t)

theorem ease_bounds {t : ℝ} (h0 : 0 ≤ t) (h1 : t ≤ 1) : 0 ≤ ease t ∧ ease t ≤ 1 := by
  unfold ease
  constructor
  · exact mul_nonneg (mul_nonneg h0 h0) (by linarith)
  · -- 1 − t²(3 − 2t) = (1 − t)²(1 + 2t)
    have h2 : (0 : ℝ) ≤ 1 + 2 * t := by linarith
    nlinarith [mul_nonneg (mul_nonneg (sub_nonneg.mpr h1) (sub_nonneg.mpr h1)) h2]

theorem ease_mono {t u : ℝ} (h0 : 0 ≤ t) (htu : t ≤ u) (h1 : u ≤ 1) : ease t ≤ ease u := by
  unfold ease
  -- u²(3 − 2u) − t²(3 − 2t) = (u − t)(3(u + t) − 2(u² + ut + t²)), the second ≥ 0 on [0, 1]
  have hd : 0 ≤ u - t := sub_nonneg.mpr htu
  have hu0 : 0 ≤ u := le_trans h0 htu
  have hf : 0 ≤ 3 * (u + t) - 2 * (u * u + u * t + t * t) := by nlinarith
  nlinarith [mul_nonneg hd hf]

theorem ease_zero : ease 0 = 0 := by norm_num [ease]

theorem ease_one : ease 1 = 1 := by norm_num [ease]

/-! ## How far across the draw -/

/-- `d` from the portal, how far across the draw: `(out · reach − d) / ((out − 1) · reach)`,
clamped, from its edge `out` reaches out to the pull's reach. -/
noncomputable def into (out reach d : ℝ) : ℝ := clamp01 ((out * reach - d) / ((out - 1) * reach))

theorem into_bounds (out reach d : ℝ) : 0 ≤ into out reach d ∧ into out reach d ≤ 1 :=
  ⟨clamp01_nonneg _, clamp01_le_one _⟩

/-- None at its edge and out past it… -/
theorem into_edge {out reach d : ℝ} (hr : 0 < reach) (ho : 1 < out) (hd : out * reach ≤ d) :
    into out reach d = 0 := by
  have hk : 0 < (out - 1) * reach := mul_pos (by linarith) hr
  exact clamp01_of_nonpos (div_nonpos_of_nonpos_of_nonneg (by linarith) hk.le)

/-- …all of it at the pull's reach and in… -/
theorem into_reach {out reach d : ℝ} (hr : 0 < reach) (ho : 1 < out) (hd : d ≤ reach) :
    into out reach d = 1 := by
  have hk : 0 < (out - 1) * reach := mul_pos (by linarith) hr
  apply clamp01_of_one_le
  rw [le_div_iff₀ hk]
  nlinarith

/-- …and only ever more the nearer. -/
theorem into_mono {out reach d e : ℝ} (hr : 0 < reach) (ho : 1 < out) (hde : d ≤ e) :
    into out reach e ≤ into out reach d := by
  have hk : 0 < (out - 1) * reach := mul_pos (by linarith) hr
  exact clamp01_mono (div_le_div_of_nonneg_right (by linarith) hk.le)

/-! ## The speed it wants (`drawTarget`) -/

/-- From `least` at its edge up to `most`, the pull's own speed, at its reach, eased. -/
noncomputable def target (least most out reach d : ℝ) : ℝ :=
  least + (most - least) * ease (into out reach d)

theorem target_bounds {least most : ℝ} (h : least ≤ most) (out reach d : ℝ) :
    least ≤ target least most out reach d ∧ target least most out reach d ≤ most := by
  obtain ⟨i0, i1⟩ := into_bounds out reach d
  obtain ⟨e0, e1⟩ := ease_bounds i0 i1
  unfold target
  constructor <;> nlinarith

theorem target_edge {least most out reach d : ℝ} (hr : 0 < reach) (ho : 1 < out)
    (hd : out * reach ≤ d) : target least most out reach d = least := by
  rw [target, into_edge hr ho hd, ease_zero, mul_zero, add_zero]

theorem target_reach {least most out reach d : ℝ} (hr : 0 < reach) (ho : 1 < out)
    (hd : d ≤ reach) : target least most out reach d = most := by
  rw [target, into_reach hr ho hd, ease_one]
  ring

/-- The nearer the portal, the quicker it wants to draw the ship in. -/
theorem target_mono {least most out reach d e : ℝ} (h : least ≤ most) (hr : 0 < reach)
    (ho : 1 < out) (hde : d ≤ e) :
    target least most out reach e ≤ target least most out reach d := by
  obtain ⟨i0, _⟩ := into_bounds out reach e
  obtain ⟨_, i1⟩ := into_bounds out reach d
  have := ease_mono i0 (into_mono hr ho hde) i1
  unfold target
  nlinarith

/-! ## Wound up (the draw's step) -/

/-- The speed it wants, wound up over `wind` seconds: `target · ease (clamp01 (t / wind))`. -/
noncomputable def drawn (least most out reach wind d t : ℝ) : ℝ :=
  target least most out reach d * ease (clamp01 (t / wind))

theorem drawn_bounds {least most : ℝ} (h0 : 0 ≤ least) (h : least ≤ most)
    (out reach wind d t : ℝ) :
    0 ≤ drawn least most out reach wind d t ∧ drawn least most out reach wind d t ≤ most := by
  obtain ⟨g0, g1⟩ := target_bounds h out reach d
  obtain ⟨w0, w1⟩ := ease_bounds (clamp01_nonneg (t / wind)) (clamp01_le_one (t / wind))
  unfold drawn
  constructor <;> nlinarith

/-- As it starts, none of its own: the ship goes at the push's speed. -/
theorem drawn_start (least most out reach wind d : ℝ) :
    drawn least most out reach wind d 0 = 0 := by
  rw [drawn, zero_div, clamp01_of_nonpos le_rfl, ease_zero, mul_zero]

/-- Wound up, the speed it wants. -/
theorem drawn_held {least most out reach wind d t : ℝ} (hw : 0 < wind) (ht : wind ≤ t) :
    drawn least most out reach wind d t = target least most out reach d := by
  rw [drawn, clamp01_of_one_le ((one_le_div hw).mpr ht), ease_one, mul_one]

/-- Wound up and at the pull's reach, the pull's own speed: the pull goes on from it. -/
theorem drawn_handover {least most out reach wind d t : ℝ} (hr : 0 < reach) (ho : 1 < out)
    (hw : 0 < wind) (ht : wind ≤ t) (hd : d ≤ reach) :
    drawn least most out reach wind d t = most := by
  rw [drawn_held hw ht, target_reach hr ho hd]

/-! ## The gate's own haul at its reach (`hauledAt`) -/

/-- `least + (most − least) · ease (clamp01 ((reach − d) / (reach − lock)))`. -/
noncomputable def hauled (least most reach lock d : ℝ) : ℝ :=
  least + (most - least) * ease (clamp01 ((reach - d) / (reach - lock)))

theorem beam_reach (least most reach lock : ℝ) : hauled least most reach lock reach = least := by
  rw [hauled, sub_self, zero_div, clamp01_of_nonpos le_rfl, ease_zero, mul_zero, add_zero]

end

end Draw
