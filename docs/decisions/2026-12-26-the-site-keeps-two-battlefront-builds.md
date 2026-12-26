# The site keeps two Battlefront builds, and the deploy deletes the rest

## Context

Adoption recorded every build it replaced in `play.json`'s `retainedBuilds` and expired none ([an open engine build stays consistent across deployment](2026-10-29-bf2-deploy-continuity.md)), and a staged build that was passed by stayed too. Each is a whole copy in the private bucket, 54 GB for one of December. By 26 December there were 43: 1,028 of the bucket's 1,421 GB. In 30 days of sampled requests no browser opened one after the build that replaced it was live, so 41 were deleted by hand (919.6 GB; `r1085-2fbfc79d` and `r1084-c600739c` stayed). The owner asked for old builds to be removed on their own from then on, to save the storage.

## Decision

Adoption keeps the live build and the one it replaced. The builds before that, and the staged ones of the adopted round or an earlier one (`r1085-…` and below), go to `play.json`'s `retiredBuilds`. The deploy that carries that config deletes their folders, `sites/<build>/`, as its last step, once the new Worker has answered warm (`scripts/bf2web-retire.mjs`).

It deletes only what `retiredBuilds` names. A build in the bucket that `play.json` does not name (one going up, one not adopted yet) is left alone; so is a retired one that a served build still reads its rulebooks or export from, and one written to in the last day, which may be going up again under its old name.

## Consequences

- The builds hold at about two copies, 109 GB, plus whatever is staged for a later round.
- A rollback goes back one build. An older one is built again from its commit in `bf2-web`: R2 has no undo.
- A page left open through two adoptions gets the 410 that asks it to reload.
- A deletion that fails leaves the deploy green with a warning; the names stay listed (the last twelve) and the next deploy asks again.
- A staged build whose name says no round, `main-…` or `hoth-…`, is never let go on its own.

The same day the texture library lost two copies of itself: `library/dds/` whole, and in `library/web/native/` the 15,555 files that have a portable version. Both hold the bytes of `library/native/`, which stays, in other containers; `library/tool/` makes them again (`library/README.md`, “Rebuilding”). The other 1,956 files of `web/native/` stay: the portable tier has no file of its own for those textures.

## Revisit when

A rollback of more than one build is wanted, or builds share their unchanged files instead of each holding a copy.
