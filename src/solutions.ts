/**
 * A known winning line for every level, replayed by the solver in
 * solutions.test.ts. If a physics or level tweak breaks a level, its test
 * fails and names the step that no longer works.
 */
import type { Game } from "./game";
import {
  type Act,
  aimFor,
  at,
  fireAt,
  hops,
  pullCrate,
  pushCrate,
  range,
  shootTarget,
  type Step,
  swingsFrom,
  walk,
  zips,
} from "./solve";

/** Hop across a chain of anchors, firing at the next once past the current one. */
const chain = (hooks: [number, number][], lead: number, reel: number, releaseX: number): Act[] => {
  const acts: Act[] = [];
  hooks.forEach((h, i) => {
    acts.push(...fireAt(h), { dir: 1, reel: 1, t: reel });
    const next = hooks[i + 1];
    if (next) acts.push({ dir: 1, t: 3, until: (g) => g.player.x > h[0] + lead && g.player.vx > 0 });
  });
  acts.push(
    { dir: 1, t: 3, until: (g) => g.player.x > releaseX },
    { release: true, dir: 1, t: 0.01 },
    { dir: 1, t: 3, until: (g) => g.player.grounded },
  );
  return acts;
};

/** Still in the air above y: a mid-air hop that the next shot continues from. */
const airborne = (y: number) => (g: Game) => !g.player.grounded && g.player.y > y;

const grid = <T>(a: number[], b: number[], f: (x: number, y: number) => T) => a.flatMap((x) => b.map((y) => f(x, y)));

