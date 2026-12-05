# Dickansh’s world: what it costs on a phone

Measured 2026-12-05 by `node scripts/dickansh-cost.mjs --phone`, in software GL at 390×844, touch, 3D turned on. Draws are the median of five frames (with the most in brackets), across the frame’s passes (the shadow map and the bloom too). KB new is the world’s assets downloaded since the place before; the code is the page’s own modules, served unbundled by Vite here.

## low

| place | draws | triangles | points | textures | geometries | programs | lights (shadows) | heap MB | KB new |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| gate | 164 (167) | 269,704 | 260 | 57 | 90 | 76 | 5 (1) | 117 | 9731 |
| island | 122 (134) | 180,477 | 2520 | 153 | 320 | 130 | 8 (0) | 107 | 0 |
| exhibit | 91 (91) | 156,681 | 2520 | 153 | 320 | 130 | 8 (0) | 110 | 0 |
| list | 56 (56) | 88,617 | 2520 | 153 | 320 | 130 | 8 (0) | 100 | 0 |
| friends | 103 (103) | 161,553 | 2520 | 153 | 323 | 130 | 8 (0) | 101 | 0 |
| towels | 50 (50) | 66,041 | 2520 | 153 | 323 | 130 | 8 (0) | 101 | 0 |
| talkies | 58 (58) | 98,917 | 2520 | 154 | 331 | 130 | 8 (0) | 101 | 0 |
| net | 145 (145) | 206,671 | 2520 | 154 | 335 | 130 | 8 (0) | 104 | 0 |
| island-foot | 131 (131) | 171,457 | 2520 | 154 | 357 | 130 | 8 (0) | 121 | 1027 |
| towels-foot | 64 (64) | 66,545 | 2520 | 154 | 357 | 130 | 8 (0) | 120 | 0 |
| talkies-foot | 75 (75) | 95,495 | 2520 | 155 | 359 | 130 | 8 (0) | 111 | 0 |
| net-foot | 145 (145) | 198,517 | 2520 | 155 | 359 | 130 | 8 (0) | 111 | 0 |
| hero | 159 (159) | 266,698 | 260 | 155 | 359 | 161 | 5 (1) | 212 | 2398 |
| party | 243 (243) | 705,680 | 4579 | 183 | 550 | 193 | 9 (0) | 164 | 46 |
| party-foot | 240 (240) | 675,440 | 4579 | 183 | 572 | 193 | 9 (0) | 162 | 0 |
| island-after | 135 (135) | 180,735 | 2520 | 183 | 581 | 195 | 8 (0) | 167 | 127 |

Assets downloaded in all: 13.0 MB (other sites 0.0 MB). Errors: 25, the first “Failed to load resource: the server responded with a status of 403 (Forbidden)”.

