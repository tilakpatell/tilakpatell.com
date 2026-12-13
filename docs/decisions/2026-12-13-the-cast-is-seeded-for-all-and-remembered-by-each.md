# Who a person is comes from the universe’s seed; what happened between you is kept in your own browser

## Context

The living cast ([the design](../superpowers/specs/2026-12-13-the-living-cast-design.md)) gives the universe’s people an identity and a memory that outlast a visit, and the owner asked that how it relates to multiplayer be written down (13 December 2026).

The site has no server of its own. A room is signed, short-lived messages over public Nostr relays ([the page](../stack/multiplayer-nostr.md)); each pilot is the authority over their own ship and over the hunters sent after them, whose `pack` message others only draw; named characters, traffic and creatures are not sent at all, each browser running its own from seeds the pilots share (`src/components/universe/online/protocol.js`). The one durable shared store, Supabase, holds the planet flight’s builds and nothing else ([the decision](2026-10-09-supabase-for-durable-shared-state.md)). A pocket universe is the same for every visitor because it is made from its word (`src/components/expanse/pocket.js`).

Three ways were open: a shared cast on a server (an authority the site does not have, and a cost on every visit); one pilot hosting the cast for a room (a host who leaves takes everyone’s history with them, and most flying is alone); or identity from the seed with memory kept by each pilot.

## Decision

A person’s identity (name, people, role, temper, strengths, weakness, the look they start with) is derived from the universe’s seed and is the same for every pilot. What has happened between a pilot and that person (the ledger: meetings, marks, grudges, whether they live) is saved in that pilot’s browser, a universe at a time, and is no authority over anyone else.

## Consequences

- Two pilots in one universe can talk about the same named enemy, and a pocket universe’s cast is its own.
- A pilot’s nemesis is theirs. A mate sees it as its owner does only through the owner’s `pack` message, which gains the person’s id and marks; an older build ignores the field.
- A hit by a mate on a pilot’s hunter is believed by today’s rules; the ending is written to the owner’s ledger and, as a lesser entry, to the mate’s.
- Sharing a story between party mates is an expansion pack, opt-in and later: ledger events have ids and are only ever added, so two ledgers merge as a capped union, and nothing is taken away from anyone by a message.
- A ledger can be edited or cleared by its owner; it protects nothing. Every message about a person passes the gates every other does (rate, presence, shape) and can change only what is drawn.
- Clearing site data loses the cast’s memory, as it loses every other save.

## Revisit when

The site gains a server with authority over rooms; the owner wants one cast shared by everyone in a universe (a durable table, as the builds have); or relays stop carrying the `pack` message at the size the extra field makes it.
