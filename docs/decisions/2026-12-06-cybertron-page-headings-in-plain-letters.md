# Cybertron’s page writes its headings in plain letters

## Context

The five Transformers themes write every `.display` and `.title` in Cybertronian (`src/styles/extras.css`), as the Star Wars themes write theirs in Aurebesh. On most pages a heading in script sits over prose that says the same. On `/cybertron` the headings are the page’s map: the motto, The war so far, Roll out, Ground bridge, The Iacon database, The roster. Seen at 1440 × 900, all of them were glyphs nobody could read, on the one page a visitor arrives at wearing those themes ([the audit](../research/2026-12-06-cybertron-audit.md) lists it among the page’s bugs).

## Decision

On Cybertron’s page the headings are in the themes’ own label face, Orbitron (`src/styles/lazy/cybertron.css`, under `.cy-page`). The script is still a press away: Read the site in Cybertronian sets it on every word, and the translator, the database’s entries and the people not yet met keep theirs. The themes’ rule is left as it is for every other page.

## Consequences

- Every section of the page can be found by its heading.
- A visitor who rolls out as Optimus and goes to another page still meets headings in script there: the choice is this page’s, not the themes’.
- Orbitron runs wide, so the page’s `.title` is a step under `--fs-title`.

## Revisit when

- The owner wants the script back on this page, or off the other pages too: then it is the themes’ rule in `extras.css` that changes, and this one goes.
