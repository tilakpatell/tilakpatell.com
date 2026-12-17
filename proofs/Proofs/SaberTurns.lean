module

public import Mathlib

/-!
# Opponents take turns, and stand where their strikes reach

`src/lib/combat/sevenFormsSquad.js`: a squad grants turns while fewer than `tokens` hold one, so
no more than `tokens` hold a turn at once (`holders_le`), and however few the level asks for,
at least one may (`tokens_pos`: `meleeTokens` is `max 1 ⌊t / 2⌋`). Those striking stand on
slots 45° apart and those waiting on slots 100/3° apart, more than the 40° and 30° the design
promises (`strike_gap`, `wait_gap`). A holder stands at `0.9 · R · r` for a start range `R` and
a form's reach `r`, inside its start range (`place_le_start`), and with a step of at most
`s` reaches the blade's touch `T · k · r` whenever `(0.9 · R - T · k) · r ≤ s`
(`place_reaches`); the site's numbers (R 2.4, T 1.5, k 0.95, s 1.2) hold it for every reach up
to 1.15, Ataru's, the longest (`site_reaches`).
-/

namespace SaberTurns

public section

/-- Granting a turn only while fewer than `tokens` hold one keeps the holders at `tokens` or
fewer: a grant from `h < tokens` gives `h + 1 ≤ tokens`. -/
theorem holders_le {h tokens : ℕ} (hlt : h < tokens) : h + 1 ≤ tokens := hlt

theorem tokens_pos (t : ℕ) : 1 ≤ max 1 (t / 2) := le_max_left _ _

theorem strike_gap : (40 : ℝ) ≤ 45 := by norm_num

theorem wait_gap : (30 : ℝ) ≤ 100 / 3 := by norm_num

theorem place_le_start {R r : ℝ} (hR : 0 ≤ R) (hr : 0 ≤ r) : 0.9 * R * r ≤ R * r := by
  have : 0 ≤ R * r := mul_nonneg hR hr
  nlinarith

theorem place_reaches {R T k r s : ℝ} (h : (0.9 * R - T * k) * r ≤ s) :
    0.9 * R * r - s ≤ T * k * r := by
  nlinarith

theorem site_reaches {r : ℝ} (hr0 : 0 ≤ r) (hr : r ≤ 1.15) :
    0.9 * 2.4 * r - 1.2 ≤ 1.5 * 0.95 * r := by
  nlinarith

end

end SaberTurns
