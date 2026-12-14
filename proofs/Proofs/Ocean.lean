module

public import Mathlib

/-!
# A generated planet's sea, proved

`src/components/expanse/flight/ocean/`'s rules, stated over the reals.

* `tides.js`'s `tideOf`: a body's tide is its scale times `lobe c = (3 c² − 1) / 2` of the cosine of
  its angle from overhead, and the sum is held to `TIDE_LIMIT`. `lobe_bounds`, `lobe_far`,
  `tide_bounds`, `held_bounds`.
* `seaState.js`'s `windWaveHeight` and the depth's limit: `windWave_le`, `stands_le`.
* the wave tiles' foam, `max (old · persistence) fresh`: `foam_bounds`, `foam_keeps`, `foam_fades`.
* `spectrum.js`'s crest, `h + skew · h²`: `crest_ge`; and `shapeModes`' normalisation, each weight
  times `c √(2 / E)` of the weights' energy `E`: `energy_held`.
-/

namespace Ocean

public section

/-- `tideOf`'s `0.5 * (3 * cos * cos - 1)`. -/
noncomputable def lobe (c : ℝ) : ℝ := (3 * c ^ 2 - 1) / 2

theorem lobe_bounds {c : ℝ} (h0 : -1 ≤ c) (h1 : c ≤ 1) : -1 / 2 ≤ lobe c ∧ lobe c ≤ 1 := by
  unfold lobe
  have h : 0 ≤ (1 - c) * (c + 1) := mul_nonneg (by linarith) (by linarith)
  constructor
  · nlinarith [sq_nonneg c]
  · nlinarith

theorem lobe_far (c : ℝ) : lobe (-c) = lobe c := by
  unfold lobe
  ring

theorem tide_bounds {s c : ℝ} (hs : 0 ≤ s) (h0 : -1 ≤ c) (h1 : c ≤ 1) :
    -(s / 2) ≤ s * lobe c ∧ s * lobe c ≤ s := by
  obtain ⟨a, b⟩ := lobe_bounds h0 h1
  have ha : 0 ≤ s * (lobe c + 1 / 2) := mul_nonneg hs (by linarith)
  have hb : 0 ≤ s * (1 - lobe c) := mul_nonneg hs (by linarith)
  constructor
  · linarith
  · linarith

/-- `tideOf`'s `clamp(level, -TIDE_LIMIT, TIDE_LIMIT)`. -/
noncomputable def held (L x : ℝ) : ℝ := max (-L) (min L x)

theorem held_bounds {L : ℝ} (hL : 0 ≤ L) (x : ℝ) : -L ≤ held L x ∧ held L x ≤ L := by
  unfold held
  exact ⟨le_max_left _ _, max_le (by linarith) (min_le_left _ _)⟩

/-- `windWaveHeight`: `len = U² / g`, `a` the fetch's term and `b` the duration's. -/
noncomputable def windWave (len a b : ℝ) : ℝ := len * min 0.2433 (min a b)

theorem windWave_le {len : ℝ} (hl : 0 ≤ len) (a b : ℝ) : windWave len a b ≤ 0.2433 * len := by
  unfold windWave
  have h := mul_le_mul_of_nonneg_left (min_le_left (0.2433 : ℝ) (min a b)) hl
  linarith

theorem stands_le (d off : ℝ) : min (0.78 * d) off ≤ 0.78 * d := min_le_left _ _

/-- A wave tile's foam: what was there, faded, or what has just broken. -/
noncomputable def foam (old p fresh : ℝ) : ℝ := max (old * p) fresh

theorem foam_bounds {old p fresh : ℝ} (ho1 : old ≤ 1) (hp0 : 0 ≤ p) (hp1 : p ≤ 1)
    (hf0 : 0 ≤ fresh) (hf1 : fresh ≤ 1) : 0 ≤ foam old p fresh ∧ foam old p fresh ≤ 1 := by
  unfold foam
  refine ⟨le_trans hf0 (le_max_right _ _), max_le ?_ hf1⟩
  have h := mul_le_mul ho1 hp1 hp0 (by norm_num : (0 : ℝ) ≤ 1)
  linarith

theorem foam_keeps (old p fresh : ℝ) : fresh ≤ foam old p fresh := le_max_right _ _

theorem foam_fades {old p fresh : ℝ} (ho0 : 0 ≤ old) (hp1 : p ≤ 1) :
    foam old p fresh ≤ max old fresh := by
  unfold foam
  exact max_le_max (mul_le_of_le_one_right ho0 hp1) le_rfl

theorem crest_ge {s : ℝ} (hs : 0 ≤ s) (h : ℝ) : h ≤ h + s * h ^ 2 := by
  have := mul_nonneg hs (sq_nonneg h)
  linarith

theorem energy_held {n : ℕ} (a : Fin n → ℝ) (c : ℝ) (hE : 0 < ∑ i, a i ^ 2) :
    ∑ i, (a i * (c * Real.sqrt (2 / ∑ j, a j ^ 2))) ^ 2 = 2 * c ^ 2 := by
  have h2 : (0 : ℝ) ≤ 2 / ∑ j, a j ^ 2 := div_nonneg (by norm_num) hE.le
  have hne : (∑ j, a j ^ 2) ≠ 0 := hE.ne'
  have step : ∀ i, (a i * (c * Real.sqrt (2 / ∑ j, a j ^ 2))) ^ 2
      = a i ^ 2 * (c ^ 2 * (2 / ∑ j, a j ^ 2)) := by
    intro i
    rw [mul_pow, mul_pow, Real.sq_sqrt h2]
  rw [Finset.sum_congr rfl (fun i _ => step i), ← Finset.sum_mul]
  field_simp

end

end Ocean
