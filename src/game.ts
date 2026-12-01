import type { LevelDef } from "./levels";

/** Tuning knobs. World units are tiles. */
export const T = {
  gravity: 32,
  moveSpeed: 6.5,
  groundAccel: 70,
  airAccel: 20,
  swingAccel: 20,
  ropeDrag: 0.15,
  jumpSpeed: 11.5,
  maxSpeed: 26,
  boltSpeed: 32,
  boltGravity: 9,
  maxRope: 15,
  minRope: 1.2,
  reelSpeed: 9,
  /** Winch bolt: how fast it hauls you toward the anchor, and how hard. */
  winchSpeed: 22,
  winchAccel: 140,
  crumbleTime: 1.5,
  crateFriction: 12,
};

const EPS = 1e-4;

/** Fixed simulation step. The aim preview must use the same one, or it lies. */
export const STEP = 1 / 120;

export type TileKind = "empty" | "stone" | "wood" | "rotten" | "thorns" | "plate" | "gate" | "target" | "exit";

export interface Tile {
  kind: TileKind;
  /** Rune channel for plates, gates, targets. */
  ch: number;
  /** Seconds until a rotten tile breaks; -1 when not triggered. */
  crumble: number;
  /** Gate: currently open. Plate: currently pressed. */
  on: boolean;
  /** Gate: inverted, so it closes while its channel is active. */
  inv: boolean;
}

export interface Body {
  x: number;
  y: number;
  w: number;
  h: number;
  vx: number;
  vy: number;
  grounded: boolean;
}

export interface Crate extends Body {
  id: number;
}

export type Anchor =
  | { kind: "tile"; tx: number; ty: number; x: number; y: number }
  | { kind: "crate"; crate: Crate; ox: number; oy: number };

/** Grapple: a plain rope you reel by hand. Winch: hauls you in on its own, fast. */
export type BoltKind = "grapple" | "winch";

export interface Bolt {
  kind: BoltKind;
  state: "flying" | "stuck" | "retracting";
  x: number;
  y: number;
  vx: number;
  vy: number;
  angle: number;
  anchor: Anchor | null;
}

export type GameEvent =
  | { type: "fire" }
  | { type: "stick"; x: number; y: number; crate: boolean; kind: BoltKind }
  | { type: "swap"; kind: BoltKind }
  | { type: "clank"; x: number; y: number }
  | { type: "target"; ch: number; on: boolean; x: number; y: number }
  | { type: "crumble"; tx: number; ty: number }
  | { type: "plate"; ch: number; on: boolean }
  | { type: "snap" }
  | { type: "range" }
  | { type: "release" }
  | { type: "jump" }
  | { type: "land"; x: number; y: number; speed: number }
  | { type: "death"; x: number; y: number }
  | { type: "win" };

export interface Input {
  left: boolean;
  right: boolean;
  up: boolean;
  down: boolean;
  jump: boolean;
  fire: boolean;
  release: boolean;
  /** Switch to the other bolt type (levels with the winch only). */
  swap?: boolean;
  aimX: number;
  aimY: number;
}

export type ShotResult = "hook" | "target" | "miss" | "range";

export interface ShotPrediction {
  /** Flight path as flat [x0, y0, x1, y1, ...]. */
  points: number[];
  result: ShotResult;
  /** Rune channel, when the shot hits a target. */
  ch: number;
  /** The tile the bolt would hit, if any. */
  tile?: [number, number];
  /** The crate the bolt would hit, if any. */
  crate?: number;
}

type BoltHit = { kind: "crate"; crate: Crate } | { kind: "tile"; tx: number; ty: number; tile: Tile | null };

interface Pos {
  x: number;
  y: number;
  t: Tile;
}

const overlaps = (a: Body, b: Body) =>
  Math.abs(a.x - b.x) < (a.w + b.w) / 2 - EPS && Math.abs(a.y - b.y) < (a.h + b.h) / 2 - EPS;

