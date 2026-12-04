# Voice is peer to peer, its handshake sealed, and a shared video is each browser’s own copy

**Date:** 2026-12-03 · **Status:** accepted · **Where:** `src/lib/voice/mesh.js`, and the one walkable room that uses it

## Context

The owner asked for a room where a few friends can walk about, talk to each other without lag, and watch something together, full screen if they like. The site has no server: presence is signed, short-lived events on public relays (`universe/online/nostr.js`), which anyone can read and which take a few hundred milliseconds a hop. Neither a voice nor a film can go that way.

## Decision

- **Voice goes straight between browsers** (WebRTC, a mesh: every pair has a line, six at most). The relays carry only the handshake. Of any two, the one whose id sorts first calls, so both never call at once.
- **The handshake is sealed** (AES-GCM) with a key only the room’s people hold, because a handshake lists each side’s network addresses and the relays are public. A stranger in the room’s topic reads nothing and is never answered.
- **The microphone is asked for on a press that says so**, never on arrival. Beside the button: it goes straight between the people in the room and nothing is recorded. Nothing is: there is no server to record it.
- **What’s heard is played as it lands**: the jitter buffer’s target is nought, the one voice channel is put ahead of anything else on the line, and the capture is mono with echo and noise taken out by the browser.
- **A shared video is not streamed from one visitor to another.** Each browser plays its own copy (YouTube’s player in a frame, from its no-cookie host), and the room passes round a few sealed numbers: which video, what second, as of when, playing or held. Later word wins. A player that falls more than a second and a half out is put right by itself. The frame is spoken to by messages; no script of the player’s runs on the site.
- **Only YouTube links are taken**, read by id. There is no “any address” box: the room is for what can be watched there by anyone.

## Consequences

- No new dependency and no server. `ICE_SERVERS` is the one `src/lib/stream/protocol.js` already had: a public STUN, no TURN.
- **Without a TURN relay some pairs never connect** (two phones on mobile data, a strict office network). The room says it is still reaching them and carries on without their voice. A TURN server needs an account and a secret; that is the owner’s to decide.
- A mesh of six is fifteen lines. It is a room for friends, not a hall for a crowd.
- The video’s second comes of each device’s own clock, so two devices a second apart in time are a second apart in the film.
- A browser that won’t start a video with sound unasked holds it until the viewer taps the player once (full picture gives them the player to tap).

## Revisit when

- A friend can’t be heard and the cause is their network: add a TURN relay.
- More than six want to talk at once: a mesh is the wrong shape.
- The player’s message protocol changes and the room stops hearing where it is: load the player’s own script, with its page in `docs/stack/` first.
