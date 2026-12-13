# Dickansh’s world together: what the link can carry, and the games it allows

For the owner. What playing together in Dickansh’s world can be with no server of the site’s own, what each way costs, what is built first and why, and what needs your say. The code is right where it and this page differ; what landed is in `docs/superpowers/landed/worlds.md`, the numbers in `docs/superpowers/evidence/dickansh/multiplayer-2026-12-13.md`.

## 1. The link

Everything online goes over the site’s link: public Nostr relays (four of them, run by others, free), reached by ordinary secure WebSockets from each browser (`src/components/universe/online/nostr.js`; [the stack page](../../stack/multiplayer-nostr.md)). Nothing reaches in, so no router or firewall gets in the way, and no visitor learns another’s address.

| | what it is | where it comes from |
| --- | --- | --- |
| **Rate** | one signed bundle a room at most every 100 ms (ten a second), whatever is waiting going out together; only the newest pose of a bundle is kept | `nostr.js` `FLUSH_MS`, `outbox.js` |
| **Size** | 16,000 characters a bundle, 64 messages a bundle | `CONTENT_MAX`, `QUEUE_MAX` |
| **Delay** | a relay’s round trip: a tenth to half a second on the public relays (not measured here: the container reaches none); on the repository’s fake relays, the measure is in the evidence | `scripts/lib/fake-relays.mjs` |
| **Who can read it** | anyone who knows a room’s name and asks a relay for it. The world’s rooms are named from a hash of the museum as opened (`hall.js` `roomOf`), so only someone with the password can find them; inside, where you stand is in the clear, and what is sealed with the room’s key (AES-GCM, the same hash) is ciphertext to everyone else | `hall.js`, `lib/voice/mesh.js` `sealFor` |
| **Kept** | nothing: every event is ephemeral, so the relays pass it on and forget it | `events.js` `KIND` |
| **Late joiners** | hear only what is sent after they arrive (a relay hands back ten seconds at most, and nothing for ephemeral kinds), so whoever holds a game’s state sends it whole when someone new says hello | `nostr.js` `filter` |
| **Leavers** | a goodbye signed ahead goes as the tab closes; a peer not heard from for a minute is forgotten; a game counts someone gone sooner, by its own hellos | `nostr.js` `@bye`, `QUIET_MS` |
| **How many** | the link holds dozens in a room; voice is a mesh of six at most (`MAX_VOICES`); a game here is for two to eight, and is made for two to four | |
| **Cost** | nothing, as long as the public relays stay up and free | |

So the link is fine for **named actions** (a press, a pick, a ready) and **small state sent whole** (a game’s few hundred bytes, once a second and on every change), and wrong for anything continuous at frame rate (physics shared between two browsers, a tawa’s batter poured live). It can’t keep anything, so a game has one browser that holds its truth, and that truth is a plain value small enough to send whole.

## 2. The ways of playing together

Each with what it needs and what it costs. “Seam” means a change in another part’s files first.

| way | what it is | needs | costs |
| --- | --- | --- | --- |
| **Seen everywhere** | friends drawn as who they chose in every place, the Tiffin House included | the island, the terraces, the hall and Granby Ct have it; the Tiffin House drops you the moment you sit or step up to a station, and hides the others at a station | small hunks in the party’s walk (`granbywalk.js`, `scene.js`, `herostage.js`): built now |
| **Heard everywhere** | voice outside the picture hall | the hall’s voice (`HallHud.jsx`, `lib/voice/mesh.js`) moved into `useWalkOnline` | a microphone ask; six at most; WebRTC may need a TURN server behind strict networks, which costs money: **your say** |
| **Quick words and emotes** | a set line over your head (“Nice one”, “Again?”), by index | the site’s quick chat already draws a line over walkers (`quips.js`); a world list of its own lines | a few hours; in the quiz now, as four set words |
| **The dance floor on one beat clock** | everyone’s rave on the same bar | the party’s beat clock (`herobeat.js`) taking an offset from the room | a few hours, in the party’s files (another session’s) |
| **The rail’s moments seen by all** | the cutout’s cue, the fireworks, at the same second for everyone | one host sends the cue as a named action | small; the rail’s files are another session’s |
| **A photo together** | everyone stands for one picture, taken in each browser at the same moment | a countdown action; each browser shoots its own canvas | small; the picture stays on each device, nothing uploaded |
| **A quiz about him at the picture hall** | friends answer the same question at once, scores on a board | questions made in each browser from the sealed museum and one seed, so nothing about him crosses the link | **built now** (section 4) |
| **A Tiffin House day shared** | one day, each friend at a station, one host’s day as the truth | the seam below, from the Tiffin game | days of work, after the seam |
| **A race at the tawa** | two friends, two tawas, who plates three dosas first | the tawa’s rules (`tiffin/stations/tawa.js`) run locally, results sent as actions | after the shared day’s seam: it is the same seam, smaller |
| **A hunt across the island** | the King’s lost things hidden round the island and Granby Ct, first to reach one claims it | a host’s seed of spots; claims judged by the host; things drawn in the scene | a day; the drawing is in the scenes’ files |

