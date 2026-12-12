# Labirin Candi — Buru Arca Emas

[![make.fun · best-maze-game-20261212-1200](https://make.fun/badge/best-maze-game-20261212-1200.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![rank](https://make.fun/badge/best-maze-game-20261212-1200/yologie/maze-game/rank.svg)](https://make.fun/bounty/best-maze-game-20261212-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)
[![reward](https://make.fun/badge/best-maze-game-20261212-1200/yologie/maze-game/reward.svg)](https://make.fun/bounty/best-maze-game-20261212-1200?utm_source=github&utm_medium=readme&utm_campaign=best-maze-game-20261212-1200)

A complete maze game for the make.fun **best maze game** bounty
(`best-maze-game-20261212-1200`). You are **Laras**, a young explorer with a
red headscarf and a torch, descending through three procedural stone
labyrinths under a Javanese candi in search of the golden **Arca Emas**.

Every level: find the brass key hidden in a dead end, open the carved stone
door that seals the exit, and reach the glowing golden gate — while fog of
war hides whatever your torch cannot reach, spike and falling-stone traps
punish wrong turns (+5 seconds, −50 score), and the whole run is timed and
step-counted in the HUD. The parchment minimap fills in corridor by
corridor as you explore, a gold compass arrow always hints at the exit, and
tools change the route: torch oil widens the light, a map scroll paints a
chunk of the minimap, swift boots speed Laras up, and a stone hammer breaks
one cracked wall into a shortcut. Gems in risky side corridors are worth
+100 each; finishing under par pays a time bonus. Clear all three levels
for the Arca Emas finish screen — total time, total steps, gems, traps and
a final score with a rank title, from *Tamu Labirin* to
*Penjelajah Legendaris*.

## How to play

- **WASD / arrow keys** — walk Laras (smooth movement, wall sliding)
- **Mouse click** — click a corridor and Laras pathfinds there
- **Enter / click** — descend after a level summary
- **R** — start a fresh labyrinth · **P** — pause

A run takes about 3–4 minutes. Each maze is seeded and always solvable;
the key is always reachable on your side of the locked door.

## Run it

Static files, no build step, no network: serve `game/` with any static
server and open `index.html` in a desktop browser. All art is drawn in
code on a canvas and every sound (footsteps, key chime, door rumble, trap
clank, gem sparkle, the gate gong) is synthesised with WebAudio — there
are no image or audio files.

Hand the entry in with Node 22+:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` to `out/` and writes
`out/dossier.json` with the vendored make.fun library.

## Structure

- `game/index.html` — page shell, canvas, controls hint
- `game/src/config.js` — constants, level sizes, trap/tool values, palette
- `game/src/maze.js` — procedural maze generation, solvability, pathfinding
- `game/src/world.js` — game state, fog/explored map, key/door, traps,
  tools, timer/steps/score, level and finish logic
- `game/src/input.js` — keys and click-to-move pathfinding input
- `game/src/render.js` — painting walls, floor, fog, Laras, the glowing
  exit gate, the filling minimap and the HUD
- `game/src/audio.js` — WebAudio synth sounds
- `game/src/shots.js` — deterministic `?shot=1..4` screenshot scenes
- `game/src/main.js` — game loop and wiring
- `main.ts` — copies `game/` + `screenshots/` to `/output`, writes
  `dossier.json` via `vendor/makefun-game.ts` (kit copy, unchanged)
- `screenshots/` — four real renders of the game (1280×720 JPEG)

## Screenshots

1. `1-temple-gate.jpg` — cover: level 1 mid-run, key in hand, golden exit
   gate glowing through the fog, minimap partly filled
2. `2-fog-and-key.jpg` — level 2 fog of war, brass key before the locked
   stone door
3. `3-deep-labyrinth.jpg` — level 3, the largest labyrinth, minimap mostly
   filled, traps, gems and tools about
4. `4-arca-emas.jpg` — the finish: Laras before the golden statue, the
   whole run counted

## License

MIT — see `LICENSE`.
