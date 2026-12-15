# Astra’s source is vendored at a pin, with one patch

## Context

The route chosen on 2026-12-14 is that Astra’s own renderer draws a generated planet and the site plays on it (the owner on the route: “Whatever looks visually best”; on the comparison: “Astras looks better fro sure”). The first step (#2540) proved that Astra’s orbit and ground programs draw on a renderer a host made, with 14 changed lines of Astra’s `render.js`, by copying a checkout of Astra beside the site each time it ran. A build, a test or a visitor cannot depend on a second repository being checked out next to this one.

## Decision

Astra’s `src/` is copied into `vendor/astra/src` at one commit, byte for byte, with the one host patch on it (`vendor/astra/host.patch`). `vendor/astra/MANIFEST.json` names the commit and holds the size and SHA-256 of every file as Astra has it and of each patched file as it stands. `scripts/astra-vendor.mjs` makes the copy, re-pins it and checks it; the check runs in `npm test`.

## Consequences

- The hosted view builds from this repository alone. `scripts/astra-hosted-orbit.mjs` no longer copies or patches a checkout; it still takes Astra’s pictures from one.
- The copy cannot drift unseen: a hand edit, a missing or extra file, or a patch that hides more than its 14 lines fails the check.
- Astra moves forward in its own repository. What the site draws changes only when someone re-pins, and a re-pin that the patch does not fit stops before it writes.
- 1.4 MB of source that is not the site’s style sits in the repository, unlinted.
- A parity measure against Astra ([#2544](https://github.com/tilakpatell/tilakpatell.com/pull/2544)’s `scripts/astra-parity.mjs`) has one commit to be measured against: the manifest’s.

## Revisit when

Astra is published as a package, or the host patch is taken into Astra itself (then the copy is Astra’s bytes alone and the patch goes).
