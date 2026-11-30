import index from "./index.html";

const server = Bun.serve({
  port: Number(process.env.PORT ?? 4317),
  routes: {
    "/": index,
  },
  development: {
    hmr: true,
    console: true,
  },
});

console.log(`Tether Ruins running at ${server.url}`);