const overlapsRect = (b: Body, x: number, y: number, w: number, h: number) =>
  b.x - b.w / 2 < x + w && b.x + b.w / 2 > x && b.y - b.h / 2 < y + h && b.y + b.h / 2 > y;

const approach = (v: number, target: number, step: number) =>
  v < target ? Math.min(target, v + step) : Math.max(target, v - step);

export class Game {
  readonly def: LevelDef;
  readonly w: number;
  readonly h: number;
  /** tiles[y][x], y grows upward. */
  readonly tiles: Tile[][] = [];
  readonly player: Body & { facing: number };
  readonly crates: Crate[] = [];
  bolt: Bolt | null = null;
  /** The bolt type the next shot will use. */
  boltKind: BoltKind = "grapple";
  ropeLength = 0;
  shotsLeft: number;
  toggles = [false, false, false];
  plates = [false, false, false];
  status: "playing" | "dead" | "won" = "playing";
  statusTime = 0;
  time = 0;
  events: GameEvent[] = [];

  private blockedTime = 0;
  private plateTiles: Pos[] = [];
  private gateTiles: Pos[] = [];
  private rottenTiles: Pos[] = [];
  private thornTiles: Pos[] = [];
  private exitTiles: Pos[] = [];

  constructor(def: LevelDef) {
    this.def = def;
    this.shotsLeft = def.shots ?? Infinity;
    const rows = def.map;
    this.h = rows.length;
    this.w = Math.max(...rows.map((r) => r.length));
    let start = { x: 1.5, y: 1.45 };

    for (let y = 0; y < this.h; y++) {
      const row = rows[this.h - 1 - y]!;
      const line: Tile[] = [];
      for (let x = 0; x < this.w; x++) {
        const c = row[x] ?? ".";
        const t: Tile = { kind: "empty", ch: 0, crumble: -1, on: false, inv: false };
        const pos = { x, y, t };
        if (c === "#") t.kind = "stone";
        else if (c === "W") t.kind = "wood";
        else if (c === "~") {
          t.kind = "rotten";
          this.rottenTiles.push(pos);
        } else if (c === "^") {
          t.kind = "thorns";
          this.thornTiles.push(pos);
        } else if (c === "E") {
          t.kind = "exit";
          this.exitTiles.push(pos);
        } else if (c === "P") start = { x: x + 0.5, y: y + 0.45 };
        else if (c === "C") {
          this.crates.push({
            id: this.crates.length,
            x: x + 0.5,
            y: y + 0.45,
            w: 0.9,
            h: 0.9,
            vx: 0,
            vy: 0,
            grounded: false,
          });
        } else if ("abc".includes(c)) {
          t.kind = "plate";
          t.ch = "abc".indexOf(c);
          this.plateTiles.push(pos);
        } else if ("xyzXYZ".includes(c)) {
          t.kind = "gate";
          t.ch = "xyz".indexOf(c.toLowerCase());
          t.inv = c !== c.toLowerCase();
          t.on = t.inv;
          this.gateTiles.push(pos);
        } else if ("qrs".includes(c)) {
          t.kind = "target";
          t.ch = "qrs".indexOf(c);
        }
        line.push(t);
      }
      this.tiles.push(line);
    }
    this.player = { x: start.x, y: start.y, w: 0.6, h: 0.9, vx: 0, vy: 0, grounded: false, facing: 1 };
  }

  tile(x: number, y: number): Tile | null {
    if (x < 0 || y < 0 || x >= this.w || y >= this.h) return null;
    return this.tiles[y]![x]!;
  }

  /** Out of bounds is solid on the sides and above, open below (a fatal fall). */
  isSolid(x: number, y: number): boolean {
    const t = this.tile(x, y);
    if (!t) return y >= 0;
    switch (t.kind) {
      case "stone":
      case "wood":
      case "rotten":
      case "target":
        return true;
      case "gate":
        return !t.on;
      default:
        return false;
    }
  }

