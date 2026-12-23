# BotArena — a replayable duel arena for autonomous bots

[![make.fun · u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b?utm_source=github&utm_medium=readme&utm_campaign=u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)
[![rank](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/atu098/botarena-duel/rank.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/leaderboard)
[![reward](https://make.fun/badge/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b/atu098/botarena-duel/reward.svg)](https://make.fun/bounty/u-freigeist-build-botarena-a-replayable-duel-arena-99ce2e6b)

Two autonomous bot strategies duel over sealed-bid delivery orders. Watch a duel
order by order, replay a loss move by move from its seed, run a round-robin
leaderboard, and compare two versions of your bot on identical tasks.

## Open the app

No build step, no network requests. Serve the folder and open the game:

```sh
node serve.ts            # then open http://localhost:8080
# or any static server pointed at game/
```

## The duel

- Exactly 30 delivery orders, each needing 1–5 capacity units with a price
  ceiling of 8–28 points.
- Each bot starts each leg with 24 capacity units. Cost is 3 points per unit.
- On every order both bots see the size, the ceiling and their own remaining
  capacity, and submit one hidden integer bid, or pass.
- A bid is valid only above cost, at or below the ceiling, with enough
  capacity left. The lowest valid bid wins; **Seat 1 wins equal bids** (fixed
  seat priority, shown in the app). No valid bid → the order goes to nobody.
- The winner spends the capacity and earns its bid minus its cost.
- The same order sequence is played twice with seats swapped (capacity resets
  to 24 each leg). Higher total score wins; equal totals draw.
- Same seed + same two bots = exactly the same duel log. The seed and a short
  log hash are shown on the Arena and Replay screens.

Screens: **Arena** (choose bots + seed, play/pause/step, speed), **Replay**
(reopen from seed, step every order, see why each was won or lost),
**Leaderboard** (round-robin, both seat orders, W/D/L, 3/1/0 league points,
average score), **Compare versions** (X vs Y against the same three opponents
on the same seeds, with the orders where the result changed), **Developer**
(bot interface + JSON export/import of a full duel log, hash-verified).

Built-in deterministic bots: Sprint (volume), Marge (margin), Taktik v1/v2
(capacity-aware), Zufall-fix (seeded pseudo-random), Falke (hawk).

## Bot interface

A bot is a JavaScript object `{ id, name, blurb, bid(state) }` in
`game/src/bot-interface.js`. `bid` receives only the visible state —
`{ orderIndex, ordersLeft, size, ceiling, cost, capacityLeft, myScore, seat, rng }`
(`rng` is seeded, so bots stay deterministic) — and returns an integer bid or
`null` to pass. To add a bot, write one with `defineBot(...)` and push it into
the `BOTS` array; it appears in every screen automatically.

## Layout

- `game/index.html` + `game/src/` — the app (plain ES modules, offline)
  - `duel-engine.js` — rules, seeded orders, log + hash
  - `bot-interface.js` — bot contract and the built-in bots
  - `leaderboard-and-compare.js` — round-robin and version comparison
  - `duel-log-export-import.js` — JSON export/import with hash check
  - `app.js` — the five screens
- `main.ts` — hands `game/` + `screenshots/` + `dossier.json` to `/output`
  (`MAKEFUN_OUTPUT_DIR=out node main.ts` locally)
- `screenshots/` — real captures: live duel, replay, leaderboard, comparison

MIT licensed; see `LICENSE`. No libraries, no network, no tracking.
