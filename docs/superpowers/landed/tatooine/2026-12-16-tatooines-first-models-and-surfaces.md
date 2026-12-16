# Tatooine's first models and surfaces

**Tatooine's first models and surfaces** (2026-12-16, `claude/tatooine-assets`). The standalone Tatooine's first kit, made by the new `scripts/tatooine/` (its page: `docs/assets/tatooine.md`):

- 17 models in `public/models/tatooine/`, each in four cuts (Ultra 300k triangles and 8K maps; High 120k, 4K; Mid 60k, 2K; Low 20k, 1K) with `manifest.json`: 14 from Meshy (10 lifted from film and show stills, 4 drawn from words), 3 from Sketchfab under CC BY (a moisture vaporator, a photogrammetry scan of a Mos Espa set house; the sandcrawler is left for a bake). 316 MB the lot, the Ultra cuts 5 to 19 MB each.
- 11 scanned CC0 surfaces from Poly Haven in `public/textures/tatooine/`, every map (colour, normal, ARM, height) at 4K, 2K and 1K, with 8K colour and normal for sand and sandstone.
- Held by `scripts/tatooine/assets.test.mjs` (every cut in budget, WebP, meshopt, the stated size in metres, credited) and `textures.test.mjs`.
