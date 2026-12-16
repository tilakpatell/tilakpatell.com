module

public import Mathlib
public import Proofs.Sky

/-!
# What lies on Astra's ground follows from its shape, proved

`src/astra/groundfields.js` reads two numbers of the ground's shape, how steep it is and its crest
(the height's Laplacian times the reach it was measured over, clamped to [−1, 1]: +1 a sharp crest,
−1 a sharp hollow), and says what lies there: the share of bare rock is
`smoothstep(lo, hi, steep + shed · crest)`, and the snow lying is what fell, times what a steep face
keeps (`1 − smoothstep(a, b, steep)`), times its drift (`1 − k · crest`), clamped to [0, 1]. Over
the reals, with the constants as variables:

* `crest_mem`: the crest lies in [−1, 1] whatever the curvature;
* `rock_mem`, `rock_mono_steep`, `rock_mono_crest`: the share of bare rock lies in [0, 1], never
  falls as the ground steepens, and never falls from a hollow to a crest;
* `drift_mem`: the drift factor lies between `1 − k` and `1 + k` for a crest in [−1, 1], so a crest
  is never stripped past its share and a hollow never fills past its;
* `snow_mem`, `snow_le_fall`: the snow lying is in [0, 1], and never more than `1 + k` times
  what fell.
-/

namespace GroundFields

public section

/-- `crestOf(laplacian, reach)`. -/
noncomputable def crest (lap reach : ℝ) : ℝ := max (-1) (min 1 (-lap * reach))

theorem crest_mem (lap reach : ℝ) : -1 ≤ crest lap reach ∧ crest lap reach ≤ 1 := by
  unfold crest
  exact ⟨le_max_left _ _, max_le (by norm_num) (min_le_left _ _)⟩

/-- `rockShare(steep, crest)`, its slopes `lo < hi` and its shed as variables. -/
noncomputable def rock (lo hi shed steep c : ℝ) : ℝ := Sky.smooth lo hi (steep + shed * c)

theorem rock_mem (lo hi shed steep c : ℝ) :
    0 ≤ rock lo hi shed steep c ∧ rock lo hi shed steep c ≤ 1 := Sky.smooth_bounds _ _ _

theorem rock_mono_steep {lo hi shed c s t : ℝ} (h : lo < hi) (hst : s ≤ t) :
    rock lo hi shed s c ≤ rock lo hi shed t c :=
  Sky.smooth_mono h (by linarith)

theorem rock_mono_crest {lo hi shed s c d : ℝ} (h : lo < hi) (hs : 0 ≤ shed) (hcd : c ≤ d) :
    rock lo hi shed s c ≤ rock lo hi shed s d :=
  Sky.smooth_mono h (by nlinarith)

theorem drift_mem {k c : ℝ} (hk : 0 ≤ k) (hc0 : -1 ≤ c) (hc1 : c ≤ 1) :
    1 - k ≤ 1 - k * c ∧ 1 - k * c ≤ 1 + k := by
  constructor <;> nlinarith

/-- `snowDepth(snow, steep, crest)`. -/
noncomputable def snow (a b k s steep c : ℝ) : ℝ :=
  max 0 (min 1 (s * (1 - Sky.smooth a b steep) * (1 - k * c)))

theorem snow_mem (a b k s steep c : ℝ) : 0 ≤ snow a b k s steep c ∧ snow a b k s steep c ≤ 1 := by
  unfold snow
  exact ⟨le_max_left _ _, max_le (by norm_num) (min_le_left _ _)⟩

theorem snow_le_fall {a b k s steep c : ℝ} (hk0 : 0 ≤ k) (hk1 : k ≤ 1) (hs : 0 ≤ s)
    (hc0 : -1 ≤ c) (hc1 : c ≤ 1) : snow a b k s steep c ≤ (1 + k) * s := by
  unfold snow
  have hb := Sky.smooth_bounds a b steep
  have hd := drift_mem hk0 hc0 hc1
  have hkeep0 : 0 ≤ 1 - Sky.smooth a b steep := by linarith [hb.2]
  have hkeep1 : 1 - Sky.smooth a b steep ≤ 1 := by linarith [hb.1]
  have hd0 : 0 ≤ 1 - k * c := by linarith [hd.1]
  have h1 : s * (1 - Sky.smooth a b steep) ≤ s := by nlinarith
  have h2 : s * (1 - Sky.smooth a b steep) * (1 - k * c) ≤ s * (1 + k) := by
    have hsk : 0 ≤ s * (1 - Sky.smooth a b steep) := mul_nonneg hs hkeep0
    have hk1' : (0 : ℝ) ≤ 1 + k := by linarith
    nlinarith [mul_le_mul_of_nonneg_left hd.2 hsk, mul_le_mul_of_nonneg_right h1 hk1']
  have hfall : 0 ≤ (1 + k) * s := by positivity
  refine max_le hfall ?_
  calc min 1 (s * (1 - Sky.smooth a b steep) * (1 - k * c))
      ≤ s * (1 - Sky.smooth a b steep) * (1 - k * c) := min_le_right _ _
    _ ≤ s * (1 + k) := h2
    _ = (1 + k) * s := by ring

end

end GroundFields
