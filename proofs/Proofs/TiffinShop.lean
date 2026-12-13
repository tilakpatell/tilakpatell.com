module

public import Mathlib

/-!
# The Tiffin House's shelf, proved

What the tips buy (`src/components/dickansh/tiffin/shop.js`): the wallet is the tips taken less
what is spent, never below nought (`walletOf`); a thing is bought only when its price is no more
than the wallet (`buy`), and then the spend grows by its price. And what a day's event's guest
adds (`events.js`'s `eventBonus`): the party's tip again. What those rules keep, over the reals:

* `wallet_nonneg`: the wallet is never below nought;
* `buy_le`: a thing bought within the wallet never takes the spend past the tips taken;
* `wallet_buy`: after it, the wallet is what it was less the price, and still not below nought;
* `spent_le`: however many things are bought, each within the wallet at the time, the spend never
  passes the tips taken;
* `party_le`: the party's guest tips at most twice what any guest would.
-/

namespace TiffinShop

public section

/-- `walletOf` in `shop.js`: the tips `t` less the spend `s`, never below nought. -/
noncomputable def wallet (t s : ℝ) : ℝ := max 0 (t - s)

theorem wallet_nonneg (t s : ℝ) : 0 ≤ wallet t s := le_max_left _ _

theorem buy_le {t s p : ℝ} (hp : p ≤ wallet t s) (hp0 : 0 < p) : s + p ≤ t := by
  unfold wallet at hp
  rcases le_total 0 (t - s) with h | h
  · rw [max_eq_right h] at hp; linarith
  · rw [max_eq_left h] at hp; linarith

theorem wallet_buy {t s p : ℝ} (hp : p ≤ wallet t s) (hp0 : 0 < p) :
    wallet t (s + p) = wallet t s - p ∧ 0 ≤ wallet t (s + p) := by
  have h := buy_le hp hp0
  refine ⟨?_, wallet_nonneg _ _⟩
  unfold wallet
  rw [max_eq_right (by linarith), max_eq_right (by linarith)]
  ring

/-- A run of buys, each price within the wallet when it is paid: the spend stays within the tips. -/
theorem spent_le (t : ℝ) :
    ∀ (ps : List ℝ) (s : ℝ), 0 ≤ s → s ≤ t →
      (ps.foldl (fun (acc : ℝ × Bool) p =>
        if 0 < p ∧ p ≤ wallet t acc.1 then (acc.1 + p, acc.2) else acc) (s, true)).1 ≤ t := by
  intro ps
  induction ps with
  | nil => intro s _ hs; simpa using hs
  | cons p ps ih =>
    intro s h0 hs
    simp only [List.foldl_cons]
    split_ifs with hp
    · exact ih _ (by linarith [hp.1]) (buy_le hp.2 hp.1)
    · exact ih _ h0 hs

/-- `eventBonus` for the party: the guest's tip `t` and the same again. -/
theorem party_le {t : ℝ} (ht : 0 ≤ t) : t + max 0 t ≤ 2 * t := by
  rw [max_eq_right ht]; linarith

end

end TiffinShop