export const SOLUTIONS: Record<string, Step[]> = {
  "First Thread": [
    {
      name: "swing over the thorns",
      options: swingsFrom(
        [7.2, 5],
        range(14, 20, 1).map((x) => [x, 12.1]),
        1,
        range(0, 1, 0.2),
        range(0.6, 2.4, 0.1),
      ),
      ok: at(26, 33),
    },
    { name: "walk to the exit", options: [walk(27.5)] },
  ],

  "Dead Weight": [
    {
      name: "pull the crate down",
      options: range(0.4, 2.4, 0.2).map((r) => pullCrate(0, r)),
      ok: (g) => g.crates[0]!.y < 2.5,
    },
    { name: "push it onto the plate", options: [pushCrate(0, 16.5)], ok: (g) => g.plates[0]! },
    { name: "walk out", options: [walk(26.5)] },
  ],

  "Rotten Canopy": [
    {
      name: "chain across the rotten beams",
      options: grid(range(0, 4, 1), range(0, 0.6, 0.15), (lead, reel) => [
        ...walk(6.6),
        ...chain(
          [
            [10.8, 11.1],
            [19.8, 11.1],
            [28.8, 11.1],
            [36.8, 11.1],
          ],
          lead,
          reel,
          37.5,
        ),
      ]),
      ok: at(37, 43),
    },
    { name: "walk out", options: [walk(40.5)] },
  ],

  "Rune Lock": [
    { name: "shoot the rune target", options: [shootTarget(1.5, 1.5)], ok: (g) => g.toggles[0]! },
    {
      name: "swing up to the ledge",
      options: swingsFrom(
        [5, 8, 10],
        range(12.5, 15.5, 1).map((x) => [x, 10.1]),
        1,
        range(0, 1.2, 0.2),
        range(0.4, 2.4, 0.1),
      ),
      ok: at(19, 28, 6),
    },
    { name: "walk out", options: [walk(21.5)] },
  ],

  Counterweight: [
    { name: "shoot the violet target", options: [shootTarget(1.5, 6.5)], ok: (g) => g.toggles[1]! },
    {
      name: "pull the crate down",
      options: range(0.3, 2.1, 0.3).map((r) => pullCrate(0, r)),
      ok: (g) => g.crates[0]!.y < 7.5,
    },
    { name: "push it onto the plate", options: [pushCrate(0, 4.5)], ok: (g) => g.plates[0]! },
    {
      name: "swing across the pit",
      options: swingsFrom(
        [10, 10.8],
        [
          [21.5, 13.2],
          [22, 13.2],
          [22.5, 13.2],
        ],
        1,
        range(0, 1.2, 0.2),
        range(0.3, 2.6, 0.1),
      ),
      ok: at(28, 41),
    },
    { name: "walk out", options: [walk(39.5)] },
  ],

  "Long Reach": [
    {
      name: "swing up onto the pillar",
      options: swingsFrom(
        [6.6, 5],
        range(11.5, 14.5, 1).map((x) => [x, 13.1]),
        1,
        range(0, 1.4, 0.2),
        range(0.3, 2.6, 0.1),
      ),
      ok: at(20, 24, 9.9),
    },
    {
      name: "shoot the target from the pillar",
      options: [[...walk(23.3), ...shootTarget(34.5, 7.5)]],
      ok: (g) => g.toggles[0]!,
    },
    {
      name: "swing to the far ledge",
      options: swingsFrom(
        [23.4],
        range(28.5, 31.5, 1).map((x) => [x, 13.1]),
        1,
        range(0, 1.2, 0.2),
        range(0.3, 2.4, 0.1),
      ),
      ok: at(30, 38, 5.9),
    },
    { name: "walk out", options: [walk(41.5)] },
  ],

  Turnstile: [
    { name: "push the crate onto the plate", options: [pushCrate(0, 9.5)], ok: (g) => g.plates[0]! },
    { name: "slip between the gates", options: [walk(15.5)], ok: at(13, 17.5) },
    {
      name: "pull the crate off the plate",
      options: range(0.3, 2.1, 0.3).map((r) => pullCrate(0, r)),
      ok: (g) => !g.plates[0] && !g.isSolid(18, 1),
    },
    { name: "walk out", options: [walk(25.5)] },
  ],

  "Two Weights": [
    {
      name: "pull the first crate down",
      options: grid([10.5, 12, 13.5], range(0.3, 2.4, 0.3), (x, r) => [...walk(x), ...pullCrate(0, r)]),
      ok: (g) => g.crates[0]!.y < 2.5 && g.crates[0]!.x > 7.9,
    },
    { name: "push it onto the teal plate", options: [pushCrate(0, 12.5)], ok: (g) => g.plates[0]! },
    { name: "walk into the chamber", options: [walk(20.5)], ok: at(16, 27) },
    {
      name: "pull the second crate down",
      options: range(0.3, 2.4, 0.3).map((r) => pullCrate(1, r)),
      ok: (g) => g.crates[1]!.y < 2.5,
    },
    { name: "push it onto the violet plate", options: [pushCrate(1, 19.5)], ok: (g) => g.plates[1]! },
    { name: "walk out", options: [walk(32.5)] },
  ],

  "Hanging Garden": [
    {
      name: "swing to the island",
      options: grid(range(0, 3, 1), range(0, 0.6, 0.2), (lead, reel) =>
        range(18, 23, 1).map((rx) => [
          ...walk(6.6),
          ...chain(
            [
              [11, 12.1],
              [17, 12.1],
            ],
            lead,
            reel,
            rx,
          ),
        ]),
      ).flat(),
      ok: at(21, 25, 7.9),
    },
    {
      name: "shoot the rune from the island",
      options: [[...walk(24.5), ...shootTarget(37.5, 6.5)]],
      ok: (g) => g.toggles[0]!,
    },
    {
      name: "swing to the far ledge",
      options: grid(range(0, 3, 1), range(0, 0.6, 0.2), (lead, reel) =>
        range(34, 39, 1).map((rx) => [
          ...walk(24.6),
          ...chain(
            [
              [29, 12.1],
              [34, 12.1],
            ],
            lead,
            reel,
            rx,
          ),
        ]),
      ).flat(),
      ok: at(37, 42),
    },
    { name: "walk out", options: [walk(44.5)] },
  ],

  "The Well": [
    {
      name: "swing up to the first ledge",
      options: swingsFrom(
        [5.6, 4.5],
        [
          [10.5, 8.1],
          [11.5, 8.1],
        ],
        1,
        range(0.2, 1.6, 0.2),
        range(0.4, 2.6, 0.1),
      ),
      ok: at(15, 19, 5.9),
    },
    {
      name: "swing up the rotten beam",
      options: swingsFrom(
        [15.4, 16.5],
        [
          [6.5, 16.1],
          [7.5, 16.1],
        ],
        -1,
        range(0.2, 1.4, 0.2),
        range(0.3, 1.5, 0.1),
      ),
      ok: at(1, 6, 9.9),
    },
    {
      name: "swing up to the third ledge",
      options: swingsFrom(
        [2.5, 1.5, 3.5],
        [
          [10.5, 21.1],
          [11.5, 21.1],
        ],
        1,
        range(0.2, 1.6, 0.2),
        range(0.4, 2.6, 0.1),
      ),
      ok: at(15, 19, 17.9),
    },
    { name: "walk out", options: [walk(17.5)] },
  ],

  Bridgework: [
    { name: "shoot the rune to raise the bridge", options: [shootTarget(17.5, 9.5)], ok: (g) => g.toggles[0]! },
    {
      name: "pull the crate over the bridge",
      options: range(0.6, 3, 0.3).map((r) => [...walk(12.4), ...pullCrate(0, r)]),
      ok: (g) => g.crates[0]!.x < 22 && g.crates[0]!.y < 6,
    },
    { name: "push it onto the plate", options: [pushCrate(0, 6.5)], ok: (g) => g.plates[1]! },
    { name: "walk out", options: [walk(1.5)] },
  ],

  "Second Thoughts": [
    { name: "light the rune", options: [shootTarget(10.5, 8.5)], ok: (g) => g.toggles[0]! },
    {
      name: "swing to the island",
      options: swingsFrom(
        [12.6],
        range(15.5, 17.5, 1).map((x) => [x, 12.1]),
        1,
        range(0, 1.2, 0.2),
        range(0.3, 2.4, 0.1),
      ),
      ok: at(20, 24, 5.9),
    },
    {
      name: "put the rune out from the island",
      options: [[...walk(20.6), ...shootTarget(10.9, 8.5)]],
      ok: (g) => !g.toggles[0],
    },
    {
      name: "swing to the far ledge",
      options: swingsFrom(
        [23.6],
        range(27.5, 29.5, 1).map((x) => [x, 12.1]),
        1,
        range(0, 1.2, 0.2),
        range(0.3, 2.4, 0.1),
      ),
      ok: at(34, 37),
    },
    { name: "walk out", options: [walk(40.5)] },
  ],

  Ferryman: [
    {
      name: "drop the crate onto the plate in the pit",
      options: grid(range(0.2, 2.4, 0.1), [0, 0.2, 0.4], (r, hold) => [
        ...walk(9.4),
        ...fireAt((g) => aimFor(g, { crate: 0 }) ?? [g.crates[0]!.x, g.crates[0]!.y]),
        { reel: 1, t: r },
        { t: hold },
        { release: true, t: 0.01 },
        { t: 3, until: (g) => !g.bolt && g.crates[0]!.grounded },
      ]),
      ok: (g) => g.plates[0]!,
    },
    {
      name: "swing over the thorns",
      options: swingsFrom(
        [9.6],
        range(14.5, 16.5, 1).map((x) => [x, 12.1]),
        1,
        range(0, 1.2, 0.2),
        range(0.3, 2.4, 0.1),
      ),
      ok: at(21, 27),
    },
    { name: "walk out", options: [walk(30.5)] },
  ],

  Clockwork: [
    {
      name: "open the gold shutter",
      options: range(4.5, 16.5, 1).map((x) => [...walk(x), ...shootTarget(2.5, 9.5)]),
      ok: (g) => g.toggles[2]!,
    },
    { name: "stand on the violet plate", options: [walk(8.5)], ok: (g) => g.plates[1]! },
    {
      name: "pull the crate out of the alcove",
      options: range(0.3, 2.4, 0.3).map((r) => pullCrate(0, r)),
      ok: (g) => g.crates[0]!.x > 4,
    },
    { name: "push it onto the teal plate", options: [pushCrate(0, 14.5)], ok: (g) => g.plates[0]! && !g.plates[1] },
    {
      name: "swing over the thorns",
      options: swingsFrom(
        [18.6],
        range(23.5, 25.5, 1).map((x) => [x, 12.1]),
        1,
        range(0, 1.2, 0.2),
        range(0.3, 2.4, 0.1),
      ),
      ok: at(31, 34),
    },
    { name: "walk out", options: [walk(37.5)] },
  ],

  "Heart of the Ruins": [
    {
      name: "pull the crate off the shelf",
      options: range(0.3, 2.4, 0.3).map((r) => [...walk(11), ...pullCrate(0, r)]),
      ok: (g) => g.crates[0]!.y < 7.5,
    },
    { name: "push it onto the plate", options: [pushCrate(0, 14.5)], ok: (g) => g.plates[0]! },
    {
      name: "swing the rotten beams to the island",
      options: grid(range(0, 3, 1), range(0, 0.6, 0.2), (lead, reel) =>
        range(32, 37, 1).map((rx) => [
          ...walk(19.6),
          ...chain(
            [
              [23.9, 15.1],
              [29.9, 15.1],
            ],
            lead,
            reel,
            rx,
          ),
        ]),
      ).flat(),
      ok: at(34, 38, 6.9),
    },
    {
      name: "shoot the rune to raise the bridge",
      options: [[...walk(37.5), ...shootTarget(46.5, 7.5)]],
      ok: (g) => g.toggles[1]!,
    },
    {
      name: "cross and swing up to the exit",
      options: swingsFrom(
        [47.6, 48.5],
        range(47.5, 49.5, 1).map((x) => [x, 16.1]),
        1,
        range(0.2, 1.6, 0.2),
        range(0.3, 2.4, 0.1),
      ),
      ok: at(51, 55, 11.9),
    },
    { name: "walk out", options: [walk(53.5)] },
  ],

  "The Winch": [
    {
      name: "winch up to the first ledge",
      options: zips(
        [2, 3.5, 5.5],
        [
          [9.5, 9.1],
          [10.5, 9.1],
        ],
        [1, 0],
        range(0.1, 1.2, 0.05),
        1,
      ),
      ok: at(13, 19, 12),
    },
    {
      name: "winch up to the top",
      options: zips(
        [16.5, 15, 13.6],
        [
          [9.5, 17.1],
          [8.5, 17.1],
        ],
        [-1, 0],
        range(0.1, 1.2, 0.05),
        -1,
      ),
      ok: at(1, 7, 20),
    },
    { name: "walk out", options: [walk(3.5)] },
  ],

  "Rotten Flue": [
    {
      name: "winch up the low rotten beam",
      options: hops(
        [
          [4.5, 9.1],
          [5.5, 9.1],
        ],
        [0, 1],
        range(0.15, 0.9, 0.05),
        range(0, 0.5, 0.1),
      ).map((h) => [...walk(3.5), ...h]),
      ok: airborne(7.5),
    },
    {
      name: "catch the high rotten beam mid-flight",
      options: hops(
        [
          [10.5, 15.1],
          [11.5, 15.1],
        ],
        [0, 1, -1],
        range(0.1, 0.8, 0.05),
        range(0, 0.4, 0.1),
      ),
      ok: airborne(13.5),
    },
    {
      name: "winch onto the top ledge",
      options: zips(
        null,
        [
          [5.5, 21.1],
          [6.5, 21.1],
        ],
        [0, 1],
        range(0.05, 0.8, 0.05),
        1,
      ),
      ok: at(10, 15, 25),
    },
    { name: "walk out", options: [walk(12.5)] },
  ],

  Hatchway: [
    {
      name: "swing into the room",
      options: swingsFrom(
        [6.6, 5],
        range(13.5, 16.5, 1).map((x) => [x, 11.1]),
        1,
        range(0, 1.4, 0.2),
        range(0.3, 2.6, 0.1),
      ),
      ok: at(26, 31, 0, 5.9),
    },
    {
      name: "shoot the rune to open the hatch",
      options: range(26.5, 29.5, 1).map((x) => [...walk(x), ...shootTarget(30.5, 10.5)]),
      ok: (g) => g.toggles[0]!,
    },
    {
      name: "winch up through the hatch",
      options: zips(
        [25.5, 26.5, 27.5, 28.5],
        [
          [28.5, 16.1],
          [29.5, 16.1],
        ],
        [0, 1, -1],
        range(0.1, 1, 0.05),
        1,
      ),
      ok: at(25, 31, 14),
    },
    { name: "walk out", options: [walk(30.5)] },
  ],

  Dumbwaiter: [
    {
      name: "pull the crate off the shelf",
      options: [14, 16, 12].flatMap((x) => range(0.3, 2.4, 0.3).map((r) => [...walk(x), ...pullCrate(0, r)])),
      ok: (g) => g.crates[0]!.y < 6,
    },
    { name: "push it onto the plate", options: [pushCrate(0, 11.5)], ok: (g) => g.plates[0]! },
    {
      name: "winch through the hatch onto the rotten beam",
      options: [1, 0, -1].flatMap((drift) =>
        zips(
          [9, 8, 10, 13, 16, 18],
          [
            [13.5, 14.1],
            [14.5, 14.1],
          ],
          [1, 0, -1],
          range(0.1, 1, 0.05),
          drift,
        ),
      ),
      ok: at(12.5, 15.5, 14.9),
    },
    {
      name: "winch off the crumbling beam to the shelf",
      options: zips(
        null,
        [
          [12.5, 21.1],
          [13.5, 21.1],
        ],
        [0, -1],
        range(0.05, 0.8, 0.05),
        -1,
      ),
      ok: at(1, 8, 24),
    },
    { name: "walk out", options: [walk(3.5)] },
  ],

  Belfry: [
    {
      name: "swing over the pit",
      options: swingsFrom(
        [5.6, 4.5],
        range(9.5, 12.5, 1).map((x) => [x, 10.1]),
        1,
        range(0, 1.4, 0.2),
        range(0.3, 2.6, 0.1),
      ),
      ok: at(16, 25, 4.9),
    },
    {
      name: "shoot the rune to open the hatch",
      options: range(17.5, 23.5, 2).map((x) => [...walk(x), ...shootTarget(24.5, 13.5)]),
      ok: (g) => g.toggles[0]!,
    },
    {
      name: "winch through the hatch onto the rotten beam",
      options: [1, 0, -1].flatMap((drift) =>
        zips(
          [16.6, 17.5, 19, 21],
          [
            [14.5, 18.1],
            [15.5, 18.1],
          ],
          [0, -1, 1],
          range(0.1, 1, 0.05),
          drift,
        ),
      ),
      ok: at(13.5, 16.5, 18.9),
    },
    {
      name: "winch off the crumbling beam to the belfry",
      options: zips(
        null,
        [
          [12.5, 25.1],
          [13.5, 25.1],
        ],
        [0, -1],
        range(0.05, 0.8, 0.05),
        -1,
      ),
      ok: at(1, 8, 28),
    },
    { name: "walk out", options: [walk(3.5)] },
  ],
};
