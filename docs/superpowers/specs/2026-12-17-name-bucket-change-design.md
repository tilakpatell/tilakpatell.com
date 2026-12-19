# Name bucket change

**Asked.** The owner, 17 December, to the cloud session `session_01HwRixThPvHU5y6B2kA2DTw`:
- “rename the bucket names and folders to assets files etc and generic names”;
- then: “Don't rename them then and instead copy anything related to textures and models for characters ships etc to the private bucket named assets and name it ships and so bf2 asset bucket can be seperate”;
- “Also textures and stuff and maps basically anything like that move it”;
- “Make sure u don't break the site or asset calls etc really audit it after u change it”.

**The decision.** Nothing is renamed: the game's bucket `bf2017-assets` stays as it is, and so does every key the site and the scripts read. Its web-ready models, textures, maps and the rest are copied into a new private bucket, `assets`, sorted by what each thing is, with the names free of `bf2` and `2017`.

## The buckets, measured 17 December

| bucket | reach | what | files | size |
| --- | --- | --- | --- | --- |
| `tilak-assets` | public, `assets.tilakpatell.com` | the site's heavy files: 50,380 hash folders, plus `astra/`, `astra-plants/`, `astra-rocks/`, `audit/`, `bake-input/`, `evidence/`, `packs/`, `station-kit/`, `tatooine-master/`, `tatooine-people/` | — | about 13.5 GB |
| `bf2017-assets` | private; the Worker's `PLAY` binding and the scripts | the 2017 game's drop: `sites/` (the play site's builds), `library/`, `extract/`, `cooked/`, `web/`, `site/`, `data/`, `characters/` | 2,629,163 | 1,603.6 GB |
| `assets` (new) | private | the web-ready copy, sorted | 136,113 | 50.2 GB |

Astra's bakes are not in the game's bucket. Tatooine (`tatooine-master/`) and the generated worlds (`astra/`) are on the public bucket. `bf2017-assets` holds only `/bake/ask`'s small requests, one a world, under `ASKS`, which the Worker writes through `PLAY` (`cloudflare/bakeAsk.js`).

## `assets`, sorted

Copied from `bf2017-assets`'s `web/` (the export in `.glb`, `.ktx2` and JSON) and `characters/` by server-side `CopyObject`; nothing was downloaded or deleted.

| folder | from | files | size |
| --- | --- | --- | --- |
| `ships/` | `web/{models,textures}/gameplay/vehicles/`, and the seasons' (`s1/gameplay/vehicles/` and so on) | 6,746 | 4.98 GB |
| `characters/` | `web/{models,textures}/characters/`, the seasons' characters, `web/anims*/` and `web/animtracks/` (`characters/animations/`), and `characters/library/v1/bf2017/` (`characters/library/v1/`) | 30,735 | 9.82 GB |
| `weapons/` | `web/{models,textures}/gameplay/` except vehicles | 2,264 | 1.25 GB |
| `props/` | `web/{models,textures}/objects/` | 38,305 | 17.28 GB |
| `maps/` | `web/maps/`, `web/terrain/`, `web/hdr/`, `web/{models,textures}/levels/` and the seasons' levels | 29,851 | 9.97 GB |
| `effects/` | fx, shaders, lighting | 2,099 | 0.42 GB |
| `movies/` | `web/movies/`, cinematics | 370 | 5.87 GB |
| `ui/` | `web/textures/ui/`, `web/fonts/`, `web/svg/` | 2,248 | 0.29 GB |
| `data/` | the manifests (`*.jsonl`), `web/collision/`, `web/physics/`, lists and strings | 23,495 | 0.35 GB |

- Below each folder the export's own path is kept (`ships/models/capital/mc80/…`), so a file is found by the same tail.
- A path segment `bf2017` is dropped, and `bf2`/`2017` as words in a name are taken out.
- Left in: the 63 names where `bf2` or `2017` is chance in a GUID (`bf21e58b-…-tex_nx.hdr`), which a map's files name.
- Not copied: `tobedeleted_tempintransition/`, `testranges/`, `placeholders/`.
- `assets/index.json` maps every old key to its new one.

## What reads what

- **The site:** unchanged. Pages and assets come from `tilak-assets`; the play site and `/bake/ask` from `bf2017-assets`. No code names `assets` yet.
- **New work** reads the game's models and textures from `assets` by its folders. The scripts that read `bf2017-assets` keep doing so until each is moved by its lane.
- **The keys:** R2's S3 pair, `keysOf` in `scripts/lib/bucket.mjs` (`docs/SESSION.md`, “Cloud asset credentials”).

## The audit

- The copy's count and sizes, per folder, checked against `index.json` by listing `assets`.
- The site's calls: `/`, `/battlefront/engine/` and a sample of `assets.tilakpatell.com` answer as before (no code or binding changed).
