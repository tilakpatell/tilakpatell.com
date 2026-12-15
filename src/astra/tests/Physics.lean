import Std
/-!
Exact submodels for Astra. Units on the landing envelope are mm/s.
The algebraic identities use integer scalars to avoid any rounding assumptions.
These lemmas do not certify a WebGL program or floating-point implementation.
-/
namespace Astra

def safeContact (down lateral : Nat) : Prop :=
  down ≤ 6000 ∧ lateral ≤ 14000

def crash (down lateral : Nat) : Prop :=
  6000 < down ∨ 14000 < lateral

theorem crash_iff_unsafe (down lateral : Nat) :
    crash down lateral ↔ ¬ safeContact down lateral := by
  unfold crash safeContact
  omega

theorem final_descent_safe (rate : Nat) (cap : rate ≤ 4000) :
    safeContact rate 0 := by
  unfold safeContact
  omega

-- Final assisted descent clips each positive movement to the clearance.
def approach (height movement : Nat) := max 1000 (height - movement)
theorem no_overshoot (height movement : Nat) (above : 1000 ≤ height) :
    1000 ≤ approach height movement ∧ approach height movement ≤ height := by
  unfold approach
  omega

theorem descent_progress (height movement : Nat)
    (flying : 1000 < height) (moving : 0 < movement) :
    approach height movement < height := by
  unfold approach
  omega

-- Each cross-product component of the central-force kick and the drift.
def area (x y vx vy : Int) := x * vy - y * vx
theorem radial_kick (x y vx vy k : Int) :
    area x y (vx + k*x) (vy + k*y) = area x y vx vy := by
  unfold area
  rw [Int.mul_add, Int.mul_add]
  have h : x*(k*y) = y*(k*x) := by ac_rfl
  rw [h]
  omega

theorem inertial_drift (x y vx vy t : Int) :
    area (x + t*vx) (y + t*vy) vx vy = area x y vx vy := by
  unfold area
  rw [Int.add_mul, Int.add_mul]
  have h : t*vx*vy = t*vy*vx := by ac_rfl
  rw [h]
  omega

-- Twice the quadrupole, scaled by the squared denominator of a rational
-- direction cosine. Bulges at both antipodes have equal potential.
def tide2 (dot numeratorScale : Int) :=
  3 * (dot * dot) - numeratorScale * numeratorScale
theorem antipodal_tide (dot scale : Int) :
    tide2 (-dot) scale = tide2 dot scale := by
  unfold tide2
  rw [Int.neg_mul_neg]

theorem tide_envelope (x scale : Int)
    (unit : x*x ≤ scale*scale) (nonneg : 0 ≤ x*x) :
    -(scale*scale) ≤ tide2 x scale ∧ tide2 x scale ≤ 2*(scale*scale) := by
  unfold tide2
  omega

theorem seismic_arrival (distance : Nat) (positive : 0 < distance) :
    distance * 355 < distance * 610 := by omega

end Astra
