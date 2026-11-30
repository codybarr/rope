# Tether Ruins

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

| Input           | Action                                                      |
| --------------- | ----------------------------------------------------------- |
| A / D           | walk, or pump your swing                                    |
| Mouse + click   | aim and fire the bolt (dotted preview shows where it lands) |
| W / S           | reel in / let out rope                                      |
| Space           | jump; let go while swinging                                 |
| Right-click / E | let go                                                      |
| R               | restart chamber                                             |
| 1–5             | jump to a chamber                                           |

## Code layout

- `src/game.ts`: all rules and physics (tile collision, rope constraint, bolts, crates, runes). No three.js, so it runs headless in tests.
- `src/levels.ts`: ASCII level maps and the tile legend. Add a level by appending to `LEVELS`.
- `src/render.ts`: three.js scene: procedural ruin textures, moss, vines, sun shafts, parallax backdrop.
- `src/main.ts`: fixed-timestep loop, input, HUD.
- `src/audio.ts`: synthesized sound effects.
