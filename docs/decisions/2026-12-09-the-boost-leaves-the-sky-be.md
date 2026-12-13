# The boost leaves the sky be: the Starlight shift is taken out

## Context

[The boost’s look](2026-12-09-the-boost-look.md) gave a boost three looks, the owner’s pick of six: the Edge rush, the Engine burn and the Starlight shift. The shift bent every far light toward the heading and tinted it, bluer and brighter ahead and redder at the rim (`lib/three/starShift.js`, in the vertex shaders of the band, the stars, the far specks and both galaxy fields). Seen in the site the same day, the owner: “okay the new fying affect sucks it changes the backgriund color and the objexts move in the sky I do not like that at all. Get rdi fo starlight shift and do engine burb and edge rush”.

Measured on the Falcon at a full boost (the [evidence](../superpowers/evidence/boost-sky-still/README.md)): the sky’s blue over red went from 0.80 to 1.51 with the shift, and from 0.77 to 0.79 without it.

## Decision

The Starlight shift is taken out: `lib/three/starShift.js` and its uniforms, `speedFeel.js`’s `beta`, and its theorems in `proofs/Proofs/Boost.lean`. The far sky’s shaders are as they were before the boost’s look, and the twinkle sits on its star where it is drawn (`toScreen`). The boost keeps the Edge rush and the Engine burn as they are.

## Consequences

- The sky keeps its colour and its lights keep their places while the boost burns.
- The Edge rush still darkens the picture’s corners at a boost (0.75 at the full): the sky’s edges dim, though they don’t change colour.
- The lens stays at 8° on a boost, not the streaks’ 11.5: wider, the lights on the sky would swim outward more, which is what the owner disliked.
- `Boost.lean` loses the bend, the tint and β; the rush, the haze, the burn, the surge and the rumble stay proved. The tint’s fault found by proving it (below nothing at β 0.75) goes with the tint.

## Revisit when

- The owner asks for the sky to answer the boost again.
- The Edge rush’s dark corners read as the background changing.
