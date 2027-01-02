import { defineConfig } from "vite";
import { archipelago } from "./scripts/archipelago-assets.mjs";

export default defineConfig({
  plugins: [archipelago()],
  server: { port: 1430, strictPort: true },
  clearScreen: false,
  build: { rollupOptions: { input: ["index.html", "records.html", "welcome.html"] } },
});
