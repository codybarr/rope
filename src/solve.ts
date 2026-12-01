/**
 * A tiny replay solver used to prove every level can be beaten.
 *
 * A solution is a list of steps. Each step offers several candidate input
 * sequences ("acts"), usually a grid of aim points and timings. The solver
 * tries them depth-first on cloned game states and backtracks when a later
 * step fails, so the physics, not a human, decides whether a line works.
 */
import { type BoltKind, Game, type Input, STEP } from "./game";
import type { LevelDef } from "./levels";

export const DT = STEP;

type Num = number | ((g: Game) => number);
type Point = [number, number] | ((g: Game) => [number, number]);

export interface Act {
  /** Horizontal input: -1, 0 or 1. */
  dir?: Num;
  /** 1 reels in, -1 lets out. */
  reel?: number;
  /** Pressed on the first frame, or every frame the function says so. */
  jump?: boolean | ((g: Game) => boolean);
  fire?: Point;
  release?: boolean;
  /** Load this bolt type before acting. */
  bolt?: BoltKind;
  /** Max seconds to hold this input. */
  t: number;
  /** Stop holding early once this is true. */
  until?: (g: Game) => boolean;
}

export interface Step {
  name: string;
  options: Act[][];
  /** Must hold after the step for it to count. Defaults to "still alive". */
  ok?: (g: Game) => boolean;
}

const val = (v: Num | undefined, g: Game) => (typeof v === "function" ? v(g) : (v ?? 0));

/** Run one act on g in place. Returns false if the player died. */
export function runAct(g: Game, a: Act): boolean {
  const steps = Math.ceil(a.t / DT);
  if (a.bolt) g.selectBolt(a.bolt);
  const fire = typeof a.fire === "function" ? a.fire(g) : a.fire;
  for (let i = 0; i < steps; i++) {
    if (a.until?.(g)) break;
    const dir = Math.sign(val(a.dir, g));
    const input: Input = {
      left: dir < 0,
      right: dir > 0,
      up: (a.reel ?? 0) > 0,
      down: (a.reel ?? 0) < 0,
      jump: typeof a.jump === "function" ? a.jump(g) : i === 0 && !!a.jump,
      fire: i === 0 && !!fire,
      release: i === 0 && !!a.release,
      aimX: fire ? fire[0] : g.player.x + g.player.facing,
      aimY: fire ? fire[1] : g.player.y,
    };
    g.step(DT, input);
    g.events.length = 0;
    if (g.status !== "playing") break;
  }
  return g.status !== "dead";
}

export interface SolveResult {
  won: boolean;
  /** Index of the first step no option could get past, when not won. */
  stuckAt: number;
  stuckName?: string;
  game: Game;
}

export function solve(def: LevelDef, steps: Step[], maxTries = 4): SolveResult {
  let deepest = -1;
  let deepestGame = new Game(def);
  const rec = (g: Game, i: number): Game | null => {
    if (g.status === "won") return g;
    if (i > deepest) {
      deepest = i;
      deepestGame = g;
    }
    if (i >= steps.length) return null;
    const step = steps[i]!;
    let tries = 0;
    for (const acts of step.options) {
      const h = g.clone();
      let alive = true;
      for (const a of acts) {
        alive = runAct(h, a);
        if (!alive || h.status === "won") break;
      }
      if (!alive) continue;
      if (h.status === "won") return h;
      if (!(step.ok ?? (() => true))(h)) continue;
      const r = rec(h, i + 1);
      if (r) return r;
      if (++tries >= maxTries) break;
    }
    return null;
  };
  const won = rec(new Game(def), 0);
  return {
    won: !!won,
    stuckAt: won ? -1 : deepest,
    stuckName: won ? undefined : steps[deepest]?.name,
    game: won ?? deepestGame,
  };
}

// ------------------------------------------------------------------ helpers

export const range = (a: number, b: number, step: number) => {
  const out: number[] = [];
  for (let v = a; v <= b + 1e-9; v += step) out.push(Math.round(v * 1000) / 1000);
  return out;
};

const settled = (g: Game) => g.player.grounded && Math.abs(g.player.vx) < 0.05;
const free = (g: Game) => !g.bolt;

/** A crate sits right in front of the player, at their height. */
const crateAhead = (g: Game, dir: number) =>
  g.crates.some(
    (c) => Math.abs(c.y - g.player.y) < 0.6 && (c.x - g.player.x) * dir > 0 && (c.x - g.player.x) * dir < 1.05,
  );

