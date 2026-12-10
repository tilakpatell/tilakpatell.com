module

public import Mathlib

/-!
# Haggling at a stall, proved

A vendor at a station's stall (`src/components/universe/market/haggle.js`, docks lane 4c) asks over
the board's price for a good and bids under it, and each counter of yours takes them a step toward
you. Buying, the ask is `a = p + ⌊p · m / 1000⌋`, over the board's ask `p` by the vendor's mark `m`,
and the floor `f = min p (max base (s + ⌈2(p − s)/3⌉))`: never under the good's base price (unless
the board's own price is), and never under two thirds of the way across the board's spread from its
bid `s` to its ask `p`. Selling, their bid is `b = s − ⌊s · m / 1000⌋`, under the board's bid, and
the top `t = s + ⌊(p − s)/3⌋`, a third of the way across. Off the ask comes at most the cut,
`min (a − f) ⌊a · g · l / 9000⌋`, where `g` is how far their kind will go (thousandths) and `l` your
standing with the ordinary ships, 0 to 9; the `k`th counter has taken `⌊cut · step k / 10⌋` of it,
the steps 0, 5, 8 and 10 tenths (`k = 0` the ask itself), and at least `k` credits while the cut
lasts, so a counter moves the price wherever there's room (`taken`; the third takes it all,
`taken_last`). Selling, the same from the bid up toward the top. Whole credits throughout, as the code's `Math.floor` of whole numbers is ℕ's division. Stated
and proved:

* `buy_le_ask`, `floor_le_buy`, `stall_buy_le_ask`, `floor_le_stall_buy`: whatever's agreed lies
  between the floor and the ask;
* `base_le_floor`, `base_le_stall_buy`: the floor is never under the good's base price, or the
  board's price where that's lower;
* `buy_anti_counter`: a later counter never raises what you pay;
* `buy_anti_level`: better standing never makes a deal worse;
* `bid_le_sell`, `sell_le_top`, `sell_mono_counter`, `sell_mono_level`: selling to them, the same
  the other way up;
* `stall_sell_le_ask`, `round_trip`: they never pay more for a good than the board asks for it, and
  never more than a stall (any vendor, any standing, any counters) or the board would sell it for:
  a unit bought and sold back at the one station never pays.
-/

namespace Haggle

public section

/-- `STEP` in `haggle.js`: tenths of the cut the `k`th counter has come to. -/
def step : ℕ → ℕ
  | 0 => 0
  | 1 => 5
  | 2 => 8
  | _ => 10

theorem step_le_ten (k : ℕ) : step k ≤ 10 := by
  rcases k with _ | _ | _ | k <;> simp [step]

theorem step_mono {k j : ℕ} (h : k ≤ j) : step k ≤ step j := by
  rcases k with _ | _ | _ | k <;> rcases j with _ | _ | _ | j <;> simp [step] <;> omega

/-- `takenOf` in `haggle.js`: the `k`th counter's share of a cut, `⌊cut · STEP[k] / 10⌋`, and at least
a credit a counter while the cut has any left, `min c (max ⌊c · step k / 10⌋ k)`. -/
def taken (c k : ℕ) : ℕ := min c (max (c * step k / 10) k)

theorem taken_le (c k : ℕ) : taken c k ≤ c := min_le_left _ _

theorem share_mono {c d k j : ℕ} (hc : c ≤ d) (hk : k ≤ j) : c * step k / 10 ≤ d * step j / 10 :=
  Nat.div_le_div_right (Nat.mul_le_mul hc (step_mono hk))

theorem taken_mono {c d k j : ℕ} (hc : c ≤ d) (hk : k ≤ j) : taken c k ≤ taken d j :=
  min_le_min hc (max_le_max (share_mono hc hk) hk)

/-- The third counter and after take the whole cut. -/
theorem taken_last (c : ℕ) {k : ℕ} (h : 3 ≤ k) : taken c k = c := by
  have hs : step k = 10 := by
    rcases k with _ | _ | _ | k
    · omega
    · omega
    · omega
    · rfl
  have : c * step k / 10 = c := by rw [hs]; exact Nat.mul_div_cancel c (by norm_num)
  unfold taken
  rw [this]
  exact min_eq_left (le_max_left _ _)

/-! ## Buying from them -/

/-- `cutOf` in `haggle.js`: the most off the ask, `min(max(0, a − f), ⌊a · g · l / 9000⌋)`. -/
def cut (a f g l : ℕ) : ℕ := min (a - f) (a * g * l / 9000)

/-- `buyAt`: the price after `k` counters. -/
def buyAt (a f g l k : ℕ) : ℕ := a - taken (cut a f g l) k

theorem buy_le_ask (a f g l k : ℕ) : buyAt a f g l k ≤ a := Nat.sub_le _ _

theorem floor_le_buy {a f g l k : ℕ} (h : f ≤ a) : f ≤ buyAt a f g l k := by
  unfold buyAt
  have h1 := taken_le (cut a f g l) k
  have h2 : cut a f g l ≤ a - f := min_le_left _ _
  omega

theorem buy_anti_counter {a f g l k j : ℕ} (h : k ≤ j) : buyAt a f g l j ≤ buyAt a f g l k := by
  unfold buyAt
  have := taken_mono (le_refl (cut a f g l)) h
  omega

theorem cut_mono_level {a f g l n : ℕ} (h : l ≤ n) : cut a f g l ≤ cut a f g n :=
  min_le_min (le_refl _) (Nat.div_le_div_right (Nat.mul_le_mul (le_refl (a * g)) h))

