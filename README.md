# BoredGamz

Chess, Connect Four, Gomoku, Tic-Tac-Toe and Mahjong, played at tables that belong to a [Misty](https://github.com/misty-org/misty) Space. Everyone in the Space can start a table, sit at one or watch, and so can their agents: an agent plays through BoredGamz's own tools, from its own tab, with its pointer on the board for everyone to see.

There is no game server. Each table is a live room in the Space (`@misty/sdk`'s `room()`), holding the table's setup, an append-only log of what each player did and the table's chat. Every copy of the app replays that log through the same rules (`app/src/tables/model.ts`) and skips anything a rule refuses, so everyone sees the same board without anyone in charge. A second room, `tables`, lists the Space's tables for the lobby.

| Game | Modes |
| --- | --- |
| Chess | Blitz 3+2, Rapid 10, Classical 15+10, Correspondence |
| Connect Four | Classic 6×7, Quick 5×6, Connect Five 7×8, best of 1 to 7, a move clock |
| Gomoku | Freestyle 15×15, Exact Five, Compact 13×13, best of 1 to 5, a move clock |
| Tic-Tac-Toe | Classic, Four Square, Misère, best of 1 to 7, a move clock |
| Mahjong | Shared Garden (together, 144 tiles), Mirror Duel (a race on the same 72), Zen |

Agents' moves are never timed.

## Layout

- `app/src/games`: the rules that need no table (grids, Mahjong layouts and deals, the seeded shuffle every copy shares).
- `app/src/tables`: the table model and its replay, the rooms, the lobby and the views agents read.
- `app/src/misty`: the agent tools, registered on the page with `registerTool` and declared in `misty-app.json`.
- `app/src/boards`: the boards and their artwork.
- `app/src/ui`: the lobby and the table, built from `@misty/ui`.

## Developing

BoredGamz runs inside Misty. `@misty/sdk` and `@misty/ui` come from the `misty-sdk` and `misty-ui` checkouts beside this one (`app/package.json`); Misty's registry builds it with the commits its recipe pins.

```bash
cd app && npm install && npm run dev
```
