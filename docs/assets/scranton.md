# Scranton’s business park panorama

The office windows and the parking lot share a panorama in `public/textures/office/business-park.webp`. Its 2,048 × 128 pixels cover one turn around the lot. The low and middle rendering tiers use the 1,024 × 64 `-sm` copy. The alpha channel follows the leaves and hills so the scene’s overcast sky shows through them.

| Layer | Source | Treatment |
| --- | --- | --- |
| Broadleaf tree line | Andreas Mischok, [Dreifaltigkeitsberg](https://polyhaven.com/a/dreifaltigkeitsberg) | The horizon band of the 4K HDR panorama, sky removed and colour adjusted for overcast light |
| Distant wooded ridge | Andreas Mischok, [Small Rural Road](https://polyhaven.com/a/small_rural_road) | Sky removed, roadside tree masked, hills rotated around the panorama and softened with atmospheric haze |
| Office windows and brickwork | ambientCG, [Facade020B](https://ambientcg.com/view?id=Facade020B) | Two storeys cropped from the existing `public/games/tex/facade-office/color.webp` and applied to the distant buildings |

The three source assets use CC0 1.0. Both Poly Haven credits in `public/games/credits.json` list the two shipped WebP files. Roof equipment, siding and loading bays were drawn into the composite. The game downloads the finished WebP and supplies its own lighting. [Poly Haven licence](https://polyhaven.com/license) · [ambientCG licence](https://docs.ambientcg.com/license/)
