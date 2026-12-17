# A world visited is asked for in full

## Context

The owner, 2026-12-16, on Astra's worlds: "we preset and bake the worlds when a person goes there the first time and it's in depth" (#3001, 7776807848). A world's bake is one canonical chain of levels, the same bytes in a browser and on the desktop (#3001, 7777591243): a visitor's browser can bake the first levels in seconds, but the deepest levels take the desktop minutes. Worlds the site sends visitors to are baked ahead; any other address had no way to reach the desktop, because the site is static files with no code of its own but for audio and the play site. Asked whether the site may have one Worker path that only records which worlds people visit, the owner answered: "Allow bake ask path".

## Decision

`/bake/ask` (`cloudflare/bakeAsk.js`), on the Worker the site already runs. A page on the site posts a world's address there when a visitor arrives at a world with no full bake; the Worker writes one small object a world under `astra/bake-asks/` in the private bucket it already holds (`PLAY`), once. The desktop's bake job lists them (`scripts/bake-asks.mjs`), bakes each world from its address alone, puts its levels on the public bucket, and clears the ask. Nothing a visitor sends is ever served or trusted: the bake is computed again from the address.

## Consequences

- One Worker request a visit to such a world, counted against the free plan's 100,000 a day; a world asked for again is a read, not a write.
- Only the site's own pages may ask (the browser's `Sec-Fetch-Site`), only a world's address, under 256 bytes: the path cannot be used to store anything else.
- The asks share the play site's private bucket under their own prefix rather than a bucket of their own, so the deploy needs nothing new made first. A bucket of their own is a binding and a line in `wrangler.jsonc` when one is made.
- Nobody calls it yet: the page's call lands with the in-browser bake (the baked-geology lane), and the desktop's job with the first served worlds.

## Revisit when

The asks pass the free plan's daily requests, or something other than a world's address needs to be asked for.
