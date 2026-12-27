import { defineConfig } from "vite";

export default defineConfig({
  server: { port: 1430, strictPort: true },
  clearScreen: false,
  build: { rollupOptions: { input: ["index.html", "records.html", "welcome.html"] } },
});
