module

public import Mathlib

/-!
# How much sky a city street sees, proved

`src/astra/city/lights.js`'s `skyShare` is the share of the sky seen from the middle of the floor
of a long canyon of height `H` between walls `W > 0` apart: `1` on open ground (`H ≤ 0`), else
`W / hypot(W, 2H)`. Over the reals:

* `skyShare_of_nonneg`: for `H ≥ 0` both branches agree with `W / √(W² + 4H²)`;
* `skyShare_open`: open ground sees the whole sky;
* `skyShare_eq_cos`: it is `cos (arctan (2H / W))`, the comment's own words;
* `skyShare_mem`: it lies in (0, 1];
* `skyShare_anti`: it falls strictly as the walls rise;
* `skyShare_five`, `skyShare_deep`: at five deep it is `1 / √101`, under `LAMP_LIT_SHARE`'s
  tenth, and so is every deeper street's: those are lamp-lit at noon.
-/

namespace CityCanyon

public section

/-- `lights.js`'s `skyShare`: `Math.hypot(W, 2H)` is `√(W² + 4H²)`. -/
noncomputable def skyShare (H W : ℝ) : ℝ :=
  if H ≤ 0 then 1 else W / Real.sqrt (W ^ 2 + 4 * H ^ 2)

theorem skyShare_of_nonneg {H W : ℝ} (hH : 0 ≤ H) (hW : 0 < W) :
    skyShare H W = W / Real.sqrt (W ^ 2 + 4 * H ^ 2) := by
  unfold skyShare
  split_ifs with h
  · have h0 : H = 0 := le_antisymm h hH
    subst h0
    have : W ^ 2 + 4 * (0 : ℝ) ^ 2 = W ^ 2 := by ring
    rw [this, Real.sqrt_sq hW.le, div_self hW.ne']
  · rfl

theorem skyShare_open {H : ℝ} (hH : H ≤ 0) (W : ℝ) : skyShare H W = 1 := by
  unfold skyShare; exact ite_eq_left_iff.2 fun h ↦ absurd hH h

theorem skyShare_eq_cos {H W : ℝ} (hH : 0 ≤ H) (hW : 0 < W) :
    skyShare H W = Real.cos (Real.arctan (2 * H / W)) := by
  rw [skyShare_of_nonneg hH hW, Real.cos_arctan]
  have hs : W ^ 2 + 4 * H ^ 2 = W ^ 2 * (1 + (2 * H / W) ^ 2) := by
    field_simp
    ring
  have hpos : 0 < Real.sqrt (1 + (2 * H / W) ^ 2) := Real.sqrt_pos.2 (by positivity)
  rw [hs, Real.sqrt_mul (sq_nonneg W), Real.sqrt_sq hW.le]
  field_simp

theorem skyShare_mem {H W : ℝ} (hH : 0 ≤ H) (hW : 0 < W) :
    0 < skyShare H W ∧ skyShare H W ≤ 1 := by
  rw [skyShare_of_nonneg hH hW]
  have hpos : 0 < Real.sqrt (W ^ 2 + 4 * H ^ 2) := Real.sqrt_pos.2 (by positivity)
  refine ⟨div_pos hW hpos, ?_⟩
  rw [div_le_one hpos]
  calc W = Real.sqrt (W ^ 2) := (Real.sqrt_sq hW.le).symm
    _ ≤ Real.sqrt (W ^ 2 + 4 * H ^ 2) := Real.sqrt_le_sqrt (by nlinarith)

theorem skyShare_anti {W : ℝ} (hW : 0 < W) :
    StrictAntiOn (fun H ↦ skyShare H W) (Set.Ici 0) := by
  intro a ha b hb hab
  simp only [Set.mem_Ici] at ha hb
  simp only [skyShare_of_nonneg ha hW, skyShare_of_nonneg hb hW]
  have hpa : 0 < Real.sqrt (W ^ 2 + 4 * a ^ 2) := Real.sqrt_pos.2 (by positivity)
  have hlt : Real.sqrt (W ^ 2 + 4 * a ^ 2) < Real.sqrt (W ^ 2 + 4 * b ^ 2) :=
    Real.sqrt_lt_sqrt (by positivity) (by nlinarith)
  exact div_lt_div_of_pos_left hW hpa hlt

theorem skyShare_five {W : ℝ} (hW : 0 < W) :
    skyShare (5 * W) W = 1 / Real.sqrt 101 ∧ skyShare (5 * W) W < 1 / 10 := by
  have hval : skyShare (5 * W) W = 1 / Real.sqrt 101 := by
    rw [skyShare_of_nonneg (by linarith) hW]
    have : W ^ 2 + 4 * (5 * W) ^ 2 = 101 * W ^ 2 := by ring
    rw [this, Real.sqrt_mul (by norm_num), Real.sqrt_sq hW.le]
    have : 0 < Real.sqrt 101 := Real.sqrt_pos.2 (by norm_num)
    field_simp
  refine ⟨hval, ?_⟩
  rw [hval]
  have h10 : (10 : ℝ) < Real.sqrt 101 := by
    calc (10 : ℝ) = Real.sqrt (10 ^ 2) := (Real.sqrt_sq (by norm_num)).symm
      _ < Real.sqrt 101 := Real.sqrt_lt_sqrt (by norm_num) (by norm_num)
  exact one_div_lt_one_div_of_lt (by norm_num) h10

theorem skyShare_deep {H W : ℝ} (hW : 0 < W) (hH : 5 * W ≤ H) : skyShare H W < 1 / 10 := by
  have h5 : (0 : ℝ) ≤ 5 * W := by linarith
  rcases hH.lt_or_eq with h | h
  · exact (skyShare_anti hW (Set.mem_Ici.2 h5) (Set.mem_Ici.2 (by linarith)) h).trans
      (skyShare_five hW).2
  · rw [← h]; exact (skyShare_five hW).2

end

end CityCanyon
