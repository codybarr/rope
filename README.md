# Rope

A 2D side-scrolling physics puzzler rendered with three.js. You carry a grappling crossbow whose bolt only bites into **wood**: crossing a gap is simple, so every chamber is a puzzle about where, when, and in what order to shoot.

```bash
mise run start    # serve in the background via pitchfork: http://localhost:4317
mise run stop     # stop it
mise run logs     # follow its logs (also: status, restart)
mise run dev      # or run in the foreground with hot reload
mise run check    # test, lint, format check, type check
mise run fix      # apply formatting and safe lint fixes
```

## Controls

| Input           | Action                                                        |
| --------------- | ------------------------------------------------------------- |
| A / D           | walk, or pump your swing                                      |
| Mouse + click   | aim and fire the bolt (dotted preview shows where it lands)   |
| W / S           | reel in / let out rope                                        |
| Q               | switch between grapple and winch bolts (chamber XVI onward)   |
| Space           | jump; let go whenever you're tethered                         |
| Right-click / E | let go (Ctrl-click works too; so does clicking with no bolts) |
| R               | restart chamber                                               |
| Esc             | back to the home screen                                       |

**Debug level select:** on the home screen, press **D** to open a hidden chamber picker. Click a chamber, or type its number and press Enter. Debug runs show a badge and don't touch saved progress.

## Bolts

- **Grapple**: a plain rope. Reel it by hand with W/S and pump your swing with A/D.
- **Winch** (chambers XVI to XX): hauls you toward the anchor on its own, fast. Let go mid-haul and you keep the speed, so you fly up past the anchor; fire again before you land to chain climbs. Both bolts share the same bolt count.

## Code layout

- `src/game.ts`: all rules and physics (tile collision, rope constraint, bolts, crates, runes). No three.js, so it runs headless in tests.
- `src/levels.ts`: the 20 ASCII level maps and the tile legend (wood, rotten wood, crates, plates, rune targets, gates, inverted gates). A level with `winch: true` offers the winch bolt.
- `src/solutions.ts` + `src/solve.ts`: a winning line for every level, replayed against the real physics by `src/solutions.test.ts`. The solver searches aims (using the same shot preview the player sees) and swing timings, so if a tweak makes a level impossible, `mise run check` fails and names the step that broke.
- `src/render.ts`: three.js scene: procedural ruin textures, moss, vines, sun shafts, parallax backdrop.
- `src/main.ts`: home screen, debug picker, fixed-timestep loop, input, HUD.
- `src/audio.ts`: synthesized sound effects.

## Adding a level

1. Append a map to `LEVELS` in `src/levels.ts`.
2. Add its solution to `SOLUTIONS` in `src/solutions.ts` (steps like `walk`, `swingsFrom`, `zips`, `hops`, `shootTarget`, `pullCrate`, `pushCrate`).
3. Run `mise run check`: the level ships only once the solver beats it.
