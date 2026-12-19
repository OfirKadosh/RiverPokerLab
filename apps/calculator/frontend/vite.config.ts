import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// A fully static site: the solver and its equity table run in the browser (in a web worker).
export default defineConfig({
  plugins: [react()],
  optimizeDeps: { include: ["@river-poker-lab/core", "@river-poker-lab/preflop/src/headsUp", "@river-poker-lab/preflop/src/icm"] },
  build: { commonjsOptions: { include: [/packages\/(core|preflop)/, /node_modules/] } },
  worker: { format: "es" },
  server: { host: "0.0.0.0", proxy: { "/api": { target: "http://127.0.0.1:5000", changeOrigin: true } } },
});
