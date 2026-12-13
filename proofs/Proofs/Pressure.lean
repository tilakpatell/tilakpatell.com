module

public import Proofs.Sky

/-!
# The hit budget, proved

When a shot at you may land (`src/lib/npc/pressure.js`, the living cast's lane B; the design's
“How hard”, `docs/superpowers/specs/2026-12-13-the-living-cast-design.md`): a shot lands only once
the target's wait has run out, and each one that lands sets the next wait, `base` times what the
target is doing (`straight` flying straight, `weave` jinking or boosting, `close` close in, each
1 when it doesn't hold) and times the shooter's own `k`, held to `[min, max]`. Stated over the
reals with the constants as variables, and proved:

* `clamp_bounds`, `clamp_mono`: the hold to `[min, max]` keeps a wait inside it and keeps order;
* `wait_bounds`: whatever the base, the factors and `k`, the wait lies in `[min, max]`;
* `straight_le`: flying straight (a factor in `[0, 1]`) never lengthens the wait;
* `weave_ge`: jinking or boosting (a factor of 1 or more) never shortens it;
* `close_le`: close in (a factor in `[0, 1]`) never lengthens it;
* `base_mono`: a smaller base (a harder level) never lengthens it;
* `spaced`, `landed_le`: hits that land are at least `min` apart, so in any stretch of `T`
  seconds no more than `T / min + 1` land, however many shooters fire.
-/

namespace Pressure

public section

/-- `pressure.js`'s `clamp(v, min, max)`. -/
def clamp (lo hi x : ℝ) : ℝ := max lo (min hi x)

theorem clamp_bounds {lo hi : ℝ} (h : lo ≤ hi) (x : ℝ) : lo ≤ clamp lo hi x ∧ clamp lo hi x ≤ hi :=
  ⟨le_max_left _ _, max_le h (min_le_left _ _)⟩

theorem clamp_mono {lo hi x y : ℝ} (hxy : x ≤ y) : clamp lo hi x ≤ clamp lo hi y :=
  max_le_max (le_refl _) (min_le_min (le_refl _) hxy)

/-- The wait before the next hit may land: `waitOf`'s product, times the shooter's `k`, held to
`[lo, hi]` (`may`'s `clamp(waitOf(…) * k, min, max)`; `waitOf`'s own hold sits inside it). -/
def wait (lo hi base straight weave close k : ℝ) : ℝ :=
  clamp lo hi (clamp lo hi (base * straight * weave * close) * k)

theorem wait_bounds {lo hi : ℝ} (h : lo ≤ hi) (base straight weave close k : ℝ) :
    lo ≤ wait lo hi base straight weave close k ∧ wait lo hi base straight weave close k ≤ hi :=
  clamp_bounds h _

/-- The inner product, grown in one factor, when the others are not negative. -/
theorem inner_mono {lo hi a b k : ℝ} (hk : 0 ≤ k) (hab : a ≤ b) :
    clamp lo hi (clamp lo hi a * k) ≤ clamp lo hi (clamp lo hi b * k) :=
  clamp_mono (mul_le_mul_of_nonneg_right (clamp_mono hab) hk)

theorem straight_le {lo hi base s weave close k : ℝ} (hb : 0 ≤ base) (hs1 : s ≤ 1) (hw : 0 ≤ weave)
    (hc : 0 ≤ close) (hk : 0 ≤ k) :
    wait lo hi base s weave close k ≤ wait lo hi base 1 weave close k := by
  unfold wait
  apply inner_mono hk
  have : base * s ≤ base * 1 := mul_le_mul_of_nonneg_left hs1 hb
  have h2 : base * s * weave ≤ base * 1 * weave := mul_le_mul_of_nonneg_right this hw
  exact mul_le_mul_of_nonneg_right h2 hc

theorem weave_ge {lo hi base s w close k : ℝ} (hb : 0 ≤ base) (hs : 0 ≤ s) (hw : 1 ≤ w)
    (hc : 0 ≤ close) (hk : 0 ≤ k) :
    wait lo hi base s 1 close k ≤ wait lo hi base s w close k := by
  unfold wait
  apply inner_mono hk
  have h0 : 0 ≤ base * s := mul_nonneg hb hs
  have : base * s * 1 ≤ base * s * w := mul_le_mul_of_nonneg_left hw h0
  exact mul_le_mul_of_nonneg_right this hc

theorem close_le {lo hi base s w c k : ℝ} (hb : 0 ≤ base) (hs : 0 ≤ s) (hw : 0 ≤ w) (hc1 : c ≤ 1)
    (hk : 0 ≤ k) :
    wait lo hi base s w c k ≤ wait lo hi base s w 1 k := by
  unfold wait
  apply inner_mono hk
  exact mul_le_mul_of_nonneg_left hc1 (mul_nonneg (mul_nonneg hb hs) hw)

theorem base_mono {lo hi a b s w c k : ℝ} (hab : a ≤ b) (hs : 0 ≤ s) (hw : 0 ≤ w) (hc : 0 ≤ c)
    (hk : 0 ≤ k) :
    wait lo hi a s w c k ≤ wait lo hi b s w c k := by
  unfold wait
  apply inner_mono hk
  exact mul_le_mul_of_nonneg_right (mul_le_mul_of_nonneg_right
    (mul_le_mul_of_nonneg_right hab hs) hw) hc

/-- Hits that land, at times `t 0, t 1, …`, each at least `lo` after the one before (a hit
lands only once the wait it set, never under `lo`, has run): the `n`th is `n · lo` after the
first, or later. -/
theorem spaced (t : ℕ → ℝ) (lo : ℝ) (h : ∀ i, t i + lo ≤ t (i + 1)) (n : ℕ) :
    t 0 + n * lo ≤ t n := by
  induction n with
  | zero => simp
  | succ n ih =>
    have := h n
    push_cast
    linarith

/-- So if the first and the `n`th lie within `T` of each other, `n ≤ T / lo`: no more than
`T / lo + 1` hits land in any stretch of `T`, however many shooters fire. -/
theorem landed_le (t : ℕ → ℝ) {lo T : ℝ} (hlo : 0 < lo) (h : ∀ i, t i + lo ≤ t (i + 1)) (n : ℕ)
    (hT : t n - t 0 ≤ T) : (n : ℝ) ≤ T / lo := by
  have := spaced t lo h n
  rw [le_div_iff₀ hlo]
  linarith

end

end Pressure
