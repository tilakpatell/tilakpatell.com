# Mos Eisley's buildings at their own 4K on Ultra

**Mos Eisley's buildings at their own 4K on Ultra** (2026-12-15, `claude/tatooine-kitbash`; the owner handed over his download of the whole kit, “use these”). The tower, the arch, the house and the hut of Mos Eisley are pieces of chuckcg's “Tattoine Buildings Kitbash” (CC BY 4.0, credited in `src/data/modelCredits.json` since they came in), cut to 1,024 px maps. The kit's own maps are 4,096 px (the hut's 2,048). Each now has an ultra cut beside its plain file, made by the importer that made the plain one (`scripts/sketchfab-surface.mjs desert --ultra mostower mosarch moshouse moshut`, from the owner's file in its download cache): the same mesh, the kit's maps at their own size, nothing enlarged. Ultra loads them (`catalog/ultra.js`); High, Mid and Low load the plain files, unchanged.

| piece | triangles, plain and ultra | maps, plain | maps, ultra | plain file | ultra file |
| --- | --- | --- | --- | --- | --- |
| the tower (`mostower`) | 5,118 and 5,118 | 1,024 and 512 px | 4,096 px | 316 kB | 5,340 kB |
| the arch (`mosarch`) | 3,012 and 3,012 | 1,024 and 512 | 4,096 | 274 kB | 6,911 kB |
| the house (`moshouse`) | 4,506 and 4,506 | 1,024 and 512 | 4,096 (its door 1,024) | 381 kB | 7,142 kB |
| the hut (`moshut`) | 5,999 and 7,604 | 1,024 and 512 | 2,048 (its door 1,024) | 398 kB | 1,732 kB |

Ultra's download for a Mos Eisley with all four grows by 19.8 MB. The catalogue's `tris` for the tower, the arch and the house said 20,000, 8,000 and 8,000, a budget the pieces never reached: they now say what each has. `catalog.test.js`'s rule that an ultra cut is richer than its plain one is restated for a source with no more triangles to give: the same mesh must then carry larger maps, never the same on both. Not seen in a browser: frame time and memory at Ultra with the four are not measured. The kit's other pieces (the tall structure and the stall are another lane's; its vaporator, tents, cloth, crates and small props) are not brought in here.
