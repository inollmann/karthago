import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { homeFiles } from "./vite.home";
import { licenseNotice } from "./vite.license";
import { fileURLToPath, URL } from "node:url";

export default defineConfig({
  plugins: [react(), homeFiles(), licenseNotice()],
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
