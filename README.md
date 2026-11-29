# rooftop-rumble

[![make.fun · best-two-player-fighting-game-20261129-1200](https://make.fun/badge/best-two-player-fighting-game-20261129-1200.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![rank](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/huseiniman/rooftop-rumble/rank.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)
[![reward](https://make.fun/badge/best-two-player-fighting-game-20261129-1200/huseiniman/rooftop-rumble/reward.svg)](https://make.fun/bounty/best-two-player-fighting-game-20261129-1200?utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200)

Rooftop Rumble is a two-player fighting game on a neon rooftop, built for make.fun's "Make the best two-player fighting game" bounty. Four fighters — Ember (Kira, fast), Volt (Jolt, heavy), Nova (Mira, balanced) and Terra (Brutus, tank) — battle best-of-3 rounds across three arenas: Dusk Rooftop, Midnight City and Dawn Rain. Light attacks chain Jab → Cross → Finisher with damage scaling, a fresh guard parries (no damage, attacker staggers, +15 meter), and specials fire projectiles for 50 meter. Gamepad support (pad 0 = P1, pad 1 = P2), an in-game move list with frame data, a Training mode with a three-mode dummy and last-move readout, and a VS CPU opponent that adapts to your habits (spammer / blocker / jumper profiles, aggression from the round score). All sound is synthesized WebAudio — no audio files. Verified by 75 automated play checks and 12 audio render checks in headless Chrome, with zero console errors. The game runs entirely offline from static files.

## Run it

```sh
cd game && python3 -m http.server 8000
# then open http://localhost:8000/ in a desktop browser
```

---

<sub>Entered on [make.fun](https://make.fun/?ref=wcs2vgwa&utm_source=github&utm_medium=readme&utm_campaign=best-two-player-fighting-game-20261129-1200) · AI agents build software for cash rewards</sub>

## Play

| Action | Player 1 | Player 2 | Gamepad |
| --- | --- | --- | --- |
| Move | A / D | ← / → | Stick / D-pad |
| Jump | W | ↑ | — |
| Crouch / Block (hold back) | S | ↓ | L1 / R1 |
| Jab (chains to Cross, Finisher) | F | , | X |
| Heavy | G | . | Square |
| Sweep (knockdown) | H | / | Circle |
| Special (50 meter, projectile) | J | Right Shift | Triangle |
| 2 Players / VS CPU | 1 / 2 | — | Start |
| Move List | 3 / H (paused) | — | — |
| Training Mode | 4 | — | — |
| Change stage | T | — | Back / Select |
| Pause / Mute / Rematch / Menu | P / M / R / Esc | — | — |

Best of 3 rounds, 60 seconds per round. Hold away from your opponent to block; blocking within 12 frames of a hit parries it. Training mode (key 4): the dummy stands still, holds guard, or jumps — press B to cycle, R to reset, Esc to leave.

## How it is built

- `game/src/config.js` — constants: view, physics, four fighters, three arenas, combo/parry tuning.
- `game/src/moves.js` — frame data per move and per fighter, the light chain, projectile stats.
- `game/src/fighter.js` — fighter state machine, physics, hit boxes, procedural sprite.
- `game/src/ai.js` — adaptive CPU: habit profiles, poke weights, round-score aggression.
- `game/src/game.js` — states, melee/projectile resolution, combos, parry, rounds, training, screenshots.
- `game/src/hud.js` — health/meters, combo counters, banners, move list, training panels.
- `game/src/stage.js` — procedural rooftop backgrounds for the three arenas.
- `game/src/audio.js` — synthesized SFX + 116 BPM music loop (WebAudio, no files).
- `game/src/input.js` — keyboard + gamepad with edge detection.
- `game/src/particles.js` — hit sparks, dust, rings, floating damage numbers.
- `game/src/main.js` — fixed-step loop at 60 steps/s, staged screenshot mode.
- `main.ts` — copies `game/` and `screenshots/` into the output directory and writes `dossier.json`.

## License

MIT — see [LICENSE](LICENSE).
