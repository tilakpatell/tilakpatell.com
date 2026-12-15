# A star is Astra’s point, and the whole catalogue is drawn

## Context

The owner asked why the Universe’s sky does not replicate Astra, his other repository (`tilakpatell/astra-universe`). Read side by side on 2026-12-14, four things differed. The site’s shared star (`lib/three/starLook.js`) wavered by 13% in light and 7% in hue, wore a halo and a cross of spikes when bright, and was never under three pixels; Astra’s (`src/render.js`) is `exp(-25 r²) + 0.13 exp(-5.5 r²)` on a sprite of `max(1, uPixel · r · 2.4)`, steady. The HYG catalogue’s quad was `max(5, …)` pixels and drew to a flux of .045; Astra draws to an amplitude of .021. Astra draws all 109,400 HYG stars on every machine; the site loaded the catalogue on High and Ultra alone and cut High to 15,167. Astra samples the 8192 survey; the site gave it to Ultra with 8 GB alone, the 4096 file to High and a five-step model to Mid.

## Decision

A star in a vacuum is a steady point. `starLook.js` draws Astra’s two Gaussians and nothing else (`STAR_PROFILE`), `SHIMMER` is 0, and the catalogue’s stars draw by the same profile to Astra’s floor. A core narrower than `STAR_WIDTH` (0.75 of a pixel, e-folding) is drawn that wide and dimmed by the share of it the true core covers, so its summed light is the same wherever in a pixel it lies; only the quad has a floor, to hold that core. The catalogue is drawn whole from Mid up and as the magnitude 7 cut on Low. The map’s sky takes the 8192 survey and the 16K strip on High and Ultra and the 4096 survey on Mid (`surveyPlan`), and at home the survey leads the model.

## Consequences

- Stars are smaller and fainter than they were: the site had kept a sub-pixel star at its full peak over a core three times too wide, about ten times its true light. The one the nose is on still beats; that is an aim cue.
- `STAR_WIDTH` 0.75 is narrower than the 0.98 the catalogue had. Summed over the pixel grid an unresolved star’s light now moves by up to 3% as it crosses a pixel (0.06% before), which is not seen; Astra’s own third-of-a-pixel core moves by far more.
- High holds about 420 MB of survey textures with their mips where it held 285 MB. A browser that reports under 8 GB keeps the 4096 all-sky map; one that reports nothing (Safari) is given the 8192.
- Mid downloads 2.2 MB of survey and 3.1 MB of catalogue it did not, after the first sky. Low downloads 0.5 MB.
- `farStars.js` and the node twin `starLookNodes.js` read `SHIMMER`, so they hold still too, but still carry their own halo and spike sums.
- A landing’s sky (`expanse/flight`) keeps `canSurvey` and its own tiers; its `surveyLight` now lets the survey lead (0.25 of the model beneath 1.10 of the survey, where it was 0.65 and 0.70).

## Revisit when

A real chip shows a faint star crawling or the sky too thin: `STAR_WIDTH` and `STAR_SPRITE` are the two numbers. A Mid device runs short of memory with the survey. The node twin of the star look is brought to this profile.
