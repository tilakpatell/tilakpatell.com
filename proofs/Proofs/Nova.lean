module

public import Mathlib

/-!
# A star's death, proved

Rick's vaporiser held on a sun blows it (`src/components/universe/cataclysm/stars.js`, played
by `suns.js`): a nova, or for a blue giant a supernova. A blast front runs out from where the
star was, and what it does to a world goes by how far out the world is. Stated over the reals,
with the constants (`NOVA`, `SUPERNOVA`, `BOIL_*`, `SIZE_*`) as variables, and proved:

* `frontAt_nonneg`, `frontAt_le_reach`, `frontAt_before`: the front is never behind the star,
  never past its reach, and nowhere before the star blows;
* `frontAt_mono`: it only runs outward, so a world it has passed stays passed;
* `frontAt_meets`: a world inside the reach is met, `d / speed` after the star blows;
* `doom_mono`: the further out, the lighter the doom: boiled, then broken, then thrown;
* `reach_covers`: the reach is past the shatter line, so every world it breaks is met;
* `lines_inside`, `supernova_further`: in both, the vapour line is inside the shatter line,
  and a supernova's lines are further out, its front quicker and its blow harder;
* `sizeK_bounds`, `sizeK_anti`: a world's share of the blow is in bounds, less for a bigger one;
* `blastKick_pos`, `blastKick_anti`, `blastKick_le`, `blastKick_inside`: every world past the
  shatter line is thrown outward, less the further out, never harder than the blow at the line;
* `starBoil_bounds`, `starBoil_mono`: the beam's time on a star is within its bounds, and
  longer for a bigger star.
-/

open Real

namespace Nova

public section

/-! ## The front (`frontAt`) -/

/-- `frontAt(blast, age)`: how far out the front is, `age` seconds after the star blows, running
at `speed` and stopping at `reach`. -/
noncomputable def frontAt (reach speed age : ℝ) : ℝ := min reach (speed * max 0 age)

theorem frontAt_nonneg {reach speed : ℝ} (hr : 0 ≤ reach) (hs : 0 ≤ speed) (age : ℝ) :
    0 ≤ frontAt reach speed age :=
  le_min hr (mul_nonneg hs (le_max_left 0 age))

theorem frontAt_le_reach (reach speed age : ℝ) : frontAt reach speed age ≤ reach :=
  min_le_left _ _

theorem frontAt_before {reach speed age : ℝ} (hr : 0 ≤ reach) (ha : age ≤ 0) :
    frontAt reach speed age = 0 := by
  simp [frontAt, max_eq_left ha, hr]

theorem frontAt_mono {reach speed a b : ℝ} (hs : 0 ≤ speed) (hab : a ≤ b) :
    frontAt reach speed a ≤ frontAt reach speed b :=
  min_le_min_left _ (mul_le_mul_of_nonneg_left (max_le_max_left 0 hab) hs)