/** A one-tile step right in front of the player, low enough to hop. */
const stepAhead = (g: Game, dir: number) => {
  const p = g.player;
  const tx = Math.floor(p.x + dir * (p.w / 2 + 0.12));
  return (
    g.isSolid(tx, Math.floor(p.y - 0.3)) &&
    !g.isSolid(tx, Math.floor(p.y + 0.7)) &&
    !g.isSolid(tx, Math.floor(p.y + 1.6))
  );
};

/** Walk to x on the current floor (hopping over crates and low steps) and stand still. */
export const walk = (x: number): Act[] => [
  {
    dir: (g) => (Math.abs(g.player.x - x) < 0.12 ? 0 : x - g.player.x),
    jump: (g) => crateAhead(g, Math.sign(x - g.player.x)) || stepAhead(g, Math.sign(x - g.player.x)),
    t: 6,
    until: (g) => Math.abs(g.player.x - x) < 0.12,
  },
  { t: 0.6, until: settled },
];

/** Wait for the bolt to come home and the player to stop. */
export const idle = (t = 1.5): Act => ({ t, until: (g) => free(g) && settled(g) });

/**
 * Find an aim point whose predicted shot (the same dotted preview a player
 * sees) hits the given tile or crate from where the player stands now.
 */
export function aimFor(g: Game, target: { tile: [number, number] } | { crate: number }): [number, number] | null {
  const [cx, cy] =
    "tile" in target
      ? [target.tile[0] + 0.5, target.tile[1] + 0.5]
      : [g.crates[target.crate]!.x, g.crates[target.crate]!.y];
  for (const lift of [0, 0.2, 0.4, 0.6, 0.8, 1, 1.3, 1.6, 2]) {
    for (const ox of [0, -0.3, 0.3, -0.42, 0.42]) {
      for (const oy of [0, 0.3, -0.3, 0.42, -0.42]) {
        const ax = cx + ox;
        const ay = cy + oy + lift;
        const pr = g.predictShot(ax, ay);
        const hit =
          "tile" in target
            ? pr.tile?.[0] === target.tile[0] && pr.tile?.[1] === target.tile[1]
            : pr.crate === target.crate;
        if (hit) return [ax, ay];
      }
    }
  }
  return null;
}

const aimCache = new Map<string, [number, number] | null>();

/** Aim at the tile under a point using the preview, remembering answers per spot. */
const aimTile =
  (x: number, y: number) =>
  (g: Game): [number, number] => {
    const tile: [number, number] = [Math.floor(x), Math.floor(y)];
    const key = `${g.def.name}|${g.player.x.toFixed(2)},${g.player.y.toFixed(2)}|${tile}`;
    if (!aimCache.has(key)) aimCache.set(key, aimFor(g, { tile }));
    return aimCache.get(key) ?? [x, y];
  };

/** Fire at a point and wait for the bolt to land somewhere. */
export const fireAt = (p: Point): Act[] => [
  { fire: p, t: 0.01 },
  { t: 1.2, until: (g) => g.bolt?.state !== "flying" },
];

/** Shoot a rune target (by tile, aiming with the preview) and wait for the bolt to return. */
export const shootTarget = (x: number, y: number): Act[] => [
  ...fireAt((g) => aimFor(g, { tile: [Math.floor(x), Math.floor(y)] }) ?? [x, y]),
  idle(),
];

/** Hook a crate, reel it in for `reel` seconds, let go. */
export const pullCrate = (id: number, reel: number): Act[] => [
  ...fireAt((g) => aimFor(g, { crate: id }) ?? [g.crates[id]!.x, g.crates[id]!.y]),
  { reel: 1, t: reel },
  { release: true, t: 0.01 },
  { t: 2, until: (g) => free(g) && settled(g) && g.crates[id]!.grounded },
];

/** Push crate `id` along the floor until its center reaches x. */
export const pushCrate = (id: number, x: number): Act[] => {
  const c = (g: Game) => g.crates[id]!;
  const side = (g: Game) => Math.sign(x - c(g).x) || 1;
  return [
    // Get behind the crate (jumping over it if it is in the way).
    {
      dir: (g) => c(g).x - side(g) * 0.9 - g.player.x,
      // On the wrong side? Hop over the crate instead of shoving it backward.
      jump: (g) => Math.sign(g.player.x - c(g).x) === side(g) && Math.abs(g.player.x - c(g).x) < 1.3,
      t: 4,
      until: (g) => Math.abs(g.player.x - (c(g).x - side(g) * 0.78)) < 0.1,
    },
    { dir: (g) => side(g), t: 6, until: (g) => Math.abs(c(g).x - x) < 0.15 },
    { t: 0.5, until: settled },
  ];
};

