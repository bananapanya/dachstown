import { readFileSync, readdirSync } from "node:fs";
import { extname } from "node:path";

// Package the same authored scene as the standalone art preview, with the app's
// real session controls. Concept art, recordings and baking inputs stay out of the app.
export function archipelago() {
  const prefix = "themes/archipelago/";
  const art = new URL("../docs/mockups/", import.meta.url);
  const live = new URL("../src/themes/archipelago/", import.meta.url);
  const layers = "sky-archipelago-layers/";
  const files = new Map();
  for (const name of ["motion", "water", "mage", "spirits", "village"])
    files.set("sky-archipelago-" + name + ".js", new URL("sky-archipelago-" + name + ".js", art));
  for (const name of ["sky-archipelago-sessions.css", "sky-archipelago-mage.png", "sky-archipelago-highland-village-day.png"])
    files.set(name, new URL(name, art));
  for (const name of readdirSync(new URL(layers, art))) {
    if (/^(cutter|fleet-ships|.*-sail|.*-landscape|village-(chart-stall|party|terrace))\./.test(name)) continue;
    files.set(layers + name, new URL(layers + name, art));
  }
  for (const file of ["desktop.js", "desktop.css"]) files.set(file, new URL(file, live));
  const page = "scene.html";
  const source = name => {
    if (name !== page) return readFileSync(files.get(name));
    return readFileSync(new URL("sky-archipelago-preview.html", art), "utf8")
      .replace(/<script>[\s\S]*?<\/script>/, "")
      .replace('href="data:,"', 'href="sky-archipelago-mage.png"')
      .replace(/<section class="session-dock"[\s\S]*?<\/section>/, "")
      .replace("<main ", '<link rel="stylesheet" href="desktop.css">\n<link rel="stylesheet" href="/monitor/board.css">\n<main ')
      .replace('<script src="sky-archipelago-sessions.js"></script>', '<script src="/monitor/board.js"></script>\n<script src="desktop.js"></script>');
  };
  const mime = {".html":"text/html; charset=utf-8",".js":"text/javascript",".css":"text/css",".png":"image/png",".webp":"image/webp"};
  return {
    name: "archipelago-scene",
    configureServer(server) {
      server.middlewares.use("/" + prefix.slice(0,-1), (req, res, next) => {
        const file = (req.url ?? "").split("?")[0].slice(1);
        if (!files.has(file) && file !== page) return next();
        res.setHeader("Content-Type", mime[extname(file)]);
        res.end(source(file));
      });
    },
    generateBundle() {
      for (const file of [page, ...files.keys()])
        this.emitFile({type:"asset", fileName:prefix + file, source:source(file)});
    }
  };
}