theorem frontAt_meets {reach speed d : ℝ} (hs : 0 < speed) (hd : 0 ≤ d) (hdr : d ≤ reach) :
    frontAt reach speed (d / speed) = d := by
  have h : max 0 (d / speed) = d / speed := max_eq_right (div_nonneg hd hs.le)
  simp only [frontAt, h, mul_div_cancel₀ d hs.ne']
  exact min_eq_right hdr

/-! ## The doom (`doomOf`) and the lines -/

/-- `doomOf(blast, d)`, as a rank: 0 boiled (`vapour`), 1 broken (`shatter`), 2 thrown
(`fling`), for a world `d` from the star's middle. -/
noncomputable def doom (vapour shatter d : ℝ) : ℕ :=
  if d ≤ vapour then 0 else if d ≤ shatter then 1 else 2

theorem doom_mono {vapour shatter d e : ℝ} (hde : d ≤ e) :
    doom vapour shatter d ≤ doom vapour shatter e := by
  unfold doom
  split_ifs <;> first | omega | linarith

/-- `blastOf`'s reach: out past the system's last world (`sys` its reaches, times `k`), and
never short of a fifth past the shatter line. -/
noncomputable def reach (shatter sys k : ℝ) : ℝ := max (shatter * 1.2) (sys * k)

theorem reach_covers {shatter : ℝ} (hs : 0 ≤ shatter) (sys k : ℝ) :
    shatter ≤ reach shatter sys k :=
  le_max_of_le_left (by linarith)

/-- A blast's numbers, in a star's radii and units a second: `NOVA` and `SUPERNOVA`. -/
structure Kind where
  /-- the vapour line -/
  vapour : ℝ
  /-- the shatter line -/
  shatter : ℝ
  /-- the blow at the shatter line -/
  kick : ℝ
  /-- how fast the front runs -/
  speed : ℝ
  /-- how far, in the system's reaches -/
  far : ℝ

/-- `NOVA`. -/
def nova : Kind := ⟨6, 11, 40, 900, 1.6⟩

/-- `SUPERNOVA`. -/
def supernova : Kind := ⟨10, 16, 110, 1800, 2.2⟩

theorem lines_inside : nova.vapour < nova.shatter ∧ supernova.vapour < supernova.shatter := by
  norm_num [nova, supernova]

theorem supernova_further {S : ℝ} (hS : 0 ≤ S) :
    S * nova.vapour ≤ S * supernova.vapour ∧ S * nova.shatter ≤ S * supernova.shatter ∧
      nova.kick ≤ supernova.kick ∧ nova.speed ≤ supernova.speed ∧ nova.far ≤ supernova.far := by
  refine ⟨?_, ?_, ?_, ?_, ?_⟩ <;>
    first
    | exact mul_le_mul_of_nonneg_left (by norm_num [nova, supernova]) hS
    | norm_num [nova, supernova]

/-! ## The blow (`blastKick`) -/

/-- `blastKick`'s share for a world of radius `r`: `√(R / max(1, r))`, held in `[lo, hi]`
(`SIZE_R`, `SIZE_LEAST`, `SIZE_MOST`). -/
noncomputable def sizeK (R lo hi r : ℝ) : ℝ := max lo (min hi (√(R / max 1 r)))

theorem sizeK_bounds {lo hi : ℝ} (hlh : lo ≤ hi) (R r : ℝ) :
    lo ≤ sizeK R lo hi r ∧ sizeK R lo hi r ≤ hi :=
  ⟨le_max_left _ _, max_le hlh (min_le_left _ _)⟩

theorem sizeK_anti {R : ℝ} (hR : 0 ≤ R) (lo hi : ℝ) {r s : ℝ} (hrs : r ≤ s) :
    sizeK R lo hi s ≤ sizeK R lo hi r := by
  have h1 : 0 < max 1 r := lt_of_lt_of_le one_pos (le_max_left 1 r)
  have hm : max 1 r ≤ max 1 s := max_le_max_left 1 hrs
  have hd : R / max 1 s ≤ R / max 1 r := div_le_div_of_nonneg_left hR h1 hm
  exact max_le_max_left lo (min_le_min_left hi (Real.sqrt_le_sqrt hd))

/-- `blastKick(blast, d, r)`: `kick · shatter / max(d, shatter)`, times the world's share. -/
noncomputable def blastKick (kick shatter size d : ℝ) : ℝ := kick * shatter / max d shatter * size

theorem blastKick_pos {kick shatter size : ℝ} (hk : 0 < kick) (hs : 0 < shatter)
    (hz : 0 < size) (d : ℝ) : 0 < blastKick kick shatter size d :=
  mul_pos (div_pos (mul_pos hk hs) (lt_of_lt_of_le hs (le_max_right d shatter))) hz

theorem blastKick_anti {kick shatter size : ℝ} (hk : 0 ≤ kick) (hs : 0 < shatter)
    (hz : 0 ≤ size) {d e : ℝ} (hde : d ≤ e) :
    blastKick kick shatter size e ≤ blastKick kick shatter size d := by
  have h0 : 0 < max d shatter := lt_of_lt_of_le hs (le_max_right d shatter)
  have hm : max d shatter ≤ max e shatter := max_le_max_right shatter hde
  exact mul_le_mul_of_nonneg_right
    (div_le_div_of_nonneg_left (mul_nonneg hk hs.le) h0 hm) hz

theorem blastKick_inside {kick shatter d : ℝ} (hs : 0 < shatter) (hd : d ≤ shatter)
    (size : ℝ) : blastKick kick shatter size d = kick * size := by
  simp only [blastKick, max_eq_right hd, mul_div_assoc, div_self hs.ne', mul_one]

theorem blastKick_le {kick shatter size hi : ℝ} (hk : 0 ≤ kick) (hs : 0 < shatter)
    (hz : 0 ≤ size) (hzh : size ≤ hi) (d : ℝ) : blastKick kick shatter size d ≤ kick * hi := by
  have h0 : 0 < max d shatter := lt_of_lt_of_le hs (le_max_right d shatter)
  have hq : kick * shatter / max d shatter ≤ kick := by
    rw [div_le_iff₀ h0]
    exact mul_le_mul_of_nonneg_left (le_max_right d shatter) hk
  calc blastKick kick shatter size d ≤ kick * size :=
        mul_le_mul_of_nonneg_right hq hz
    _ ≤ kick * hi := mul_le_mul_of_nonneg_left hzh hk

/-! ## The beam's time on a star (`starBoil`) -/

/-- `starBoil(star, dur)`: `dur · (size / R)`, the share held in `[lo, hi]` (`BOIL_R`,
`BOIL_LEAST`, `BOIL_MOST`). -/
noncomputable def starBoil (dur R lo hi size : ℝ) : ℝ := dur * max lo (min hi (size / R))

theorem starBoil_bounds {dur lo hi : ℝ} (hd : 0 ≤ dur) (hlh : lo ≤ hi) (R size : ℝ) :
    dur * lo ≤ starBoil dur R lo hi size ∧ starBoil dur R lo hi size ≤ dur * hi :=
  ⟨mul_le_mul_of_nonneg_left (le_max_left _ _) hd,
    mul_le_mul_of_nonneg_left (max_le hlh (min_le_left _ _)) hd⟩

theorem starBoil_mono {dur R : ℝ} (hd : 0 ≤ dur) (hR : 0 < R) (lo hi : ℝ) {a b : ℝ}
    (hab : a ≤ b) : starBoil dur R lo hi a ≤ starBoil dur R lo hi b :=
  mul_le_mul_of_nonneg_left
    (max_le_max_left lo (min_le_min_left hi (div_le_div_of_nonneg_right hab hR.le))) hd

end

end Nova
