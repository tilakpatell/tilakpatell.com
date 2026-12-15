# `proofs/Proofs/Quiz.lean`

the picture hall’s quiz in Dickansh’s world (`src/components/dickansh/quiz.js`’s `points`). A right answer, `floor + (top − floor)(1 − t / limit)` with its time held to `[0, limit]`, is `top` at once and `floor` on the bell (`pts_zero`, `pts_limit`), lies between them whenever it comes (`pts_bounds`), never scores more for coming later (`pts_anti`) and beats a wrong one’s nought (`pts_beats_wrong`); `Math.round` as `⌊x + 1/2⌋` keeps both, with whole marks (`round_mono`, `round_bounds`).
