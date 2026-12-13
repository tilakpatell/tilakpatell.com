module

public import Mathlib

/-!
# The rock fields' frames, proved

A ship is swept against a field of rocks in the field's own frame, where each rock stands still
(`src/components/universe/rockHits.js`, and `scene.js`'s `rocksHit`, `rockMap` and `rockMeet`):
the belt's frame turns about the map's up axis (`toBelt`), and a world's debris ring
(Invincible's, `worldRing`) is tilted by a unit quaternion about the world's middle and turns
about its own axis. A point is taken into the frame (`local`) to be swept, and the rock met is
brought back out (`back`) to be shown where it is. Stated over the reals and proved:

* `toBelt_back`: turning by an angle and then back by it is no turn at all;
* `turn_back`, `turn_there`: turning by a unit quaternion's conjugate and then by it, or by it and
  then by its conjugate, is no turn at all (`worldRing`'s `turn`, with `sign` −1 and 1);
* `back_local`, `local_back`: so a point taken into a debris ring's frame and brought back out is
  where it was, and the other way round, at every time and for every centre, tilt and spin.
-/

open Real

namespace Rocks

public section

/-- A point on the map, `{ x, y, z }`. -/
@[ext] structure P3 where
  /-- across -/
  x : ℝ
  /-- up -/
  y : ℝ
  /-- along -/
  z : ℝ

/-- `toBelt(p, angle)`: `p` turned about the up axis by `angle`. -/
noncomputable def toBelt (p : P3) (a : ℝ) : P3 :=
  ⟨p.x * cos a - p.z * sin a, p.y, p.x * sin a + p.z * cos a⟩

theorem toBelt_back (p : P3) (a : ℝ) : toBelt (toBelt p a) (-a) = p := by
  ext <;> simp only [toBelt, cos_neg, sin_neg]
  · linear_combination p.x * sin_sq_add_cos_sq a
  · linear_combination p.z * sin_sq_add_cos_sq a

/-- `worldRing`'s `turn(v, q, sign)`: `v` turned by the quaternion `q` = (`qx`, `qy`, `qz`, `qw`)
for `sign` 1, or by its conjugate for `sign` −1, as `v + 2w(u × v) + 2u × (u × v)`. -/
def turn (v : P3) (qx qy qz qw sign : ℝ) : P3 :=
  let ux := qx * sign
  let uy := qy * sign
  let uz := qz * sign
  let tx := 2 * (uy * v.z - uz * v.y)
  let ty := 2 * (uz * v.x - ux * v.z)
  let tz := 2 * (ux * v.y - uy * v.x)
  ⟨v.x + qw * tx + (uy * tz - uz * ty), v.y + qw * ty + (uz * tx - ux * tz),
    v.z + qw * tz + (ux * ty - uy * tx)⟩

theorem turn_back (v : P3) {qx qy qz qw : ℝ} (h : qx ^ 2 + qy ^ 2 + qz ^ 2 + qw ^ 2 = 1) :
    turn (turn v qx qy qz qw (-1)) qx qy qz qw 1 = v := by
  ext <;> simp only [turn]
  · linear_combination
      (-4 * (-v.x * qy ^ 2 - v.x * qz ^ 2 + v.y * qx * qy + v.z * qx * qz)) * h
  · linear_combination
      (4 * (-v.x * qx * qy + v.y * qx ^ 2 + v.y * qz ^ 2 - v.z * qy * qz)) * h
  · linear_combination
      (4 * (-v.x * qx * qz - v.y * qy * qz + v.z * qx ^ 2 + v.z * qy ^ 2)) * h

theorem turn_there (v : P3) {qx qy qz qw : ℝ} (h : qx ^ 2 + qy ^ 2 + qz ^ 2 + qw ^ 2 = 1) :
    turn (turn v qx qy qz qw 1) qx qy qz qw (-1) = v := by
  ext <;> simp only [turn]
  · linear_combination
      (-4 * (-v.x * qy ^ 2 - v.x * qz ^ 2 + v.y * qx * qy + v.z * qx * qz)) * h
  · linear_combination
      (4 * (-v.x * qx * qy + v.y * qx ^ 2 + v.y * qz ^ 2 - v.z * qy * qz)) * h
  · linear_combination
      (4 * (-v.x * qx * qz - v.y * qy * qz + v.z * qx ^ 2 + v.z * qy ^ 2)) * h

/-- `worldRing(...).local(p, t)` (`local` is Lean's word, so `toLocal` here): `p` taken into the
ring's frame about its world's middle `c`, untilted by the conjugate of its tilt and unturned by
its spin. -/
noncomputable def toLocal (c p : P3) (qx qy qz qw spin t : ℝ) : P3 :=
  toBelt (turn ⟨p.x - c.x, p.y - c.y, p.z - c.z⟩ qx qy qz qw (-1)) (-(spin * t))

/-- `worldRing(...).back(p, t)`: a point in the ring's frame brought back out onto the map. -/
noncomputable def back (c p : P3) (qx qy qz qw spin t : ℝ) : P3 :=
  let v := turn (toBelt p (spin * t)) qx qy qz qw 1
  ⟨v.x + c.x, v.y + c.y, v.z + c.z⟩

theorem back_local (c p : P3) {qx qy qz qw : ℝ} (h : qx ^ 2 + qy ^ 2 + qz ^ 2 + qw ^ 2 = 1)
    (spin t : ℝ) : back c (toLocal c p qx qy qz qw spin t) qx qy qz qw spin t = p := by
  have hb := toBelt_back (turn ⟨p.x - c.x, p.y - c.y, p.z - c.z⟩ qx qy qz qw (-1)) (-(spin * t))
  rw [neg_neg] at hb
  have ht := turn_back ⟨p.x - c.x, p.y - c.y, p.z - c.z⟩ h
  unfold back toLocal
  rw [hb, ht]
  ext <;> simp

theorem local_back (c p : P3) {qx qy qz qw : ℝ} (h : qx ^ 2 + qy ^ 2 + qz ^ 2 + qw ^ 2 = 1)
    (spin t : ℝ) : toLocal c (back c p qx qy qz qw spin t) qx qy qz qw spin t = p := by
  unfold toLocal back
  have hv : (⟨(turn (toBelt p (spin * t)) qx qy qz qw 1).x + c.x - c.x,
      (turn (toBelt p (spin * t)) qx qy qz qw 1).y + c.y - c.y,
      (turn (toBelt p (spin * t)) qx qy qz qw 1).z + c.z - c.z⟩ : P3) =
      turn (toBelt p (spin * t)) qx qy qz qw 1 := by
    ext <;> simp
  simp only
  rw [hv, turn_there _ h, toBelt_back]

end

end Rocks
