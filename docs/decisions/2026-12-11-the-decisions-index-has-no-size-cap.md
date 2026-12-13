# The decisions’ index has no size cap

## Context

A living page fits one read, 64,000 bytes ([the decision](2026-12-08-a-page-is-64000-bytes.md)), and `doc-size` (`scripts/health/doc-size.mjs`) counted the decisions’ index, `docs/decisions/README.md`, among the living pages. The index is different from the others: it only grows, a row a decision, and merges itself as a page that only grows ([the decision](2026-12-09-append-only-pages-merge-themselves.md)). A cap on a page that only grows is a date it fails on.

On 2026-12-11 the index stood at 63,950 bytes, 50 under the cap, so any new decision’s row failed `docs/docs.test.js`. A session tuning the Universe sky dropped its decision entry for that reason, and seven sessions were working in parallel that day, each liable to need a row. Splitting the index would have changed the docs gate every session depends on. The owner, the same day: “Why is the decisions index with a cap just get rid of it”.

## Decision

`doc-size` leaves the decisions’ index out, as it leaves out the records of what landed. Every other check on the index stays: its rows in date order, each entry’s four sections and its row (`scripts/docs-tree.mjs`), and its paths (`doc-paths`).

## Consequences

A decision always gets its row, however many sessions write one on the same day. The index is no longer read whole in one read once it passes 64,000 bytes. A session finds the decision it wants by searching the index, as it already does the records of what landed. The other living pages keep the cap.

## Revisit when

Sessions are found reading the index whole and taking a partial read for all of it, or the index grows past what a search returns usefully.
