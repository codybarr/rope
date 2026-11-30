import index from "./index.html";

const server = Bun.serve({
  port: Number(process.env.PORT ?? 4317),
  routes: {
    "/": index,
    "/og.jpg": new Response(Bun.file("public/og.jpg")),
  },
  development: {
    hmr: true,
    console: true,
  },
});

console.log(`Rope running at ${server.url}`);
