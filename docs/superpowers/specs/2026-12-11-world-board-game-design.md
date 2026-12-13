# A board game in the worlds

The owner wants “different games in multiplayer for the worlds” and to “reduce lag and play with other players”. Tag needs movement and a world that measures distance. A turn-based game lets two pilots play together even on a slow connection, from the existing Play tab.

## The game

One pilot challenges another at the same place to noughts and crosses. Accepting opens the board. The challenger plays X first. Three in a line win and a full board draws. Either player can leave. Leaving the place ends the game.

The grid expansion uses the room’s existing signed, targeted actions. Each move carries the squares played so far. Both sides accept only the other player’s next legal move over the exact history they already hold. An occasional repeat of the current board recovers a missed acceptance or move and an unanswered challenge expires. Older clients can ignore the expansion.

## Checks

Two players challenge, accept, take turns and finish on the same result. The rules cover stale and repeated moves, wrong senders, occupied squares, a dropped turn, draws, refusal and departure. A local two-browser check exercises the Play-tab controls over a stand-in relay. Games last one visit and have no saved scores.
