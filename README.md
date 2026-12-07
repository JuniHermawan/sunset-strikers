# Sunset Strikers

[![make.fun](https://make.fun/badge/best-soccer-game-20261207-1600.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Rank](https://make.fun/badge/best-soccer-game-20261207-1600/JuniHermawan/sunset-strikers/rank.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)
[![Reward](https://make.fun/badge/best-soccer-game-20261207-1600/JuniHermawan/sunset-strikers/reward.svg)](https://make.fun/bounty/best-soccer-game-20261207-1600)

A 5-a-side arcade soccer game, built for make.fun's **"Make the best soccer game"** bounty ($100 in USDC).

**Sunset Strikers** (orange) take on the **Harbor Blues** (blue) in a two-minute match on a striped pitch at golden hour. You control the Striker nearest the ball — control switches automatically — and shape the move: pass to the open teammate, sprint past your marker (it costs stamina), and shoot when the goal opens up. The goalkeeper tracks the ball and dives at shots; the crowd jumps and roars when the ball crosses the line.

## How to play

| Key | Action |
| --- | --- |
| WASD / arrow keys | Move |
| Space | Pass to the best-placed teammate |
| J, X, K, or click | Shoot (click aims the shot) |
| Shift | Sprint (drains stamina) |
| P / Esc | Pause |
| Enter / R | Kick off, play again |

## Play it

```sh
node serve.ts
# open http://localhost:8080
```

No build step, no network requests: `game/` is plain static files (HTML + ES modules, canvas 2D, synthesised WebAudio sounds) that run from any static server.

## Layout

- `game/index.html` — the page
- `game/src/config.js` — tuning, teams, palette
- `game/src/random.js` — seeded RNG (deterministic matches and screenshots)
- `game/src/audio.js` — synthesised whistle, kick, cheer and groan
- `game/src/input.js` — keyboard and pointer input
- `game/src/pitch.js` — pitch geometry, goals, wall bounces
- `game/src/ball.js` — ball physics, shots that rise, passes that travel
- `game/src/players.js` — squads, movement, AI (support runs, pressing, goalkeeping)
- `game/src/match.js` — phases, clock, score, tackling, kickoffs, full time
- `game/src/render.js` — stands and crowd, pitch markings, kits, scoreboard, screens
- `game/src/shots.js` — deterministic screenshot scenes (`?shot=start|play|end&seed=N`)
- `game/src/main.js` — boot and the fixed-step game loop
- `main.ts` — hands the game in (copies `game/` + `screenshots/`, writes `dossier.json`)
- `screenshots/` — real renders of the game in a browser

## License

MIT — see [LICENSE](LICENSE).