  channelActive(ch: number) {
    return this.plates[ch]! || this.toggles[ch]!;
  }

  /** An independent copy of the whole game state, for search and replays. */
  clone(): Game {
    return Object.setPrototypeOf(structuredClone(this), Game.prototype);
  }

  get roped() {
    return this.bolt?.state === "stuck";
  }

  anchorPos(a: Anchor): { x: number; y: number } {
    return a.kind === "tile" ? { x: a.x, y: a.y } : { x: a.crate.x, y: a.crate.y };
  }

  // ---------------------------------------------------------------- step

  step(dt: number, input: Input) {
    this.time += dt;
    if (this.status !== "playing") {
      this.statusTime += dt;
      return;
    }
    const p = this.player;
    p.facing = input.aimX >= p.x ? 1 : -1;

    if (input.swap) this.selectBolt(this.boltKind === "grapple" ? "winch" : "grapple");
    if (input.release) this.release();
    if (input.fire) this.fire(input.aimX, input.aimY);
    if (input.jump) {
      // While tethered, Space always lets go (on the ground too); otherwise it jumps.
      if (this.roped) this.release();
      else if (p.grounded) {
        p.vy = T.jumpSpeed;
        p.grounded = false;
        this.events.push({ type: "jump" });
      }
    }

    this.stepPlayer(dt, input);
    this.stepCrates(dt);
    this.stepRope(dt, input);
    this.stepBolt(dt);
    this.stepWorld(dt);
    this.checkPlayer();
  }

  fire(aimX: number, aimY: number) {
    // Out of bolts, a click still lets go of the rope, so you're never stuck tethered.
    if (this.shotsLeft <= 0 && this.roped) return this.release();
    if (this.shotsLeft <= 0 || this.bolt?.state === "flying") return;
    const m = this.muzzle(aimX, aimY);
    this.bolt = {
      kind: this.boltKind,
      state: "flying",
      x: m.x,
      y: m.y,
      vx: m.ux * T.boltSpeed,
      vy: m.uy * T.boltSpeed,
      angle: Math.atan2(m.uy, m.ux),
      anchor: null,
    };
    this.shotsLeft--;
    this.blockedTime = 0;
    this.events.push({ type: "fire" });
  }

  /** Load a bolt type for the next shot. The winch only exists where the level allows it. */
  selectBolt(kind: BoltKind) {
    if (kind === this.boltKind || (kind === "winch" && !this.def.winch)) return;
    this.boltKind = kind;
    this.events.push({ type: "swap", kind });
  }

  release() {
    const b = this.bolt;
    if (!b || b.state === "retracting") return;
    b.state = "retracting";
    b.anchor = null;
    this.events.push({ type: "release" });
  }

  /** Where the bolt leaves the crossbow, and the unit aim direction. */
  muzzle(aimX: number, aimY: number) {
    const p = this.player;
    const sx = p.x;
    const sy = p.y + 0.12;
    const dx = aimX - sx;
    const dy = aimY - sy;
    const d = Math.hypot(dx, dy) || 1;
    const ux = dx / d;
    const uy = dy / d;
    let x = sx + ux * 0.45;
    let y = sy + uy * 0.45;
    if (this.isSolid(Math.floor(x), Math.floor(y))) {
      x = sx;
      y = sy;
    }
    return { x, y, ux, uy };
  }

