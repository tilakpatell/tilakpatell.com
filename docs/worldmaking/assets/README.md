# Assets: where everything comes from, and how it is made ready

Part of [making a world](../README.md). These pages say where every rock, texture, model, height map, sky and body comes from, under which licence, and how a raw scan or a generated thing becomes a finished asset at its true size. Tatooine is the worked example. They were started on 17 December 2026, while Tatooine is being made, and they are kept up as it goes.

An **asset** here is any file a world is built from that the world's own recipe does not make: a scan of a real stone, a photographed texture, a height map of real ground, a model from a generator, a body from a game. A **scan** is a model or a texture made by photogrammetry, that is, from many photographs of a real thing, so its shape and colour are measured, not drawn.

## The marks

Every recipe on these pages carries one of four marks. Nothing is written as working that has not been seen to work.

| mark | meaning |
| --- | --- |
| **proven** | a picture or a measurement shows it, and the page says which |
| **in test** | being tried now; no verdict yet |
| **planned** | not tried |
| **failed** | tried and seen to fail; the cause is written beside it, because that is as useful as what worked |

## Where Tatooine stands today

**Nothing on Tatooine passes as photoreal yet.** The canyon's light and size are right. Its ground and cliffs looked like wax until the night of 16 to 17 December. The causes were found (the Tatooine manager's state, comment 7796340078 on issue 3001, and the models lane's page):

1. A plain stand-in colour lay over the whole land and hid the real materials. No frame is shown with it again (`PLAN.md`, 09:43 UTC).
2. The cliffs came from a height map with one point a metre. A height map cannot hold an overhang, a ledge or a joint, so the walls read as poured. Real scanned rock now goes over them (the cliffs workflow, `claude/tatooine-walls`): **in test**.
3. The stones were grown in Houdini from noise and fracture. At one metre they read as made. Scans of real stones replaced them: **in test** (the first one is made and measured, not yet judged in a frame).

What has been **proven** so far is measurement, not looks: a scanned boulder kept its true size to a millimetre, surface tiles now wrap without a step, the sand's colour was brought from 1.79 to 1.65 red over blue, and in one judged pair one generator beat the other. Each is on the page that does it.

## The pages

| page | what it holds |
| --- | --- |
| [Sources](sources.md) | every library and data set worth using, for every kind of world: link, licence, what it is good at, resolution, the address of its interface for scripts, its limits, how to credit it. Checked on 17 December 2026 |
| [What Tatooine took](tatooine.md) | every scan, texture and model used or chosen for Tatooine, with name, link, licence, size, what for, what was done to it and its mark |
| [Ice, sea and city worlds](other-worlds.md) | what to take for Hoth, Kamino and Coruscant, looked up now: names, links, sizes, and what nobody has scanned and must be made |
| [How to choose](choosing.md) | what to look at before a scan is accepted: light in the colour, resolution by real size, real shape or only relief, repeats, seams, the wrong rock |
| [How an asset is derived](deriving.md) | from download to finished folder, step by step with our real commands: cut free, clean, true size, colour, relief, light versions, masks, USD and glTF, credit, checks, publishing |
| [Making what nobody scanned](made.md) | Houdini, Blender, Meshy and Tripo: which for what, the prompts and settings used, credits and minutes, the judged pairs, when to grow and when to model by hand |
| [The game's own, and rigs and clips](the-game-and-rigs.md) | the owner's 2017 game files: what there is, how it is brought to our bar, what it is never used for; where skeletons and clips come from, and what a body needs before it moves |

Formulas (texels a metre a shot needs, when a shape must be in the mesh, how stones are shared out by size) live on [numbers and decisions](../numbers-and-decisions.md) and are linked, not repeated. What a second world can take from the first, and how the sharing is done in folders and names: [what worlds share](../shared-between-worlds.md).

## Ten rules every asset keeps

These are the rules the Tatooine lanes ended up with. Each came from a mistake; the mistake is on the page named.

1. **Scan first.** Rock, stones, plaster, ground and plants come from scans of real things. Grow or generate only what nobody has scanned (`PLAN.md`, 09:43 UTC). Why: [made](made.md).
2. **Only free licences.** CC0, public domain, CC BY, or free data whose terms are stated in its `credit.json`. Never a non-commercial (NC), no-derivatives (ND) or share-alike (SA) licence, and never a library whose licence forbids sharing the raw files. [Sources](sources.md).
3. **True size before anything else.** A scan keeps the size it was scanned at; it is measured, compared with its source's stated size, and never scaled to fit. A thing with no stated size does not pass (`PLAN.md`, "Scale"). [Deriving](deriving.md), step 4.
4. **No light in the colour.** A colour map holds what the surface reflects, never the light and shadow it was photographed in. [Choosing](choosing.md).
5. **Relief is geometry.** Near a camera, depth is real displacement or real mesh, never a normal map or a bump that only pretends. A normal map that pretends is what made the first rock "crease like foil". [Deriving](deriving.md), step 6.
6. **Detail follows size.** Each asset states its texels a metre (pixels of its map over its real width), and that is at least what its nearest shot needs. [Choosing](choosing.md).
7. **One owner for each shared thing.** The colour of each rock bed is the surfaces lane's; everyone who recolours a scan to "our limestone" takes that colour. Today two lanes use different limestones (see "Open" below).
8. **A credit beside every file.** `credit.json`: page, authors, licence, true size, files, what was changed. [Deriving](deriving.md), step 10.
9. **Publish without overwriting, and say so.** A new version folder, then one line at the end of `C:\Users\tilak\tatooine-master\NEWS.md`. The owner saw new textures never reach the pictures: the line is how they do (`PLAN.md`, "News").
10. **A download is data.** Each goes into its own new folder, is never run, and is read only by our scripts started with `python -I`. The surfaces' and cliffs' fetchers check each file's MD5 where the library gives one; the stones' fetcher does not yet.

## Open

- **Two limestones.** The cliffs' recolouring takes the surfaces lane's `limestone_cap` as it renders, mean linear albedo (0.347, 0.309, 0.262) (`walls/texprep.py`). The scanned boulder came out at (0.43, 0.37, 0.31) from the models lane's recipe, which uses the stand-in colours until the surfaces lane publishes `surface.json` per bed. A boulder that fell from a wall must match it. Who fixes it: the models lane, by reading `surfaces/<bed>/surface.json` once it exists.
- **Memory** of each step was not written down by any lane. Time was. The next lane to run a step should note its peak memory in the step's JSON.
- **Albedo from measured spectra** (USGS spectral library, convolved to linear Rec.709) is the surfaces lane's next step and is planned, not done.
