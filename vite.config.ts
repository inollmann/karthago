import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { homeFiles } from "./vite.home";
import { storeApi } from "./vite.api";
import { licenseNotice } from "./vite.license";
import { fileURLToPath, URL } from "node:url";
import { version } from "./package.json";

export default defineConfig({
  // Path the app is served under, e.g. KARTHAGO_BASE=/karthago/ behind a reverse proxy
  base: process.env.KARTHAGO_BASE ?? "/",
  plugins: [react(), homeFiles(), storeApi(), licenseNotice()],
  define: { __VERSION__: JSON.stringify(version) },
  resolve: {
    alias: {
      "@": fileURLToPath(new URL("./src", import.meta.url)),
    },
  },
  build: {
    // The lazily loaded 3D scene (three.js) is ~1 MB unminified by design.
    chunkSizeWarningLimit: 1200,
  },
  server: {
    host: true,
    port: 5173,
  },
});