  /** Simulate a shot without side effects, for the aim preview. */
  predictShot(aimX: number, aimY: number): ShotPrediction {
    const m = this.muzzle(aimX, aimY);
    const s = { x: m.x, y: m.y, vx: m.ux * T.boltSpeed, vy: m.uy * T.boltSpeed };
    const points = [s.x, s.y];
    for (let i = 0; i < 4 / STEP; i++) {
      const res = this.advanceBolt(s, STEP);
      points.push(s.x, s.y);
      if (res === "range") return { points, result: "range", ch: 0 };
      if (res) {
        if (res.kind === "crate") return { points, result: "hook", ch: 0, crate: res.crate.id };
        const k = res.tile?.kind;
        const tile: [number, number] = [res.tx, res.ty];
        if (k === "wood" || k === "rotten") return { points, result: "hook", ch: 0, tile };
        if (k === "target") return { points, result: "target", ch: res.tile!.ch, tile };
        return { points, result: "miss", ch: 0, tile };
      }
    }
    return { points, result: "range", ch: 0 };
  }

  // ---------------------------------------------------------------- bodies

  private stepPlayer(dt: number, input: Input) {
    const p = this.player;
    const dir = (input.right ? 1 : 0) - (input.left ? 1 : 0);
    p.vy -= T.gravity * dt;

    if (p.grounded) {
      p.vx = approach(p.vx, dir * T.moveSpeed, T.groundAccel * dt);
    } else if (this.roped) {
      p.vx += dir * T.swingAccel * dt;
      const k = 1 - T.ropeDrag * dt;
      p.vx *= k;
      p.vy *= k;
    } else if (dir !== 0 && (Math.sign(p.vx) !== dir || Math.abs(p.vx) < T.moveSpeed)) {
      p.vx += dir * T.airAccel * dt;
    }

    const sp = Math.hypot(p.vx, p.vy);
    if (sp > T.maxSpeed) {
      p.vx *= T.maxSpeed / sp;
      p.vy *= T.maxSpeed / sp;
    }

    const wasGrounded = p.grounded;
    const fallSpeed = -p.vy;
    p.grounded = false;
    if (this.moveX(p, p.vx * dt, this.crates, true)) p.vx = 0;
    if (this.moveY(p, p.vy * dt, this.crates)) {
      if (p.vy < 0) {
        p.grounded = true;
        if (!wasGrounded && fallSpeed > 8) {
          this.events.push({ type: "land", x: p.x, y: p.y - p.h / 2, speed: fallSpeed });
        }
      }
      p.vy = 0;
    }
  }

  private stepCrates(dt: number) {
    for (const c of this.crates) {
      c.vy -= T.gravity * dt;
      if (c.grounded) c.vx *= Math.exp(-T.crateFriction * dt);
      const others: Body[] = [...this.crates, this.player];
      c.grounded = false;
      if (this.moveX(c, c.vx * dt, others)) c.vx = 0;
      if (this.moveY(c, c.vy * dt, others)) {
        if (c.vy < 0) c.grounded = true;
        c.vy = 0;
      }
    }
  }