theorem buy_anti_level {a f g l n k : ℕ} (h : l ≤ n) : buyAt a f g n k ≤ buyAt a f g l k := by
  unfold buyAt
  have := taken_mono (cut_mono_level (a := a) (f := f) (g := g) h) (le_refl k)
  omega

/-! ## Selling to them -/

/-- `upOf` in `haggle.js`: the most over their bid, `min(max(0, t − b), ⌊b · g · l / 9000⌋)`. -/
def up (b t g l : ℕ) : ℕ := min (t - b) (b * g * l / 9000)

/-- `sellAt`: what they pay after `k` counters. -/
def sellAt (b t g l k : ℕ) : ℕ := b + taken (up b t g l) k

theorem bid_le_sell (b t g l k : ℕ) : b ≤ sellAt b t g l k := Nat.le_add_right _ _

theorem sell_le_top {b t g l k : ℕ} (h : b ≤ t) : sellAt b t g l k ≤ t := by
  unfold sellAt
  have h1 := taken_le (up b t g l) k
  have h2 : up b t g l ≤ t - b := min_le_left _ _
  omega

theorem sell_mono_counter {b t g l k j : ℕ} (h : k ≤ j) : sellAt b t g l k ≤ sellAt b t g l j := by
  unfold sellAt
  have := taken_mono (le_refl (up b t g l)) h
  omega

theorem up_mono_level {b t g l n : ℕ} (h : l ≤ n) : up b t g l ≤ up b t g n :=
  min_le_min (le_refl _) (Nat.div_le_div_right (Nat.mul_le_mul (le_refl (b * g)) h))

theorem sell_mono_level {b t g l n k : ℕ} (h : l ≤ n) : sellAt b t g l k ≤ sellAt b t g n k := by
  unfold sellAt
  have := taken_mono (up_mono_level (b := b) (t := t) (g := g) h) (le_refl k)
  omega

/-! ## A stall's ask, floor, bid and top, from the board's bid `s` and ask `p` -/

/-- `askOf`: the vendor's ask, over the board's by their mark. -/
def askOf (p m : ℕ) : ℕ := p + p * m / 1000

/-- `floorOf`: never under base (or the board's ask, where that's lower), nor two thirds across the
spread. -/
def floorOf (s p base : ℕ) : ℕ := min p (max base (s + (2 * (p - s) + 2) / 3))

/-- `bidOf`: the vendor's bid, under the board's by their mark. -/
def bidOf (s m : ℕ) : ℕ := s - s * m / 1000

/-- `topOf`: the most they'll pay, a third across the spread. -/
def topOf (s p : ℕ) : ℕ := s + (p - s) / 3

/-- `stallBuy`: what a unit costs at a stall after `k` counters. -/
def stallBuy (p s base m g l k : ℕ) : ℕ := buyAt (askOf p m) (floorOf s p base) g l k

/-- `stallSell`: what a stall pays for a unit after `k` counters. -/
def stallSell (s p m g l k : ℕ) : ℕ := sellAt (bidOf s m) (topOf s p) g l k

theorem floor_le_ask (s p base m : ℕ) : floorOf s p base ≤ askOf p m :=
  le_trans (min_le_left _ _) (Nat.le_add_right _ _)

theorem base_le_floor (s p base : ℕ) : min base p ≤ floorOf s p base := by
  unfold floorOf
  rw [min_comm base p]
  exact min_le_min (le_refl p) (le_max_left _ _)

theorem stall_buy_le_ask (p s base m g l k : ℕ) : stallBuy p s base m g l k ≤ askOf p m :=
  buy_le_ask _ _ _ _ _

theorem floor_le_stall_buy (p s base m g l k : ℕ) : floorOf s p base ≤ stallBuy p s base m g l k :=
  floor_le_buy (floor_le_ask s p base m)

theorem base_le_stall_buy (p s base m g l k : ℕ) : min base p ≤ stallBuy p s base m g l k :=
  le_trans (base_le_floor s p base) (floor_le_stall_buy p s base m g l k)

theorem bid_le_top (s p m : ℕ) : bidOf s m ≤ topOf s p :=
  le_trans (Nat.sub_le _ _) (Nat.le_add_right _ _)

theorem stall_sell_le_top (s p m g l k : ℕ) : stallSell s p m g l k ≤ topOf s p :=
  sell_le_top (bid_le_top s p m)

/-- The top is never over the floor: a third across the spread, the floor two thirds. -/
theorem top_le_floor {s p : ℕ} (h : s ≤ p) (base : ℕ) : topOf s p ≤ floorOf s p base := by
  unfold topOf floorOf
  refine le_min ?_ (le_trans ?_ (le_max_right _ _))
  · omega
  · omega

theorem stall_sell_le_ask {s p : ℕ} (h : s ≤ p) (m g l k : ℕ) : stallSell s p m g l k ≤ p := by
  have := stall_sell_le_top s p m g l k
  unfold topOf at this
  omega

/-- A unit bought and sold back at the one station never pays: whatever a stall pays for it (any
vendor, any standing, any counters) is no more than any stall's price for it, or the board's. -/
theorem round_trip {s p : ℕ} (h : s ≤ p) (base m g l k m' g' l' k' : ℕ) :
    stallSell s p m g l k ≤ stallBuy p s base m' g' l' k' :=
  le_trans (stall_sell_le_top s p m g l k)
    (le_trans (top_le_floor h base) (floor_le_stall_buy p s base m' g' l' k'))

theorem round_trip_board {s p : ℕ} (h : s ≤ p) (m g l k : ℕ) : stallSell s p m g l k ≤ p :=
  stall_sell_le_ask h m g l k

end

end Haggle
