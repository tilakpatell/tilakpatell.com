# `proofs/Proofs/TiffinShop.lean`

the Tiffin House’s shelf (`src/components/dickansh/tiffin/shop.js`) and the party’s tip (`events.js`). The wallet is never below nought (`wallet_nonneg`); a thing bought within the wallet never takes the spend past the tips taken (`buy_le`) and leaves the wallet less its price (`wallet_buy`); any run of buys, each within the wallet when paid, keeps the spend within the tips (`spent_le`); the party’s guest tips at most twice over (`party_le`).