/**
 * Swing: fire at an anchor, optionally reel in, then either push toward dir
 * or pump with the swing (push the way you're already moving, to build
 * height from a dead hang), let go at `rel` seconds and drift toward dir.
 */
export const swingAct = (aim: Point, dir: number, reel: number, rel: number, pump = false, still = false): Act[] => [
  // `still`: stand still until the bolt bites and the reel-in is done, instead of running off the edge.
  { fire: typeof aim === "function" ? aim : aimTile(aim[0], aim[1]), dir: still ? 0 : dir, t: 0.01 },
  { dir: still ? 0 : dir, t: 1.2, until: (g) => g.bolt?.state !== "flying" },
  { dir: still ? 0 : dir, reel: 1, t: reel },
  { dir: pump ? (g) => Math.sign(g.player.vx) || dir : dir, t: Math.max(0, rel - reel) },
  { release: true, dir, t: 0.01 },
  { dir, t: 3, until: (g) => g.player.grounded },
  { t: 0.5, until: settled },
];

/**
 * Winch: fire a winch bolt at an anchor, steer toward dir while it hauls you in,
 * let go `rel` seconds after it bites and fly on, drifting toward dir.
 */
export const zipAct = (aim: Point, dir: number, rel: number, drift = dir): Act[] => [
  { bolt: "winch", fire: typeof aim === "function" ? aim : aimTile(aim[0], aim[1]), t: 0.01 },
  { t: 1.2, until: (g) => g.bolt?.state !== "flying" },
  { dir, t: rel, until: (g) => !g.roped },
  { release: true, dir: drift, t: 0.01 },
  { dir: drift, t: 3, until: (g) => g.player.grounded },
  { t: 0.5, until: settled },
];

/** A grid of winch zips from the current spot (optionally walking to each x first). */
export const zips = (xs: number[] | null, aims: [number, number][], dirs: number[], rels: number[], drift?: number) =>
  (xs ?? [NaN]).flatMap((x) =>
    aims.flatMap((aim) =>
      dirs.flatMap((dir) =>
        rels.map((rel) => [...(Number.isNaN(x) ? [] : walk(x)), ...zipAct(aim, dir, rel, drift ?? (dir || 1))]),
      ),
    ),
  );

/** One mid-air hop: winch toward an anchor, let go after `rel`, keep flying for `wait` (no landing). */
export const hopAct = (aim: Point, dir: number, rel: number, wait: number): Act[] => [
  { bolt: "winch", fire: typeof aim === "function" ? aim : aimTile(aim[0], aim[1]), dir, t: 0.01 },
  { dir, t: 1.2, until: (g) => g.bolt?.state !== "flying" },
  { dir, t: rel, until: (g) => !g.roped },
  { release: true, dir, t: 0.01 },
  { dir, t: wait, until: (g) => g.player.grounded },
];

export const hops = (aims: [number, number][], dirs: number[], rels: number[], waits: number[]) =>
  aims.flatMap((aim) => dirs.flatMap((dir) => rels.flatMap((rel) => waits.map((wait) => hopAct(aim, dir, rel, wait)))));

/** A grid of swings from the current spot. */
export const swings = (
  aims: [number, number][],
  dir: number,
  reels: number[],
  rels: number[],
  pump = false,
  still = false,
) => {
  const out: Act[][] = [];
  for (const aim of aims)
    for (const reel of reels) for (const rel of rels) out.push(swingAct(aim, dir, reel, rel, pump, still));
  return out;
};

/** Walk to the edge first (each x in turn), then swing. */
export const swingsFrom = (xs: number[], aims: [number, number][], dir: number, reels: number[], rels: number[]) =>
  [
    [false, false],
    [true, false],
    [false, true],
    [true, true],
  ].flatMap(([pump, still]) =>
    xs.flatMap((x) => swings(aims, dir, reels, rels, pump, still).map((acts) => [...walk(x), ...acts])),
  );

export const at =
  (x0: number, x1: number, y0 = -Infinity, y1 = Infinity) =>
  (g: Game) =>
    g.player.x >= x0 && g.player.x <= x1 && g.player.y >= y0 && g.player.y <= y1 && g.player.grounded;
