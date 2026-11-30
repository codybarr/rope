import * as Cloudflare from "@alchemy.run/cloudflare";
import * as Alchemy from "alchemy";
import * as Effect from "effect/Effect";

const PRODUCTION_STAGE = "prod";
const PRODUCTION_DOMAIN = "rope.codybarr.dev";

export default Alchemy.Stack(
  "rope",
  {
    providers: Cloudflare.providers(),
    state: Cloudflare.state(),
  },
  Effect.gen(function* () {
    const stage = yield* Alchemy.Stage;

    // Bun bundles index.html (and the scripts/styles it references) into
    // dist/, which deploys as an assets-only Worker.
    const site = yield* Cloudflare.Website.StaticSite("Website", {
      command: "bun run build",
      outdir: "dist",
      domain: stage === PRODUCTION_STAGE ? PRODUCTION_DOMAIN : undefined,
    });

    return {
      url: site.url,
    };
  }),
);
