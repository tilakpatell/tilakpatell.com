module

public import Mathlib

/-!
# The character's body and its eye, proved

The one character every ground adopts (`src/character/`; the lane's design,
`docs/superpowers/specs/2026-12-17-one-character-from-landing-to-lift-off-design.md`). Its rules
are JS; these are the bounds they keep, stated over the reals with their constants as variables.

* `toward_norm_le`, `share_mem`: `move.js`'s `toward` takes the velocity `v` a share `k` of the
  way to the speed wanted `t`, `k = min 1 (a h / ‖t − v‖)`, between nought and one; so the speed
  never passes the gait's top speed when neither `v` nor `t` does, at any frame time.
* `turn_abs_le`, `turn_same_sign`: `move.js`'s turn takes the yaw's error `e` at most `a` nearer
  nought each step and never past it: the body never turns through where it is going.
* `jump_apex`: `numbers.js`'s `jumpSpeed`, `√(2 g H)`, rises exactly `H` under `g`.
* `flow_add`, `iterate_step`: `camera.js`'s spring, critically damped at `ω`, is stepped by its
  exact solution; two steps of `h` and `s` land where one of `h + s` does, so `n` steps of any
  `h > 0` are the spring's own path at `n h`, whatever the frame rate.
* `rest_same_sign`, `rest_abs_le`: from rest it never overshoots: the error keeps its sign and
  never grows.
* `err_abs_le`: the error is held under `(|e| + (|v| + ω |e|) t) e^(−ω t)`, which dies away: the
  step is stable for every positive time step.
* `foot_still`, `blend_mem`, `rate_mem`: `gait.js`'s rate `r = speed / Σ wᵢ sᵢ` leaves a planted
  foot still (`speed − r Σ wᵢ sᵢ = 0`), and with the weights a share each the blend's own speed
  lies between the slowest clip's and the quickest's, so the rate lies between `speed / hi` and
  `speed / lo`.
* `ik_cos_mem`: `draw/ik.js`'s hip cosine, with the reach held between `|l₁ − l₂|` and
  `l₁ + l₂`, lies in `[−1, 1]`, so the knee always has an angle.
* `clear_nonneg`, `clear_le`: `camera.js`'s `clearDistance`, `max 0 (min want (hit − margin))`,
  lies between nought and what was wanted.
-/

open Real

namespace Character

public section

/-! ## Moving -/

/-- `move.js`'s `toward`: the velocity a share `k` of the way from `v` to `t`. -/
def toward {E : Type*} [AddCommGroup E] [Module ℝ E] (v t : E) (k : ℝ) : E := v + k • (t - v)

/-- The speed never passes the top speed: a share of the way between two speeds under it. -/
theorem toward_norm_le {E : Type*} [NormedAddCommGroup E] [NormedSpace ℝ E] {v t : E}
    {k top : ℝ} (hk0 : 0 ≤ k) (hk1 : k ≤ 1) (hv : ‖v‖ ≤ top) (ht : ‖t‖ ≤ top) :
    ‖toward v t k‖ ≤ top := by
  have h : toward v t k = (1 - k) • v + k • t := by
    unfold toward
    rw [smul_sub, sub_smul, one_smul]
    abel
  rw [h]
  calc ‖(1 - k) • v + k • t‖ ≤ ‖(1 - k) • v‖ + ‖k • t‖ := norm_add_le _ _
    _ = (1 - k) * ‖v‖ + k * ‖t‖ := by
        rw [norm_smul, norm_smul, Real.norm_of_nonneg (by linarith : (0 : ℝ) ≤ 1 - k),
          Real.norm_of_nonneg hk0]
    _ ≤ (1 - k) * top + k * top := by gcongr
    _ = top := by ring

/-- `move.js`'s share: as far as `a h` goes toward a gap `d`, and never past it. -/
noncomputable def share (a h d : ℝ) : ℝ := min 1 (a * h / d)

/-- The share is between nought and one, for a rate, a step and a gap of nought or more. -/
theorem share_mem {a h d : ℝ} (ha : 0 ≤ a) (hh : 0 ≤ h) (hd : 0 ≤ d) :
    0 ≤ share a h d ∧ share a h d ≤ 1 :=
  ⟨le_min zero_le_one (div_nonneg (mul_nonneg ha hh) hd), min_le_left _ _⟩

/-- `move.js`'s turn: the yaw's error `e`, less as much of it as `a` allows. -/
def turn (a e : ℝ) : ℝ := e - max (-a) (min a e)

