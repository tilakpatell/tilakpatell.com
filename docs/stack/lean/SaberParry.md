# `proofs/Proofs/SaberParry.lean`

the parry window (`src/lib/combat/sevenForms.js`’s `parryWindow` and `raiseGuard`): never under the floor times the difficulty’s scale (`window_ge`), never over the widest form’s (`window_le`); two windows that open start at least the rearm apart, so with every window shorter than the rearm they never touch and a mashed guard cannot cover a strike (`windows_apart`); the site’s widest, Makashi’s at easy (0.495 s), is under its 0.5 s rearm (`widest_under_rearm`).
