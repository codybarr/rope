import { describe, expect, test } from "bun:test";

import { LEVELS } from "./levels";
import { SOLUTIONS } from "./solutions";
import { solve } from "./solve";

describe("every level can be beaten", () => {
  for (const def of LEVELS) {
    test(
      def.name,
      () => {
        const steps = SOLUTIONS[def.name];
        expect(steps, `no solution written for "${def.name}"`).toBeDefined();
        const r = solve(def, steps!);
        expect(r.won ? "won" : `stuck at step ${r.stuckAt + 1}: ${r.stuckName}`).toBe("won");
      },
      60_000,
    );
  }
});
