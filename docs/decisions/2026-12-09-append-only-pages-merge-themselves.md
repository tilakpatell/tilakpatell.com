# The pages that only grow merge themselves: `merge=union` for the records, the evidence, the decisions’ index and the proofs’ imports

## Context

On 2026-12-09 about fifteen pull requests from a dozen sessions were open at once, and nearly every conflict between them was in a page, not in code. Test-merging each open branch into `main` that evening (`git merge-tree --write-tree --name-only`) found the same files again and again: `docs/superpowers/landed/worlds.md`, `docs/superpowers/evidence/<lane>/README.md`, `docs/decisions/README.md` and `proofs/Proofs.lean`, beside the map’s parts and the hand-offs. Each conflict cost a session a hand resolve, and each pull request that one landing turned conflicting cost another CI run, so the pull requests had to land one at a time. The owner, asked whether the pages that only grow should merge themselves: “Yes this would be great”.

Those four kinds of file are added to and not rewritten. Since 2026-12-01 `Proofs.lean` had 22 lines added and none taken out, `decisions/README.md` 646 and 3, the two busiest evidence READMEs 195 and 7. Two branches that each add an entry at the same place conflict only because git cannot tell which goes first, and for these files either order is right (the docs gate checks dates, and same-day entries may stand either way).

## Decision

`.gitattributes` marks the four with git’s built-in `merge=union` driver: where both sides changed the same lines, the merge keeps both sides’ lines, ours then theirs, and reports no conflict. The living pages stay out (the hand-offs, the map’s parts, the stack pages): their lines are edited, and keeping both sides of an edited line would leave it twice.

## Consequences

- Merging `main` into a branch no longer stops on the records, the evidence, the decisions’ index or the proofs’ imports. Tried on the evening’s branches, #1853 went from three conflicting files to two and #1862 from three to one, and the merged record read right, one entry added.
- It works where git merges on a machine: a session’s `git merge origin/main`, `git merge-tree`. GitHub’s merge button does not apply merge drivers, so a pull request GitHub calls conflicting still gets `main` merged into it locally, which now settles these files by itself.
- A branch cut before the file arrived merges `main` once without it, because git reads the attributes of the checkout it merges into. `docs/SESSION.md` gives the one line that lends it the new file for that first merge.
- A union never notices a line both sides added: two branches adding the same import leave it twice, and a hunk where one side edited a line the other added beside keeps both versions. Read the merged diff of these files before pushing, as for any merge.

## Revisit when

GitHub applies merge drivers to pull requests; or a page in the list starts being rewritten rather than added to; or the records move to one file an entry, which would end their conflicts another way.