/-- A turn never leaves the error larger. -/
theorem turn_abs_le {a e : ℝ} (ha : 0 ≤ a) : |turn a e| ≤ |e| := by
  unfold turn
  rcases le_total a e with h | h
  · rw [min_eq_left h, max_eq_right (by linarith)]
    rw [abs_of_nonneg (by linarith), abs_of_nonneg (by linarith)]
    linarith
  · rw [min_eq_right h]
    rcases le_total (-a) e with h' | h'
    · rw [max_eq_right h', sub_self, abs_zero]
      exact abs_nonneg e
    · rw [max_eq_left h', abs_of_nonpos (by linarith), abs_of_nonpos (by linarith)]
      linarith

/-- A turn never carries the body through where it is going: the error keeps its sign. -/
theorem turn_same_sign {a e : ℝ} (ha : 0 ≤ a) : 0 ≤ e * turn a e := by
  unfold turn
  rcases le_total a e with h | h
  · rw [min_eq_left h, max_eq_right (by linarith)]
    nlinarith
  · rw [min_eq_right h]
    rcases le_total (-a) e with h' | h'
    · rw [max_eq_right h', sub_self, mul_zero]
    · rw [max_eq_left h']
      nlinarith

/-- `numbers.js`'s `jumpSpeed`: leaving at `√(2 g H)`, the body rises `H` under `g`. -/
theorem jump_apex {g H : ℝ} (hg : 0 < g) (hH : 0 ≤ H) : (√(2 * g * H)) ^ 2 / (2 * g) = H := by
  rw [sq_sqrt (by positivity)]
  field_simp

/-! ## The eye's spring -/

/-- `camera.js`'s spring: the error after `t` seconds from error `e` and speed `v`. -/
noncomputable def errAt (ω e v t : ℝ) : ℝ := (e + (v + ω * e) * t) * exp (-(ω * t))

/-- `camera.js`'s spring: the speed after `t` seconds from error `e` and speed `v`. -/
noncomputable def velAt (ω e v t : ℝ) : ℝ := (v - ω * (v + ω * e) * t) * exp (-(ω * t))

/-- One exact step of the spring, `t` seconds long, on the pair (error, speed). -/
noncomputable def flow (ω : ℝ) (p : ℝ × ℝ) (t : ℝ) : ℝ × ℝ :=
  (errAt ω p.1 p.2 t, velAt ω p.1 p.2 t)

/-- Two steps of `h` and `s` land where one of `h + s` does. -/
theorem flow_add (ω h s : ℝ) (p : ℝ × ℝ) : flow ω (flow ω p h) s = flow ω p (h + s) := by
  have E : exp (-(ω * (h + s))) = exp (-(ω * h)) * exp (-(ω * s)) := by
    rw [← Real.exp_add]
    ring_nf
  simp only [flow, errAt, velAt, E, Prod.mk.injEq]
  constructor <;> ring

/-- `n` exact steps of any `h` are the spring's own path at `n h`. -/
theorem iterate_step (ω h : ℝ) (p : ℝ × ℝ) (n : ℕ) :
    (fun q => flow ω q h)^[n] p = flow ω p (n * h) := by
  induction n with
  | zero =>
    simp [flow, errAt, velAt]
  | succ n ih =>
    rw [Function.iterate_succ_apply', ih, flow_add]
    push_cast
    ring_nf

/-- From rest the error keeps its sign: the camera never swings past where it is going. -/
theorem rest_same_sign {ω e t : ℝ} (hω : 0 ≤ ω) (ht : 0 ≤ t) : 0 ≤ e * errAt ω e 0 t := by
  unfold errAt
  have : e * ((e + (0 + ω * e) * t) * exp (-(ω * t))) = e ^ 2 * (1 + ω * t) * exp (-(ω * t)) := by
    ring
  rw [this]
  have : 0 ≤ ω * t := mul_nonneg hω ht
  positivity

/-- From rest the error never grows. -/
theorem rest_abs_le {ω e t : ℝ} (hω : 0 ≤ ω) (ht : 0 ≤ t) : |errAt ω e 0 t| ≤ |e| := by
  unfold errAt
  have hx : 0 ≤ ω * t := mul_nonneg hω ht
  have hk : (1 + ω * t) * exp (-(ω * t)) ≤ 1 := by
    have h1 : 1 + ω * t ≤ exp (ω * t) := by
      have := Real.add_one_le_exp (ω * t)
      linarith
    calc (1 + ω * t) * exp (-(ω * t)) ≤ exp (ω * t) * exp (-(ω * t)) := by gcongr
      _ = 1 := by rw [← Real.exp_add]; simp
  have : (e + (0 + ω * e) * t) * exp (-(ω * t)) = e * ((1 + ω * t) * exp (-(ω * t))) := by ring
  have hp : 0 ≤ (1 + ω * t) * exp (-(ω * t)) := by positivity
  rw [this, abs_mul, abs_of_nonneg hp]
  calc |e| * ((1 + ω * t) * exp (-(ω * t))) ≤ |e| * 1 := by gcongr
    _ = |e| := mul_one _

/-- The error is held under a bound that dies away: stable at every positive time step. -/
theorem err_abs_le {ω e v t : ℝ} (hω : 0 ≤ ω) (ht : 0 ≤ t) :
    |errAt ω e v t| ≤ (|e| + (|v| + ω * |e|) * t) * exp (-(ω * t)) := by
  unfold errAt
  rw [abs_mul, abs_of_pos (exp_pos _)]
  gcongr
  calc |e + (v + ω * e) * t| ≤ |e| + |(v + ω * e) * t| := abs_add_le _ _
    _ = |e| + |v + ω * e| * t := by rw [abs_mul, abs_of_nonneg ht]
    _ ≤ |e| + (|v| + ω * |e|) * t := by
        gcongr
        calc |v + ω * e| ≤ |v| + |ω * e| := abs_add_le _ _
          _ = |v| + ω * |e| := by rw [abs_mul, abs_of_nonneg hω]

/-! ## The stride -/

/-- `gait.js`'s rate leaves a planted foot still: the ground covered less the clip's stride. -/
theorem foot_still {speed natural : ℝ} (h : natural ≠ 0) :
    speed - speed / natural * natural = 0 := by
  field_simp
  ring

/-- With weights a share each, the blend's own speed lies between the clips' slowest and
quickest. -/
theorem blend_mem {ι : Type*} (s : Finset ι) (w v : ι → ℝ) {lo hi : ℝ}
    (hw : ∀ i ∈ s, 0 ≤ w i) (hsum : ∑ i ∈ s, w i = 1) (hv : ∀ i ∈ s, lo ≤ v i ∧ v i ≤ hi) :
    lo ≤ ∑ i ∈ s, w i * v i ∧ ∑ i ∈ s, w i * v i ≤ hi := by
  constructor
  · calc lo = ∑ i ∈ s, w i * lo := by rw [← Finset.sum_mul, hsum, one_mul]
      _ ≤ ∑ i ∈ s, w i * v i :=
          Finset.sum_le_sum fun i hi' => mul_le_mul_of_nonneg_left (hv i hi').1 (hw i hi')
  · calc ∑ i ∈ s, w i * v i ≤ ∑ i ∈ s, w i * hi :=
          Finset.sum_le_sum fun i hi' => mul_le_mul_of_nonneg_left (hv i hi').2 (hw i hi')
      _ = hi := by rw [← Finset.sum_mul, hsum, one_mul]

/-- So the rate lies between `speed / hi` and `speed / lo`. -/
theorem rate_mem {speed natural lo hi : ℝ} (hs : 0 ≤ speed) (hlo : 0 < lo) (h1 : lo ≤ natural)
    (h2 : natural ≤ hi) : speed / hi ≤ speed / natural ∧ speed / natural ≤ speed / lo :=
  ⟨div_le_div_of_nonneg_left hs (by linarith) h2, div_le_div_of_nonneg_left hs hlo h1⟩

/-! ## The eye kept clear -/

/-- `camera.js`'s `clearDistance`: what was wanted, or short of the first thing met. -/
noncomputable def clearDistance (want hit margin : ℝ) : ℝ := max 0 (min want (hit - margin))

/-- Never in front of the pivot. -/
theorem clear_nonneg (want hit margin : ℝ) : 0 ≤ clearDistance want hit margin :=
  le_max_left _ _

/-- Never further than what was wanted. -/
theorem clear_le {want hit margin : ℝ} (hw : 0 ≤ want) : clearDistance want hit margin ≤ want :=
  max_le hw (min_le_left _ _)

/-- `draw/ik.js`'s hip angle: its cosine `(l₁² + d² − l₂²) / (2 l₁ d)`, with the reach `d` held
between `|l₁ − l₂|` and `l₁ + l₂`, lies in `[−1, 1]`: the knee's angle is always one there is. -/
theorem ik_cos_mem {l1 l2 d : ℝ} (h1 : 0 < l1) (hd : 0 < d) (hlo : |l1 - l2| ≤ d)
    (hhi : d ≤ l1 + l2) :
    (l1 ^ 2 + d ^ 2 - l2 ^ 2) / (2 * l1 * d) ∈ Set.Icc (-1 : ℝ) 1 := by
  have hp : 0 < 2 * l1 * d := by positivity
  have ha := (abs_le.mp hlo)
  constructor
  · rw [le_div_iff₀ hp]
    nlinarith [ha.1, ha.2]
  · rw [div_le_one hp]
    nlinarith [ha.1, ha.2]

end

end Character
