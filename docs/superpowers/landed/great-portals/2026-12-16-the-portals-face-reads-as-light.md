# The portals' face reads as light

**The Rick portals' face reads as light, not as a sticker** (2026-12-16, `claude/portal-light`). The owner: "fix hues for portal and stuff." On the deep-space sheet the Curve Rift was a flat, saturated green spiral with a hard bright rim round it. The face's design is unchanged. Only its light changed, in `src/lib/three/rickPortal.js`'s `RICK_PORTAL_LIGHT`, which the map's portals, the Rift and the crossing all wear:

- **A green that is light.** `warm` (0.13, 1.0, 0.09) is now (0.24, 0.95, 0.2), `hot` (0.72, 1.0, 0.42) is (0.85, 1.0, 0.7) and `cool` is (0.02, 0.11, 0.035). The gas falls off through its colour and whitens toward the core, where before it was one primary at every level. The glow from further down is wider and hotter (`exp(-d * d / 0.1) * 1.1`, mixed toward `hot`).
- **No bright outline.** The lip's threads are 1.2 where they were 3.0, and twice as wide (0.07). The close fall outside the lip is slower and dimmer (`exp(-out_ * 5.0) * 0.55`, where it was 11 and 1.0), with a softer tail.
- **Kept:** the lip's own lines (`rickPortal.test.js`'s `LIP`, where a ship meets the face) and the ceiling the gas is eased under.
- **Seen:** in software GL at 1920x1080 on `scripts/preview/portal-light.html` (new: the face on black at four sizes through the ACES lens, beside a dull rock lit by its colour), old and new at the same four sizes. Still to fix: at a middling size the soft lip reads as a dull grey-green band, and a line remains where the pinned `inside` step is. Not yet seen in the map, the Curve or a crossing, nor on a graphics chip.

Tests: `rickPortal.test.js` (the threads' gain is held under the ceiling at its new number), `sectorPortals` and `hyperspace3d`: 227 pass.