  private stepRope(dt: number, input: Input) {
    const b = this.bolt;
    if (b?.state !== "stuck" || !b.anchor) return;
    const p = this.player;
    const a = this.anchorPos(b.anchor);
    const dx = p.x - a.x;
    const dy = p.y - a.y;
    const dist = Math.hypot(dx, dy) || 1e-6;

    if (b.kind === "winch") {
      if (b.anchor.kind === "tile") {
        // Haul the player toward the anchor; their speed survives letting go.
        if (dist > T.minRope + 0.05) {
          const ux = -dx / dist;
          const uy = -dy / dist;
          const vin = p.vx * ux + p.vy * uy;
          const add = Math.min(Math.max(0, T.winchSpeed - vin), T.winchAccel * dt);
          p.vx += ux * add;
          p.vy += uy * add;
        }
        this.ropeLength = Math.max(T.minRope, Math.min(this.ropeLength, dist));
      } else this.ropeLength = Math.max(T.minRope, Math.min(this.ropeLength, dist) - T.winchSpeed * dt);
    } else {
      if (input.up) this.ropeLength = Math.max(T.minRope, Math.min(this.ropeLength, dist) - T.reelSpeed * dt);
      if (input.down) this.ropeLength = Math.min(T.maxRope, this.ropeLength + T.reelSpeed * dt);
    }

    // Fixed anchors snap if stone gets between you and the bolt.
    if (b.anchor.kind === "tile" && this.ropeBlocked(p.x, p.y, a.x, a.y, b.anchor.tx, b.anchor.ty)) {
      this.blockedTime += dt;
      if (this.blockedTime > 0.12) {
        this.release();
        this.events.push({ type: "snap" });
        return;
      }
    } else this.blockedTime = 0;

    if (dist <= this.ropeLength) return;
    const nx = dx / dist;
    const ny = dy / dist;
    const excess = dist - this.ropeLength;

    if (b.anchor.kind === "tile") {
      this.moveX(p, -nx * excess, this.crates);
      this.moveY(p, -ny * excess, this.crates);
      const vr = p.vx * nx + p.vy * ny;
      if (vr > 0) {
        p.vx -= vr * nx;
        p.vy -= vr * ny;
      }
    } else {
      // Tug of war: whoever is braced on the ground moves less.
      const c = b.anchor.crate;
      const mp = p.grounded ? 0.15 : 1;
      const mc = c.grounded ? 0.6 : 1;
      const wp = mp / (mp + mc);
      const wc = mc / (mp + mc);
      this.moveX(p, -nx * excess * wp, this.crates);
      this.moveY(p, -ny * excess * wp, this.crates);
      const others = [...this.crates, p];
      this.moveX(c, nx * excess * wc, others);
      this.moveY(c, ny * excess * wc, others);
      const vr = (p.vx - c.vx) * nx + (p.vy - c.vy) * ny;
      if (vr > 0) {
        p.vx -= vr * nx * wp;
        p.vy -= vr * ny * wp;
        c.vx += vr * nx * wc;
        c.vy += vr * ny * wc;
      }
    }
  }

  private ropeBlocked(px: number, py: number, ax: number, ay: number, atx: number, aty: number) {
    const d = Math.hypot(ax - px, ay - py);
    for (let s = 0.45; s < d - 0.35; s += 0.15) {
      const tx = Math.floor(px + ((ax - px) * s) / d);
      const ty = Math.floor(py + ((ay - py) * s) / d);
      if (tx === atx && ty === aty) continue;
      if (this.isSolid(tx, ty)) return true;
    }
    return false;
  }

  // ---------------------------------------------------------------- bolt

  private stepBolt(dt: number) {
    const b = this.bolt;
    if (!b) return;
    const p = this.player;

    if (b.state === "retracting") {
      const dx = p.x - b.x;
      const dy = p.y + 0.12 - b.y;
      const d = Math.hypot(dx, dy);
      const sp = 45 * dt;
      if (d < sp + 0.3) {
        this.bolt = null;
        return;
      }
      b.x += (dx / d) * sp;
      b.y += (dy / d) * sp;
      b.angle = Math.atan2(-dy, -dx);
      return;
    }

    if (b.state === "stuck") {
      if (b.anchor?.kind === "crate") {
        b.x = b.anchor.crate.x + b.anchor.ox;
        b.y = b.anchor.crate.y + b.anchor.oy;
      }
      return;
    }

    const res = this.advanceBolt(b, dt);
    b.angle = Math.atan2(b.vy, b.vx);
    if (!res) return;
    if (res === "range") {
      b.state = "retracting";
      this.events.push({ type: "range" });
      return;
    }
    if (res.kind === "crate") {
      const c = res.crate;
      b.state = "stuck";
      b.anchor = {
        kind: "crate",
        crate: c,
        ox: Math.max(-0.45, Math.min(0.45, b.x - c.x)),
        oy: Math.max(-0.45, Math.min(0.45, b.y - c.y)),
      };
      this.ropeLength = Math.min(T.maxRope, Math.hypot(p.x - c.x, p.y - c.y));
      this.events.push({ type: "stick", x: b.x, y: b.y, crate: true, kind: b.kind });
      return;
    }
    const t = res.tile;
    if (t && (t.kind === "wood" || t.kind === "rotten")) {
      b.state = "stuck";
      b.anchor = { kind: "tile", tx: res.tx, ty: res.ty, x: b.x, y: b.y };
      this.ropeLength = Math.min(T.maxRope, Math.hypot(p.x - b.x, p.y - b.y));
      if (t.kind === "rotten" && t.crumble < 0) t.crumble = T.crumbleTime;
      this.events.push({ type: "stick", x: b.x, y: b.y, crate: false, kind: b.kind });
    } else if (t && t.kind === "target") {
      this.toggles[t.ch] = !this.toggles[t.ch];
      b.state = "retracting";
      this.events.push({ type: "target", ch: t.ch, on: this.toggles[t.ch]!, x: res.tx + 0.5, y: res.ty + 0.5 });
    } else {
      b.state = "retracting";
      this.events.push({ type: "clank", x: b.x, y: b.y });
    }
  }

