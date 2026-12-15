# A world’s shine is its disc, not its page colour

On 2026-12-15, `claude/planetshine` traced the flat navy in a ship’s shade on the universe map (cause 3 of the Star Destroyer’s hull audit; the hull’s shaded pixels measured a saturation of 0.25 to 0.37). The probe’s rule was already physical: a world’s lit side as the star’s light off it, by its phase, its size in the sky and its albedo (`planetSH`). The albedo was the fault: `spaceLight.js` took each world’s `palette.base`, the colour its page is drawn in. Earth-616’s page blue is 0.026, 0.223, 0.644 in linear light, a saturation of 0.96, a blue no planet is seen whole.

`discAlbedo` (`src/lib/three/light/spaceSH.js`, tested) keeps the palette’s lightness to the last place and a fifth of its hue: a world seen whole is whitened by its air, cloud and haze. For every ship and every world, in the probe and in the traced reflection alike.

| page colour | as it was (linear), saturation | its disc, saturation |
| --- | --- | --- |
| `#2d82d2` | 0.026, 0.223, 0.644 · 0.96 | 0.175, 0.214, 0.298 · 0.41 |
| `#1a2440` | 0.010, 0.018, 0.051 · 0.80 | 0.017, 0.018, 0.025 · 0.33 |
| `#e07a1f` | 0.745, 0.195, 0.014 · 0.98 | 0.388, 0.278, 0.242 · 0.38 |
| `#5f7a3a` | 0.114, 0.195, 0.042 · 0.78 | 0.156, 0.172, 0.142 · 0.18 |
| `#e9e4d8` | 0.815, 0.776, 0.687 · 0.16 | 0.785, 0.777, 0.759 · 0.03 |

The light’s luma is unchanged, so no shade is brighter or darker; only its hue moves. Not shown: a picture. Three other ships before and after, beside the home world, are owed from the owner’s chip.