### The shared day’s seam

The day today is one object driving its staff and its 3D (`tiffin/job.js`), and its rules are being changed by the Tiffin game’s session. What a shared day needs from it, so that nothing of the day’s rules is copied:

1. `day.js`: the day’s guests and tickets as one plain value, `{ seed, t, guests: [{ id, phase, ticket, waited }], served }`, stepped by a pure `stepDay(value, action)`, its actions named: `{ a: 'tick', dt }`, `{ a: 'take', guest }`, `{ a: 'serve', ticket, items: [{ dish, score }] }`.
2. `job.js`: `createJob(ctx, { shared: { value(), send(action) } })`: shared, the guests and tickets come from the host’s value, and taking an order or ringing the bell sends an action rather than applying it; cooking at a station stays the player’s own, and only its result (a dish and its score) crosses the link.
3. A station claimed (`claim:<kind>`), so two friends aren’t at one.

The rest would be this lane’s own, the room, the host’s truth and the lobby, which the quiz builds now.

## 3. Fair and safe with no server

- **One host’s truth.** The browser that opened the table holds the game’s value and steps it. Everyone else sends named actions (`ready`, `answer`, `say`) and draws what the host last sent. The value goes whole once a second and on every change, so a missed message is mended by the next.
- **The host leaves.** Everyone holds the last value. When the host says goodbye or goes quiet for eight seconds (a page drawing heavily, or a tab put behind another, can be still for seconds), the player with the lowest id still present takes it over and carries on from that value: everyone works out the same successor, so no vote is needed. A question already asked keeps its time left. If the old host was only stalled and speaks again, the lower id of the two keeps the table, and everyone follows it: a friend takes another host’s value only once their own host has gone quiet.
- **Two tables at once.** Two friends who open the lobby in the same second both host; the table with a game on beats a lobby, and between two the lower host id wins. The loser joins the winner’s table, losing nothing (a lobby has no scores yet).
- **Late joiners** say hello; the host adds them and sends the value at once. In a game they play from the question they arrive at, from nought.
- **Ordering and duplicates.** A value carries its game and a count (`seq`): an older one is ignored, the same one taken once. An answer carries its game and question, so one meant for the last question, or sent twice, is dropped.
- **Timing.** Each browser measures how long its player took from the moment the question reached its own screen, so a slow relay costs no points. The host gives half a second’s grace past the clock for an answer on its way. Points fall from 1,000 to 500 over the question’s time for a right answer, and are nought for a wrong one; the rule is proved in Lean (`proofs/Proofs/Quiz.lean`).
- **What a cheat could do.** A friend with the password and a changed browser could say they answered at once (at most 1,000 points a question, the cap) or read the answer from the code (it is worked out in their own browser). Among friends that is a prank, not a breach. A stranger with the link but not the password can’t find the room (its name is a hash of what only the password opens), and if handed the name could only see ciphertext: every game message is sealed with the room’s key. What they could do is flood the room with junk, which the game drops (it doesn’t open) and the relays rate-limit.
- **What crosses the link.** Seeds, indices, scores and callsigns, sealed. No question, answer text, exhibit or photo: each browser makes those from the museum it opened.
- **What a relay, or a stranger with the site’s link, can read.** Of the quiz: the room’s name (a hash, which says nothing of the museum), each sender’s public key, when each bundle went and how long it was. Not one word of it: every quiz message is sealed with the room’s key before it leaves the browser, so even the seed and the picks are ciphertext, and the questions and answers never travel at all. A stranger who guessed the room’s name could count the friends at the table by their keys, and nothing more. Where you stand on foot is still sent in the clear under the same hashed name, as it was before this lane (sealing it is the site-wide hardening in section 5).

## 4. What is built first, and why

1. **Presence inside the Tiffin House.** Sat at a table or at a station you stay where you were standing for the others, and you still see them in the hall and the kitchen, as who they chose, on the house’s floor. It is what the owner asked for by name, and it costs a few lines.
2. **The quiz at the picture hall: “Who knows him best?”** It needs no seam, nothing private crosses the link, it is played from the HUD (so a tablet’s touch and a controller work as well as a mouse), and it is fun with two to four: eight questions, fifteen seconds each, faster right answers score more, the board after each and a winner at the end. Its questions come from the sealed museum: a line of the list and which exhibit it’s on, an exhibit’s plaque and which it is, what is in an exhibit, which wing it hangs in, and, where there are photos, which caption is the photo’s. Alone, or offline, it plays the same with no message sent, and keeps your best.

The shared Tiffin House day is next, once the Tiffin game agrees the seam in section 2.

## 5. What needs your say

- **A relay of your own.** The public relays are free and could go; one of your own (a small paid server) would make the link yours, and is a decision for the whole site.
- **Voice beyond the hall**, and a TURN server for friends behind strict networks: a monthly cost.
- **Walking with friends on the public relays.** Everything here was checked on the repository’s fake relays in headless browsers; it wants one evening with friends for real.
