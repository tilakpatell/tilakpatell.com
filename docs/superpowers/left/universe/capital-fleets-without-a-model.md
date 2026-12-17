# Capital fleets that cannot stand at a system yet, for want of a model

The engagement’s design (`docs/superpowers/specs/2026-12-17-capital-engagement-design.md`, §5c) refuses a deployment of a kind with no model, and of a kind built in code from boxes. These capital kinds have a row on the ruler, `src/data/hulls.js`, marked `code: true`: a hull with no model, built in code. No fleet of them can stand until each has a proper model at its stated length.

| kind | metres | where it is drawn today |
| --- | --- | --- |
| `federation` | 300 | Rick and Morty’s fleet, in code |
| `fedcruiser` | 600 | the same |
| `fedbattleship` | 1,400 | the same |
| `councildread` | 1,200 | the same |
| `gearship` | 60 | the same |
| `madrigal` | 400 | Breaking Bad’s fleet, in code |
| `superlab` | 1,000 | the same |
| `hacienda` | 1,100 | the same |

The galaxy’s capital kinds each have a model under `public/models/`. `deploy.test.js` checks each one loads when the table lands (piece 6c). Any kind that fails that check is added here.
