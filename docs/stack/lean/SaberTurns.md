# `proofs/Proofs/SaberTurns.lean`

the turns and places of several opponents (`src/lib/combat/sevenFormsSquad.js`): no more hold a turn than the melee’s tokens (`holders_le`), always at least one (`tokens_pos`); the strike and waiting slots are 45° and 100/3° apart, over the 40° and 30° promised (`strike_gap`, `wait_gap`); a holder’s place lies inside its form’s start range (`place_le_start`) and a step brings its blade to the touch (`place_reaches`), for every form’s reach up to Ataru’s 1.15 with the site’s numbers (`site_reaches`).
