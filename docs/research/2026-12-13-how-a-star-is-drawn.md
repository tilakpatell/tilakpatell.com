# How a star is drawn: No Man’s Sky, physically based bloom and the eye’s glare

## Question

The owner, 2026-12-13: “Improve the star’s lighting and effect as sometimes its too much and i want it more realistic like pbr and no mans sky”. So: what does a star look like to a camera, what do shipped games draw, and which of the map’s star was more than that?

## Findings

What was found, with where it was read. What is marked *inferred* is worked out here, not read.

- **No Man’s Sky.** A star’s colour is its spectral class’s: yellow (F, G), red (K, M), green (E), blue (O, B) ([System colours](https://nomanssky.fandom.com/wiki/System_colors)). The sun has a flare asset of its own, which the mods that strip bloom keep ([No Bloom Effect](https://stepmodifications.org/wiki/NoMansSky:No_Bloom_Effect)). No talk or page gave its numbers: it is a reference for the look (a clean disc, a soft glow, a small flare), not for values.
- **Bloom that keeps energy.** Jimenez (Call of Duty: Advanced Warfare, SIGGRAPH 2014): no threshold, the bloom mixed in at a few per cent, thirteen taps down ([his page](https://www.iryoku.com/next-generation-post-processing-in-call-of-duty-advanced-warfare/)); as written up, `mix(hdr, bloom, 0.04)`, 0.03 to 0.15 workable, a Karis average on the first level ([LearnOpenGL](https://learnopengl.com/Guest-Articles/2022/Phys.-Based-Bloom)). Unreal’s threshold of −1 and Unity HDRP say the same: a lens scatters all the light, so a threshold breaks conservation ([Unreal](https://dev.epicgames.com/documentation/en-us/unreal-engine/bloom-in-unreal-engine), [HDRP](https://docs.unity3d.com/Packages/com.unity.render-pipelines.high-definition@17.0/manual/Post-Processing-Bloom.html)).
- **The disc.** A 5,800 K black body in linear sRGB is (1, 0.884, 0.800): nearly white, not orange ([Charity’s table](http://www.vendian.org/mncharity/dir3/blackbody/UnstableURLs/bbr_color.html)). The sun’s limb darkening at 550 nm is 0.30 + 0.93μ − 0.23μ², the limb three tenths of the middle ([Limb darkening](https://en.wikipedia.org/wiki/Limb_darkening)).
- **The corona.** About a millionth of the photosphere’s brightness ([NASA Marshall](https://solarscience.msfc.nasa.gov/corona.shtml)). *Inferred:* at any exposure that holds the disc the corona is black; a glow seen round a star is the lens’s or the eye’s, and belongs to the bloom.
- **The eye’s glare.** Spencer and others’ point-spread function (1995), as quoted by Yoshida: 38 % of a point’s light stays in the core and the rest falls off as 1/θ³, then 1/θ² ([Yoshida 2008](https://www.cl.cam.ac.uk/~rkm38/pdfs/yoshida08bgi.pdf)). *Inferred:* round a disc 2° in radius the halo is some 0.006 of the disc at 1.5 radii and 0.0004 at 5; it falls tenfold between them and is gone by 8 to 10. A halo that can be seen while the disc is not clipped is too strong. And spikes, streaks and ghosts are a point’s picture: over a disc they sum to an even glow.
- **Exposure.** Unreal meters a histogram and adapts faster one way than the other ([Auto exposure](https://dev.epicgames.com/documentation/en-us/unreal-engine/auto-exposure-in-unreal-engine)); Elite’s players report the star dimming as it fills the view ([Frontier’s forum](https://forums.frontier.co.uk/threads/tone-mapping-let-s-make-space-dark-again-mk-3.468293/)); SpaceEngine’s is a camera’s, not an eye’s ([its developers](https://steamcommunity.com/app/314650/discussions/0/1639787494972613066)). No caps or ranges were found for any of the three.

## What the map had, against that

| the finding | the map’s home sun, before |
| --- | --- |
| limb darkening by the sun’s law | there, exactly (`sun.js`) |
| a disc nearly white at its middle | the map’s deep orange, blotched by half |
| a corona under the disc, the glow the lens’s | a corona brighter than white, a brown haze out to four radii |
| a flare for a point, none over a disc | seven sprites at full strength at any size, a streak across the whole frame |
| stopped down into a sun | to 0.85 at most |
| Jimenez’s chain | there (`lib/three/bloomChain.js`), with a veil of 0.02 and a glare over a threshold |

## What the site should take

1. The disc’s colour toward the black body’s, its blotches evened, the limb law kept.
2. The corona a thin rim well under the disc; the glow left to the bloom.
3. The flare a trace, and less of it the bigger the disc.
4. A deeper stop into a sun.

All four are in [the decision](../decisions/2026-12-13-a-star-is-lit-as-a-lens-sees-it.md). Left for later, in the light’s hand-off: the bloom’s glare without its threshold (a change to every bright thing on the map, to be judged on a real chip), and the generated stars’ and the cockpits’ suns by the same rule.
