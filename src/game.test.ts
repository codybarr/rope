import { describe, expect, test } from "bun:test";

import { Game, type Input } from "./game";
import { type LevelDef, LEVELS } from "./levels";

const idle = (over: Partial<Input> = {}): Input => ({
  left: false,
  right: false,
  up: false,
  down: false,
  jump: false,
  fire: false,
  release: false,
  aimX: 0,
  aimY: 0,
  ...over,
});

const run = (g: Game, seconds: number, input: Partial<Input> = {}) => {
  for (let t = 0; t < seconds; t += 1 / 120) g.step(1 / 120, idle(input));
};

describe("levels", () => {
  for (const def of LEVELS) {
    test(`${def.name} is well-formed`, () => {
      const widths = new Set(def.map.map((r) => r.length));
      expect(widths.size).toBe(1);
      const all = def.map.join("");
      expect(all.split("P").length - 1).toBe(1);
      expect(all).toContain("E");
    });
  }
});

describe("bolt", () => {
  // Keep the ASCII map readable.
  // prettier-ignore
  const def: LevelDef = {
    name: "test",
    hint: "",
    map: [
      "#........#",
      "#..WWWW..#",
      "#........#",
      "#........#",
      "#........#",
      "#.P......#",
      "##########",
    ],
  };

  test("bites into wood and holds the rope", () => {
    const g = new Game(def);
    g.fire(4.5, 5.5);
    run(g, 0.5);
    expect(g.bolt?.state).toBe("stuck");
    run(g, 1, { up: true });
    const a = g.anchorPos(g.bolt!.anchor!);
    expect(Math.hypot(g.player.x - a.x, g.player.y - a.y)).toBeLessThanOrEqual(g.ropeLength + 0.05);
    expect(g.player.grounded).toBe(false);
  });

  test("bounces off stone", () => {
    const g = new Game(def);
    g.fire(9.5, 1.5);
    run(g, 0.3);
    expect(g.bolt?.state).not.toBe("stuck");
  });
});

describe("runes", () => {
  test("a crate on a plate opens its gate", () => {
    // Keep the ASCII map readable.
    // prettier-ignore
    const g = new Game({ name: "t", hint: "", map: [
      "#.C..x.E#",
      "#.a..x..#",
      "#########",
    ] });
    run(g, 0.5);
    expect(g.plates[0]).toBe(true);
    expect(g.isSolid(5, 1)).toBe(false);
  });

  test("shooting a target toggles its gate", () => {
    // Keep the ASCII map readable.
    // prettier-ignore
    const g = new Game({ name: "t", hint: "", map: [
      "#.......#",
      "#q..P.y.#",
      "#########",
    ] });
    expect(g.isSolid(6, 1)).toBe(true);
    g.fire(1.5, 1.5);
    run(g, 0.3);
    expect(g.toggles[1]).toBe(false);
    // Keep the ASCII map readable.
    // prettier-ignore
    const g2 = new Game({ name: "t", hint: "", map: [
      "#.......#",
      "#r..P.y.#",
      "#########",
    ] });
    g2.fire(1.5, 1.5);
    run(g2, 0.3);
    expect(g2.toggles[1]).toBe(true);
    expect(g2.isSolid(6, 1)).toBe(false);
  });
});

describe("letting go", () => {
  // Player standing on the floor, tethered to a crate.
  const tethered = (shots?: number) => {
    // prettier-ignore
    const g = new Game({ name: "t", hint: "", shots, map: [
      "#............#",
      "#.P.......C..#",
      "##############",
    ] });
    g.fire(10.5, 1.45);
    run(g, 0.4);
    expect(g.bolt?.state).toBe("stuck");
    expect(g.player.grounded).toBe(true);
    return g;
  };

  test("Space lets go even while standing on the ground", () => {
    const g = tethered();
    run(g, 1 / 120, { jump: true });
    expect(g.roped).toBe(false);
  });

  test("clicking with no bolts left lets go instead of doing nothing", () => {
    const g = tethered(1);
    expect(g.shotsLeft).toBe(0);
    g.fire(10.5, 1.45);
    expect(g.roped).toBe(false);
  });
});

describe("winch bolt", () => {
  // prettier-ignore
  const shaft = (winch: boolean): LevelDef => ({ name: "t", hint: "", winch, map: [
    "#....#",
    "#.WW.#",
    "#....#",
    "#....#",
    "#....#",
    "#....#",
    "#....#",
    "#....#",
    "#....#",
    "#....#",
    "#.P..#",
    "######",
  ] });

  test("is only available where the level offers it", () => {
    const g = new Game(shaft(false));
    g.selectBolt("winch");
    expect(g.boltKind).toBe("grapple");
    run(g, 1 / 120, { swap: true });
    expect(g.boltKind).toBe("grapple");
    const w = new Game(shaft(true));
    run(w, 1 / 120, { swap: true });
    expect(w.boltKind).toBe("winch");
  });

  test("hauls you up with no input, and you keep the speed when you let go", () => {
    const g = new Game(shaft(true));
    g.selectBolt("winch");
    g.fire(2.5, 10.5);
    while (g.bolt?.state === "flying") run(g, 1 / 120);
    expect(g.bolt?.kind).toBe("winch");
    run(g, 0.3);
    expect(g.player.y).toBeGreaterThan(4);
    expect(g.player.vy).toBeGreaterThan(12);
    g.release();
    run(g, 1 / 120);
    expect(g.player.vy).toBeGreaterThan(12);
  });

  test("a plain grapple doesn't move you on its own", () => {
    const g = new Game(shaft(true));
    g.fire(2.5, 10.5);
    while (g.bolt?.state === "flying") run(g, 1 / 120);
    expect(g.bolt?.state).toBe("stuck");
    run(g, 0.3);
    expect(g.player.y).toBeLessThan(1.6);
  });
});
