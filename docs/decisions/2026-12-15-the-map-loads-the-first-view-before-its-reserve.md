# The map loads its first view before its reserve

## Context

At 9 Mbit/s on a tablet set to High, the first 4K station maps started 46 s
into the visit. The 45 s wait in `startAhead` ran out with the props and four
TIEs still coming. The entrance to the galaxy had also asked for three 2K
copies of the stations’ plating, another 6,329 KiB. The tablet drew fewer
stars round the gate, so the gate had assumed Mid detail.

The 14 station maps at 4K total 77,877,060 bytes. Even with the line to
themselves they take 69.2 s at 9 Mbit/s. Waiting for the whole set to
finish before reporting progress could still cost a timeout on a tablet
that reached this stage early.

## Decision

Keep the first view at the chosen detail, share the gate’s plating with
the stations and start the sky, decoders and hull sets first. Renew the
map’s 45 s stall timer when a foreground job settles or new station bytes
arrive. Send for the TIE Striker and Defender while the graphics chip
prepares the scene. Neither flies in the opening traffic.

## Consequences

A slow line making progress can hold the loader for longer than 45 s.
A stall still logs the missing jobs and releases the wait. The bar counts
each foreground job. Within the hull job, each map reports the fraction
of its bytes received, with one share left for decoding and fitting.
Only the 14 files at this detail level count. A retry must pass the old
byte count to move the bar. The observer stops when the hull job settles,
the wait times out or the map reports it has closed. A visitor who leaves
during the wait starts no reserve downloads.

The reserve ships are copied and fitted in separate turns. The Defender’s
87,000 vertices are measured 2,048 at a time, with the same transforms and
precise bounds. Each ship waits for its shaders, prepared one material at
a time, before it can fly. A single upload can still take longer than the
spare time on a particular chip.

## Revisit when

Recheck the reserve when the starting traffic changes, or if a hardware
trace shows a frame held by one material’s upload. Use
`scripts/reveal-check.mjs` on a cold tablet connection.
