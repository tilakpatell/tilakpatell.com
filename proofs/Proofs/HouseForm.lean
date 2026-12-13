module

public import Mathlib

/-!
# The house look's shade, given its form, proved

`src/lib/three/house.js`'s `LOOK_GLSL` and its node twin, `src/lib/three/houseNodes.js`'s `onLight`
hook, a channel at a time. Three has lit a point (`l`, its light less what glows); `a` is its
albedo, `s` the look's shadow colour, `sh` how far into shade the point is (`1 − smoothstep` of
how lit it is, times the look's `mix`). The flat shade, as the house style first had it, puts the
albedo times the shadow colour in place of the light: `mix l (a · s) sh`.

The form keeps what light the point still takes in shade (the sky's, with its normal map and its
occlusion; a highlight) and tints it by the shadow colour against the sky's own light: `t` is the
uniform `uLookTint`, `s / k` with `k` the light the sky alone gives an open face (`light()`'s
`form.sky`), and the tinted light is held under `c` times the flat (`LOOK.formCap`). The form `f`
(`LOOK.form`) mixes the two: `mix l (mix (a · s) (min (l · t) (a · s · c)) f) sh`. The GLSL writes
it as the flat blend and the formed one, mixed by the form, so the flat's line stays whole for
`lib/three/light/finish.js` to hang on. Over the reals:

* `formed_eq`: the GLSL's way of writing it is the blend;
* `formed_flat`: with no form (`f = 0`), the flat shade, so a world can still ask for it;
* `formed_open`: a point lit by the sky alone, as an open face is, looks as it did: the form
  changes what is darker or lighter than that, not the shade's colour or its level;
* `formed_mono`: more light is never darker, whatever the shade, the form and the tint;
* `flat_still` and `formed_relief`: deep in shade the flat shade is one colour whatever the light,
  where with any form two points the light reaches differently differ (under the cap);
* `formed_le`: deep in shade it is never more than the flat times the cap.
-/

namespace HouseForm

public section

/-- GLSL's `mix`. -/
def mix (x y w : ℝ) : ℝ := (1 - w) * x + w * y

/-- The flat shade: the light, or the albedo times the shadow colour, by the shade. -/
def flat (l a s sh : ℝ) : ℝ := mix l (a * s) sh

/-- The shade with its form, as the GLSL writes it (`FORMED`). -/
noncomputable def formed (l a s t c sh f : ℝ) : ℝ :=
  mix (flat l a s sh) (mix l (min (l * t) (a * s * c)) sh) f

theorem formed_eq (l a s t c sh f : ℝ) :
    formed l a s t c sh f = mix l (mix (a * s) (min (l * t) (a * s * c)) f) sh := by
  unfold formed flat mix
  ring

theorem formed_flat (l a s t c sh : ℝ) : formed l a s t c sh 0 = flat l a s sh := by
  unfold formed mix
  ring

theorem formed_open {a s t c k sh f : ℝ} (ha : 0 ≤ a) (hs : 0 ≤ s) (hc : 1 ≤ c)
    (ht : t * k = s) : formed (a * k) a s t c sh f = flat (a * k) a s sh := by
  have hmin : min (a * k * t) (a * s * c) = a * s := by
    have e : a * k * t = a * s := by rw [mul_assoc, mul_comm k t, ht]
    rw [e]
    exact min_eq_left (le_mul_of_one_le_right (mul_nonneg ha hs) hc)
  unfold formed flat
  rw [hmin]
  unfold mix
  ring

theorem formed_mono {l₁ l₂ a s t c sh f : ℝ} (hsh0 : 0 ≤ sh) (hsh1 : sh ≤ 1) (hf0 : 0 ≤ f)
    (hf1 : f ≤ 1) (ht : 0 ≤ t) (hl : l₁ ≤ l₂) :
    formed l₁ a s t c sh f ≤ formed l₂ a s t c sh f := by
  have hm : min (l₁ * t) (a * s * c) ≤ min (l₂ * t) (a * s * c) :=
    min_le_min_right _ (mul_le_mul_of_nonneg_right hl ht)
  unfold formed flat mix
  have h1 : 0 ≤ 1 - sh := by linarith
  have h2 : 0 ≤ 1 - f := by linarith
  have e1 := mul_le_mul_of_nonneg_left hl h1
  have e2 := mul_le_mul_of_nonneg_left hm hsh0
  nlinarith [mul_le_mul_of_nonneg_left e1 h2, mul_le_mul_of_nonneg_left e1 hf0,
    mul_le_mul_of_nonneg_left e2 hf0]

theorem flat_still (l₁ l₂ a s : ℝ) : flat l₁ a s 1 = flat l₂ a s 1 := by
  unfold flat mix
  ring

theorem formed_relief {l₁ l₂ a s t c f : ℝ} (hf : 0 < f) (ht : 0 < t) (hl : l₁ < l₂)
    (hcap : l₂ * t ≤ a * s * c) : formed l₁ a s t c 1 f < formed l₂ a s t c 1 f := by
  have h1 : l₁ * t ≤ a * s * c := le_trans (mul_le_mul_of_nonneg_right hl.le ht.le) hcap
  unfold formed flat mix
  rw [min_eq_left h1, min_eq_left hcap]
  nlinarith [mul_lt_mul_of_pos_right hl ht, mul_pos hf ht]

theorem formed_le {l a s t c f : ℝ} (ha : 0 ≤ a) (hs : 0 ≤ s) (hc : 1 ≤ c) (hf0 : 0 ≤ f)
    (hf1 : f ≤ 1) : formed l a s t c 1 f ≤ a * s * c := by
  have hm : min (l * t) (a * s * c) ≤ a * s * c := min_le_right _ _
  have hflat : a * s ≤ a * s * c := le_mul_of_one_le_right (mul_nonneg ha hs) hc
  unfold formed flat mix
  have h2 : (0 : ℝ) ≤ 1 - f := by linarith
  nlinarith [mul_le_mul_of_nonneg_left hm hf0, mul_le_mul_of_nonneg_left hflat h2]

end

end HouseForm
