# Planet entry, remaining visual checks

The [entry and launch](../../landed/universe-flight/2026-12-15-the-entry-is-filmed-and-the-destroyer-goes-down.md) use the map's descending hull and the flight's own Star Destroyer and fighter models. Compare the ventral bay's lighting with the walkable hangar on Low and Ultra. Record the complete approach, cloud pass, hold, launch and both landings on a hardware GPU. Check the climb against the descent on both an airless moon and a world with thick air.

Seen in software frames on 2026-12-15 and not yet put right:

- A place’s prompt (“E Survey · …”) still shows under the held site shot; nothing is offered while the dive is held.
- The settled Star Destroyer’s shade on the ground is a shaped patch (`arrive/keelShade.js`), because a hosted ground takes no shadow map. It wants the real shadow.
- The planet flight’s own arrival and climb (`arrive/`) draw neither the plasma shell nor the cloud volume the map’s dive draws (`reentry.js`).

The proof is a sheet from the owner’s desktop, not from a software renderer: `OUT=lab/films node scripts/descent-film.mjs --4k` for the standard descent, and again with `--ship destroyer --capital hover` and `--ship destroyer --capital setdown`. It passes when the script exits 0 (3,840 × 2,160, all three shots, a first draw, the arrival asked for, no loading card), the hull is lit by the star and the sky alone, the cloud is a volume with no card or band, and no frame of the hold shows a prompt.