  /** Advance a bolt-like projectile. Leaves s at the last free position on a hit. */
  private advanceBolt(s: { x: number; y: number; vx: number; vy: number }, dt: number): BoltHit | "range" | null {
    s.vy -= T.boltGravity * dt;
    const sp = Math.hypot(s.vx, s.vy);
    const n = Math.max(1, Math.ceil((sp * dt) / 0.08));
    const h = dt / n;
    const p = this.player;
    for (let i = 0; i < n; i++) {
      const nx = s.x + s.vx * h;
      const ny = s.y + s.vy * h;
      const hit = this.boltHitAt(nx, ny);
      if (hit) return hit;
      s.x = nx;
      s.y = ny;
      if (Math.hypot(nx - p.x, ny - p.y) > T.maxRope || ny < -3) return "range";
    }
    return null;
  }

  private boltHitAt(x: number, y: number): BoltHit | null {
    for (const c of this.crates) {
      if (Math.abs(x - c.x) < c.w / 2 && Math.abs(y - c.y) < c.h / 2) return { kind: "crate", crate: c };
    }
    const tx = Math.floor(x);
    const ty = Math.floor(y);
    if (!this.isSolid(tx, ty)) return null;
    return { kind: "tile", tx, ty, tile: this.tile(tx, ty) };
  }

  // ---------------------------------------------------------------- world

  private stepWorld(dt: number) {
    const p = this.player;

    // Standing on rotten wood starts it crumbling.
    if (p.grounded) {
      const fy = Math.floor(p.y - p.h / 2 - 0.05);
      for (let fx = Math.floor(p.x - p.w / 2 + EPS); fx <= Math.floor(p.x + p.w / 2 - EPS); fx++) {
        const t = this.tile(fx, fy);
        if (t?.kind === "rotten" && t.crumble < 0) t.crumble = T.crumbleTime;
      }
    }

    for (const r of this.rottenTiles) {
      const t = r.t;
      if (t.kind !== "rotten" || t.crumble < 0) continue;
      t.crumble -= dt;
      if (t.crumble <= 0) {
        t.kind = "empty";
        this.events.push({ type: "crumble", tx: r.x, ty: r.y });
        const a = this.bolt?.anchor;
        if (a?.kind === "tile" && a.tx === r.x && a.ty === r.y) this.release();
      }
    }

    const bodies: Body[] = [p, ...this.crates];
    const pressed = [false, false, false];
    for (const pl of this.plateTiles) {
      pl.t.on = bodies.some((b) => overlapsRect(b, pl.x + 0.05, pl.y, 0.9, 0.3));
      if (pl.t.on) pressed[pl.t.ch] = true;
    }
    for (let ch = 0; ch < 3; ch++) {
      if (pressed[ch] !== this.plates[ch]) this.events.push({ type: "plate", ch, on: pressed[ch]! });
    }
    this.plates = pressed;

    for (const g of this.gateTiles) {
      if (this.channelActive(g.t.ch) !== g.t.inv) g.t.on = true;
      else if (g.t.on && !bodies.some((b) => overlapsRect(b, g.x, g.y, 1, 1))) g.t.on = false;
    }
  }

