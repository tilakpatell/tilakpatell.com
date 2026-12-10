# A ship’s money is a word over the one credit

## Context

The owner asked that each franchise’s own money be shown, by the ship you fly (2026-12-09, the docks hand-off’s lane 4: “Each franchise own money is shown based on the ship”). The site has one balance, the universe’s wallet (`src/components/universe/economy.js`), and the Rick and Morty worlds already show it as Schmeckles, a Schmeckle being a credit ([the decision](2026-12-09-schmeckles-on-the-sites-wallet.md)). Every sum on the universe map, in the hangar and on the flight HUD was written with the universe’s own mark, `¢`.

Two ways were weighed:

- **A rate a money.** Prices converted at a rate per franchise (a Schmeckle worth so many credits). Neither show gives one: the Rick and Morty research found no exchange rate on screen (“Any conversion table is ours and must be labelled as invented”), and Star Wars’ only rates are between Hutt coins and credits, not between franchises. A sum converted and rounded is not the sum charged.
- **A word over the one credit.** The same whole credits, named and marked as the ship’s crew would: what the purse already does for Schmeckles.

## Decision

A word over the one credit, with no rate. `src/lib/money.js` names each ship’s money: the space cruiser’s Schmeckles (the site’s Rick and Morty money: one family, one word, so not the flurbos of the show’s arcade as well), the X-wing’s and the Falcon’s Imperial credits (what a Rebel pilot and a smuggler carried from *Rogue One* to *Return of the Jedi*, the Star Wars research’s section 2.3), the RV’s dollars (Walt and Jesse’s), and with no ship the universe’s credits (`¢`). The universe map says which ship is yours; every sum in the map, the hangar and the flight HUD is written through `priced` or `said`, and no other file there writes a mark (a sweep test).

## Consequences

- A sum shown is the sum charged, whatever the ship; changing ships changes the words and nothing else.
- A world’s earn note is in the ship’s money while the map is open and in credits otherwise.
- The Rick and Morty worlds keep their own purse (`rickmorty/adventure/purse.js`), saying Schmeckles as the cruiser does.

## Revisit when

- The owner wants a rate between the monies, or a money of a place (Hutt wupiupi at a Tatooine port) rather than of a ship.
- The owner’s own currency reaches `main`.
