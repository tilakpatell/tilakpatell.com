# `proofs/Proofs/FarShadow.lean`

Hogwarts’ far shadow map (`src/components/hogwarts/world/farShadow.js`’s `fitFar`). Every point of the box projects within `∑ e·|u|` of its centre along any axis `u` (`box_within`), and the corner on `u`’s side reaches exactly that (`corner_attains`), so the largest corner’s projection the fit takes covers the box and spends no texel outside it; the texel is positive (`texel_pos`). Built clean on 2026-12-13 (`lake build`, no warning).