  private checkPlayer() {
    const p = this.player;
    const dead = p.y < -2 || this.thornTiles.some((th) => overlapsRect(p, th.x + 0.12, th.y, 0.76, 0.5));
    if (dead) {
      this.status = "dead";
      this.statusTime = 0;
      this.bolt = null;
      this.events.push({ type: "death", x: p.x, y: p.y });
      return;
    }
    if (this.exitTiles.some((e) => overlapsRect(p, e.x + 0.25, e.y, 0.5, 1.5))) {
      this.status = "won";
      this.statusTime = 0;
      this.events.push({ type: "win" });
    }
  }

  // ---------------------------------------------------------------- collision

  private moveX(b: Body, dx: number, others: Body[], push = false): boolean {
    let hit = false;
    while (dx !== 0) {
      const d = Math.max(-0.4, Math.min(0.4, dx));
      dx -= d;
      if (this.moveXStep(b, d, others, push)) {
        hit = true;
        break;
      }
    }
    return hit;
  }

  private moveXStep(b: Body, dx: number, others: Body[], push: boolean): boolean {
    let hit = false;
    b.x += dx;
    const y0 = Math.floor(b.y - b.h / 2 + EPS);
    const y1 = Math.floor(b.y + b.h / 2 - EPS);
    const tx = dx > 0 ? Math.floor(b.x + b.w / 2 - EPS) : Math.floor(b.x - b.w / 2 + EPS);
    for (let ty = y0; ty <= y1; ty++) {
      if (this.isSolid(tx, ty)) {
        b.x = dx > 0 ? tx - b.w / 2 : tx + 1 + b.w / 2;
        hit = true;
        break;
      }
    }
    for (const o of others) {
      if (o === b || !overlaps(b, o)) continue;
      // Side contact (not standing on top): shove it.
      if (push && Math.abs(o.y - b.y) < (o.h + b.h) / 2 - 0.25) {
        const amt = dx > 0 ? b.x + b.w / 2 - (o.x - o.w / 2) : b.x - b.w / 2 - (o.x + o.w / 2);
        this.moveX(
          o,
          amt,
          this.crates.filter((c) => c !== o),
        );
      }
      if (overlaps(b, o)) {
        b.x = dx > 0 ? o.x - o.w / 2 - b.w / 2 : o.x + o.w / 2 + b.w / 2;
        hit = true;
      }
    }
    return hit;
  }

  private moveY(b: Body, dy: number, others: Body[]): boolean {
    let hit = false;
    while (dy !== 0) {
      const d = Math.max(-0.4, Math.min(0.4, dy));
      dy -= d;
      if (this.moveYStep(b, d, others)) {
        hit = true;
        break;
      }
    }
    return hit;
  }

  private moveYStep(b: Body, dy: number, others: Body[]): boolean {
    let hit = false;
    b.y += dy;
    const x0 = Math.floor(b.x - b.w / 2 + EPS);
    const x1 = Math.floor(b.x + b.w / 2 - EPS);
    const ty = dy > 0 ? Math.floor(b.y + b.h / 2 - EPS) : Math.floor(b.y - b.h / 2 + EPS);
    for (let tx = x0; tx <= x1; tx++) {
      if (this.isSolid(tx, ty)) {
        b.y = dy > 0 ? ty - b.h / 2 : ty + 1 + b.h / 2;
        hit = true;
        break;
      }
    }
    for (const o of others) {
      if (o === b || !overlaps(b, o)) continue;
      b.y = dy > 0 ? o.y - o.h / 2 - b.h / 2 : o.y + o.h / 2 + b.h / 2;
      hit = true;
    }
    return hit;
  }
}
