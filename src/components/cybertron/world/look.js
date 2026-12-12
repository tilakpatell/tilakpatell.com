// The Cybertron backdrop's look (components/worlds/looks.js): scanned. The
// statues, the Hall and the citadel under the house look and tone mapper
// (houseOn; the ACES line before it never drew a frame, and is gone), the
// city's own shaders and fog left as they are. The bloom at the house's
// threshold of 1, so a sunlit tower by day doesn't glow: the city's lights
// (the palettes' windows, strips, traffic, blinkers, beacon and edges) were
// tuned to glow from 0.92 and are lifted a tenth to clear it
// (CybertronBackdrop3D.js, LIT); each palette still sets the strength.

export const LOOK = {
  art: 'scanned',
  tone: 'house',
  bloom: { threshold: 1, strength: 0.6, radius: 0.55 },
  why: {
    bloom: 'the house threshold of 1; the city’s lights (the palettes’ windows, strips, traffic, blinkers, beacon and edges) are lifted a tenth over what they were tuned to under 0.92 to clear it, and each palette sets the strength',
  },
};
