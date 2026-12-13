module

public import Proofs.Arrive

/-!
# The crowd's changes of dance and its strides, proved

`src/lib/three/crowd.js`: the instanced crowd has no skeleton a copy, so a copy given a new clip
used to cut to it. Now both poses are skinned and mixed, `new · w + old · (1 − w)`, by `fadeAt`'s
weight `w`, the smoothstep of the share of the fade `d` gone since the switch at `t0`
(`Arrive.fadeIn d (t − t0)`; 1 with no fade or with the clock gone back past it). A copy whose
clip plays at a new rate has its phase moved by `t (r₀ − r)` so its place in the clip stays; and a
walk plays at `strideRate`, its pace over its clip's own, held to `[lo, hi]`. Proved, for `d > 0`:

* `fade_bounds`, `fade_start`, `fade_done`, `fade_mono`, `fade_continuous`: the weight is in
  `[0, 1]`, nothing at the switch, all once the fade is done, only ever growing, and never jumps;
* `mix_start`, `mix_done`, `mix_between`: a bone's mixed entry is the old pose's at the switch
  (no pop), the new one's at the end, and always between the two;
* `shift_keeps`: the phase moved keeps the frame where it was at the change of rate;
* `stride_bounds`, `stride_plants`: the rate is in `[lo, hi]`, and inside it the stride carries
  the copy at its own pace, `rate · clip = pace`: the feet keep to the ground.
-/

namespace CrowdFade

public section

open Arrive

/-- `fadeAt` once the switch is past and a fade asked for. -/
noncomputable def fade (d t t0 : ℝ) : ℝ := fadeIn d (t - t0)

theorem fade_bounds (d t t0 : ℝ) : 0 ≤ fade d t t0 ∧ fade d t t0 ≤ 1 := fadeIn_bounds d _

theorem fade_start (d t0 : ℝ) : fade d t0 t0 = 0 := by
  simp [fade, fadeIn_start]

theorem fade_done {d t t0 : ℝ} (hd : 0 < d) (h : t0 + d ≤ t) : fade d t t0 = 1 :=
  fadeIn_done hd (by linarith)

theorem fade_mono {d t t' t0 : ℝ} (hd : 0 < d) (h : t ≤ t') : fade d t t0 ≤ fade d t' t0 :=
  fadeIn_mono hd (by linarith)

theorem fade_continuous (d t0 : ℝ) : Continuous fun t => fade d t t0 :=
  (fadeIn_continuous d).comp (continuous_id.sub continuous_const)

/-- One entry of a bone's matrix mixed: the new pose's `a` by `w`, the old one's `b` by the rest. -/
def mix (w a b : ℝ) : ℝ := a * w + b * (1 - w)

theorem mix_start (a b : ℝ) : mix 0 a b = b := by simp [mix]

theorem mix_done (a b : ℝ) : mix 1 a b = a := by simp [mix]

theorem mix_between {w a b : ℝ} (h0 : 0 ≤ w) (h1 : w ≤ 1) :
    min a b ≤ mix w a b ∧ mix w a b ≤ max a b := by
  have ha := min_le_left a b
  have hb := min_le_right a b
  have ha' := le_max_left a b
  have hb' := le_max_right a b
  have h1' : 0 ≤ 1 - w := by linarith
  unfold mix
  constructor <;> nlinarith [mul_le_mul_of_nonneg_left ha h0, mul_le_mul_of_nonneg_left hb h1',
    mul_le_mul_of_nonneg_left ha' h0, mul_le_mul_of_nonneg_left hb' h1']

/-- Through a change of rate `r₀ → r` at `t`, the phase `φ` moved by `t (r₀ − r)` keeps the
clip's clock `t r + φ` where it was. -/
theorem shift_keeps (t r₀ r φ : ℝ) : t * r + (φ + t * (r₀ - r)) = t * r₀ + φ := by ring

/-- `strideRate`: the pace over the clip's own, held to `[lo, hi]`. -/
noncomputable def stride (lo hi pace clip : ℝ) : ℝ := min hi (max lo (pace / clip))

theorem stride_bounds {lo hi : ℝ} (h : lo ≤ hi) (pace clip : ℝ) :
    lo ≤ stride lo hi pace clip ∧ stride lo hi pace clip ≤ hi :=
  ⟨le_min h (le_max_left _ _), min_le_left _ _⟩

theorem stride_plants {lo hi pace clip : ℝ} (hc : 0 < clip) (hlo : lo ≤ pace / clip)
    (hhi : pace / clip ≤ hi) : stride lo hi pace clip * clip = pace := by
  unfold stride
  rw [max_eq_right hlo, min_eq_right hhi]
  field_simp

end

end CrowdFade
