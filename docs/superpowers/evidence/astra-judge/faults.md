# Astra photoreal judge: ranked faults

Made by `node scripts/astra-judge-measure.mjs` from 12 worlds and 120 shots: 29 high, 44 medium. Pictures are under `lab/astra-judge/shots/` (remade by `node scripts/astra-judge.mjs`).

| # | severity | world | camera | measure | value | threshold | lane |
| --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | high | pelara-alpine (u1:mw:0:2) | ultra low noon | shimmer | 93% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 93% from the move alone | 25% from the move alone | ground shape |
| 2 | high | superearth-ocean (u1:mw:36:4) | ultra low noon | shimmer | 89% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 89% from the move alone | 25% from the move alone | ground shape |
| 3 | high | pelara-jungle (u1:mw:0:2) | ultra low noon | shimmer | 83% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 83% from the move alone | 25% from the move alone | ground cover |
| 4 | high | pelara-tundra (u1:mw:0:2) | ultra low noon | shimmer | 80% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 80% from the move alone | 25% from the move alone | ground cover |
| 5 | high | asiavan (u1:mw:2:2) | ultra low noon | shimmer | 78% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 78% from the move alone | 25% from the move alone | ground cover |
| 6 | high | pelara-glacier (u1:mw:0:2) | ultra low noon | shimmer | 74% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 74% from the move alone | 25% from the move alone | ground shape |
| 7 | high | pelara-tundra (u1:mw:0:2) | ultra low noon | colour | chroma 0.9 (0.11x the photographs' 8.4) | 0.45x to 1.65x (the photographs' own spread, type, a neighbouring view, n 2) | ground cover |
| 8 | high | pelara-taiga (u1:mw:0:2) | ultra low noon | shimmer | 69% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 69% from the move alone | 25% from the move alone | ground cover |
| 9 | high | vey-volcanic (u1:mw:0:0) | ultra low noon | shimmer | 66% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 66% from the move alone | 25% from the move alone | ground shape |
| 10 | high | pelara-tundra (u1:mw:0:2) | ultra high noon | colour | chroma 1.2 (0.14x the photographs' 8.4) | 0.45x to 1.65x (the photographs' own spread, type, a neighbouring view, n 2) | ground lighting |
| 11 | high | superearth-ocean (u1:mw:36:4) | low foot noon | aerial | far ground keeps 191% of the near ground's contrast; blue shift 12.3 | 101% (no fall-off at all; the photographs' median is 78%, n 19) | weather |
| 12 | high | pelara-glacier (u1:mw:0:2) | ultra high noon | colour | chroma 1.6 (0.15x the photographs' 10.4) | 0.36x to 2.23x (the photographs' own spread, type and view, n 3) | ground lighting |
| 13 | high | pelara-tundra (u1:mw:0:2) | low high noon | colour | chroma 1.3 (0.15x the photographs' 8.4) | 0.45x to 1.65x (the photographs' own spread, type, a neighbouring view, n 2) | ground lighting |
| 14 | high | pelara-glacier (u1:mw:0:2) | low high noon | colour | chroma 1.6 (0.15x the photographs' 10.4) | 0.36x to 2.23x (the photographs' own spread, type and view, n 3) | ground lighting |
| 15 | high | superearth-ocean (u1:mw:36:4) | ultra foot dusk | aerial | far ground keeps 188% of the near ground's contrast; blue shift -16.1 | 101% (no fall-off at all; the photographs' median is 78%, n 19) | weather |
| 16 | high | pelara-desert (u1:mw:0:2) | ultra low noon | shimmer | 58% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 58% from the move alone | 25% from the move alone | ground shape |
| 17 | high | pelara-taiga (u1:mw:0:2) | low high noon | colour | chroma 2.1 (0.18x the photographs' 12.0) | 0.54x to 1.60x (the photographs' own spread, type and view, n 3) | ground lighting |
| 18 | high | pelara-savanna (u1:mw:0:2) | ultra low noon | shimmer | 57% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 57% from the move alone | 25% from the move alone | ground cover |
| 19 | high | pelara-taiga (u1:mw:0:2) | ultra high noon | colour | chroma 2.2 (0.18x the photographs' 12.0) | 0.54x to 1.60x (the photographs' own spread, type and view, n 3) | ground lighting |
| 20 | high | pelara-forest (u1:mw:0:2) | ultra low noon | shimmer | 55% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 55% from the move alone | 25% from the move alone | ground cover |
| 21 | high | pelara-coast (u1:mw:0:2) | ultra low noon | shimmer | 54% of the fine detail changed across a 0.23 degree turn, 0% with the camera still: 54% from the move alone | 25% from the move alone | ground shape |
| 22 | high | pelara-coast (u1:mw:0:2) | ultra foot dusk | straight | a straight edge 78% of the frame's diagonal in the ground | 35% (2.5 x the air and ground photographs' median, 13%) | ground shape |
| 23 | high | superearth-ocean (u1:mw:36:4) | ultra low noon | colour | chroma 3.4 (0.28x the photographs' 12.3) | 0.43x to 2.13x (the photographs' own spread, type, a neighbouring view, n 6) | sea |
| 24 | high | pelara-taiga (u1:mw:0:2) | ultra low noon | colour | chroma 3.6 (0.30x the photographs' 12.0) | 0.54x to 1.60x (the photographs' own spread, type, a neighbouring view, n 3) | ground cover |
| 25 | high | pelara-coast (u1:mw:0:2) | ultra foot dusk | repetition | autocorrelation peak 0.59 at lag -12,0 px | 0.38 (the air and ground photographs' 90th percentile, at least 0.3) | ground shape |
| 26 | high | asiavan (u1:mw:2:2) | ultra orbit noon | colour | chroma 3.9 (0.32x the photographs' 12.0) | 0.60x to 1.60x (the photographs' own spread, type and view, n 5) | clouds |
| 27 | high | pelara-forest (u1:mw:0:2) | ultra high noon | colour | chroma 4.3 (0.35x the photographs' 12.0) | 0.54x to 1.60x (the photographs' own spread, type and view, n 3) | ground lighting |
| 28 | high | pelara-forest (u1:mw:0:2) | low high noon | colour | chroma 4.3 (0.35x the photographs' 12.0) | 0.54x to 1.60x (the photographs' own spread, type and view, n 3) | ground lighting |
| 29 | high | every forest (src/astra/woodland.js) | any foot any | scale | Pond cypress drawn 8.9 m at its tallest, 60% of the true 15 to 25 m | 80% of the true range's low end to 125% of its high end | ground cover |
| 30 | medium | superearth-ocean (u1:mw:36:4) | ultra foot noon | aerial | far ground keeps 151% of the near ground's contrast; blue shift 11.5 | 101% (no fall-off at all; the photographs' median is 78%, n 19) | weather |
| 31 | medium | pelara-desert (u1:mw:0:2) | ultra foot dusk | aerial | far ground keeps 139% of the near ground's contrast; blue shift 37.0 | 101% (no fall-off at all; the photographs' median is 78%, n 19) | weather |
| 32 | medium | pelara-taiga (u1:mw:0:2) | low foot noon | silhouette | 0.150% near-black pixels in lit surroundings (on foot: leaves and branches crushed black against the sky), 0.000% error colour | 0.05% holes, 0.02% error colour | ground lighting |
| 33 | medium | pelara-tundra (u1:mw:0:2) | low foot noon | aerial | far ground keeps 112% of the near ground's contrast; blue shift 20.9 | 101% (no fall-off at all; the photographs' median is 78%, n 19) | weather |
| 34 | medium | pelara-forest (u1:mw:0:2) | low foot noon | silhouette | 0.094% near-black pixels in lit surroundings (on foot: leaves and branches crushed black against the sky), 0.000% error colour | 0.05% holes, 0.02% error colour | ground lighting |
| 35 | medium | pelara-savanna (u1:mw:0:2) | low foot noon | silhouette | 0.094% near-black pixels in lit surroundings (on foot: leaves and branches crushed black against the sky), 0.000% error colour | 0.05% holes, 0.02% error colour | ground lighting |
| 36 | medium | pelara-tundra (u1:mw:0:2) | ultra foot noon | aerial | far ground keeps 107% of the near ground's contrast; blue shift 19.0 | 101% (no fall-off at all; the photographs' median is 78%, n 19) | weather |
| 37 | medium | pelara-desert (u1:mw:0:2) | ultra foot noon | colour | cast: Lab a 7.7, b 24.4, 21.4 from the photographs' a 2.4, b 3.7 | 18.5 (2.5 x their spread, at least 12; type and view, n 5) | ground lighting |
| 38 | medium | pelara-desert (u1:mw:0:2) | ultra orbit noon | colour | chroma 6.8 (0.34x the photographs' 19.7) | 0.42x to 1.93x (the photographs' own spread, type and view, n 5) | clouds |
| 39 | medium | pelara-desert (u1:mw:0:2) | low foot noon | colour | cast: Lab a 7.5, b 24.2, 21.2 from the photographs' a 2.4, b 3.7 | 18.5 (2.5 x their spread, at least 12; type and view, n 5) | ground lighting |
| 40 | medium | asiavan (u1:mw:2:2) | ultra foot dusk | silhouette | 0.056% near-black pixels in lit surroundings (on foot: leaves and branches crushed black against the sky), 0.000% error colour | 0.05% holes, 0.02% error colour | ground lighting |
| 41 | medium | superearth-ocean (u1:mw:36:4) | ultra orbit noon | holes | 0.055% near-black pixels in lit surroundings (on foot: leaves and branches crushed black against the sky), 0.000% error colour | 0.05% holes, 0.02% error colour | ground shape |
| 42 | medium | pelara-coast (u1:mw:0:2) | low foot noon | straight | a straight edge 52% of the frame's diagonal in the ground | 35% (2.5 x the air and ground photographs' median, 13%) | ground shape |
| 43 | medium | pelara-coast (u1:mw:0:2) | ultra foot noon | straight | a straight edge 52% of the frame's diagonal in the ground | 35% (2.5 x the air and ground photographs' median, 13%) | ground shape |
| 44 | medium | pelara-desert (u1:mw:0:2) | ultra foot noon | colour | chroma 26.1 (2.72x the photographs' 9.6) | 0.23x to 2.12x (the photographs' own spread, type and view, n 5) | ground lighting |
| 45 | medium | pelara-desert (u1:mw:0:2) | low foot noon | colour | chroma 25.9 (2.70x the photographs' 9.6) | 0.23x to 2.12x (the photographs' own spread, type and view, n 5) | ground lighting |
| 46 | medium | pelara-alpine (u1:mw:0:2) | ultra orbit noon | repetition | autocorrelation peak 0.49 at lag 12,-1 px | 0.38 (the air and ground photographs' 90th percentile, at least 0.3) | ground shape |
| 47 | medium | superearth-ocean (u1:mw:36:4) | ultra high noon | colour | cast: Lab a -4.0, b -24.6, 19.3 from the photographs' a -0.3, b -5.7 | 12.0 (2.5 x their spread, at least 12; type and view, n 5) | sea |
| 48 | medium | pelara-glacier (u1:mw:0:2) | ultra low noon | colour | chroma 3.9 (0.38x the photographs' 10.3) | 0.43x to 2.55x (the photographs' own spread, type and view, n 7) | ground lighting |
| 49 | medium | superearth-ocean (u1:mw:36:4) | low high noon | colour | cast: Lab a -4.1, b -24.4, 19.2 from the photographs' a -0.3, b -5.7 | 12.0 (2.5 x their spread, at least 12; type and view, n 5) | sea |
| 50 | medium | pelara-coast (u1:mw:0:2) | ultra foot noon | repetition | autocorrelation peak 0.48 at lag -12,0 px | 0.38 (the air and ground photographs' 90th percentile, at least 0.3) | ground shape |
| 51 | medium | superearth-ocean (u1:mw:36:4) | ultra high noon | colour | chroma 25.0 (2.50x the photographs' 10.0) | 0.53x to 1.83x (the photographs' own spread, type and view, n 5) | sea |
| 52 | medium | superearth-ocean (u1:mw:36:4) | low high noon | colour | chroma 24.8 (2.48x the photographs' 10.0) | 0.53x to 1.83x (the photographs' own spread, type and view, n 5) | sea |
| 53 | medium | pelara-tundra (u1:mw:0:2) | ultra foot dusk | straight | a straight edge 45% of the frame's diagonal in the ground | 35% (2.5 x the air and ground photographs' median, 13%) | ground cover |
| 54 | medium | superearth-ocean (u1:mw:36:4) | ultra foot dusk | straight | a straight edge 45% of the frame's diagonal in the ground | 35% (2.5 x the air and ground photographs' median, 13%) | ground shape |
| 55 | medium | pelara-tundra (u1:mw:0:2) | ultra foot noon | straight | a straight edge 44% of the frame's diagonal in the ground | 35% (2.5 x the air and ground photographs' median, 13%) | ground cover |
| 56 | medium | pelara-coast (u1:mw:0:2) | low foot noon | repetition | autocorrelation peak 0.42 at lag -12,0 px | 0.38 (the air and ground photographs' 90th percentile, at least 0.3) | ground shape |
| 57 | medium | pelara-coast (u1:mw:0:2) | ultra foot dusk | straight | 40% of ground edges within 3 degrees of the frame's axes (a grid) | 25% (1.5 x the air and ground photographs' 90th percentile) | ground shape |
| 58 | medium | vey-volcanic (u1:mw:0:0) | low foot noon | colour | chroma 7.8 (2.21x the photographs' 3.5) | 0.60x to 1.69x (the photographs' own spread, type and view, n 5) | lava |
| 59 | medium | superearth-ocean (u1:mw:36:4) | ultra foot dusk | straight | 37% of ground edges within 3 degrees of the frame's axes (a grid) | 25% (1.5 x the air and ground photographs' 90th percentile) | ground shape |
| 60 | medium | pelara-savanna (u1:mw:0:2) | ultra high noon | colour | cast: Lab a 0.8, b -17.6, 15.0 from the photographs' a -1.6, b -2.8 | 12.0 (2.5 x their spread, at least 12; type and view, n 2) | ground lighting |
| 61 | medium | pelara-savanna (u1:mw:0:2) | low high noon | colour | cast: Lab a 0.8, b -17.4, 14.8 from the photographs' a -1.6, b -2.8 | 12.0 (2.5 x their spread, at least 12; type and view, n 2) | ground lighting |
| 62 | medium | pelara-savanna (u1:mw:0:2) | ultra high noon | colour | chroma 18.0 (2.09x the photographs' 8.6) | 0.60x to 1.60x (the photographs' own spread, type and view, n 2) | ground lighting |
| 63 | medium | vey-volcanic (u1:mw:0:0) | ultra foot noon | colour | chroma 7.4 (2.09x the photographs' 3.5) | 0.60x to 1.69x (the photographs' own spread, type and view, n 5) | lava |
| 64 | medium | pelara-savanna (u1:mw:0:2) | low high noon | colour | chroma 17.9 (2.08x the photographs' 8.6) | 0.60x to 1.60x (the photographs' own spread, type and view, n 2) | ground lighting |
| 65 | medium | pelara-taiga (u1:mw:0:2) | ultra orbit noon | colour | chroma 6.1 (0.51x the photographs' 12.0) | 0.60x to 1.60x (the photographs' own spread, type and view, n 5) | clouds |
| 66 | medium | pelara-coast (u1:mw:0:2) | ultra foot noon | straight | 33% of ground edges within 3 degrees of the frame's axes (a grid) | 25% (1.5 x the air and ground photographs' 90th percentile) | ground shape |
| 67 | medium | pelara-coast (u1:mw:0:2) | low foot noon | straight | 31% of ground edges within 3 degrees of the frame's axes (a grid) | 25% (1.5 x the air and ground photographs' 90th percentile) | ground shape |
| 68 | medium | pelara-forest (u1:mw:0:2) | ultra orbit noon | colour | chroma 6.6 (0.55x the photographs' 12.0) | 0.60x to 1.60x (the photographs' own spread, type and view, n 5) | clouds |
| 69 | medium | pelara-savanna (u1:mw:0:2) | ultra orbit noon | colour | chroma 7.1 (0.59x the photographs' 12.0) | 0.60x to 1.60x (the photographs' own spread, type and view, n 5) | clouds |
| 70 | medium | every forest (src/astra/woodland.js) | any foot any | scale | Maple drawn 12.3 m at its tallest, 68% of the true 18 to 30 m | 80% of the true range's low end to 125% of its high end | ground cover |
| 71 | medium | every forest (src/astra/woodland.js) | any foot any | scale | Red oak drawn 14.6 m at its tallest, 73% of the true 20 to 30 m | 80% of the true range's low end to 125% of its high end | ground cover |
| 72 | medium | every forest (src/astra/woodland.js) | any foot any | scale | Ash drawn 13.6 m at its tallest, 75% of the true 18 to 30 m | 80% of the true range's low end to 125% of its high end | ground cover |
| 73 | medium | every forest (src/astra/woodland.js) | any foot any | scale | Water tupelo drawn 15.4 m at its tallest, 77% of the true 20 to 30 m | 80% of the true range's low end to 125% of its high end | ground cover |
