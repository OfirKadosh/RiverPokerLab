import { defineConfig } from "vite";
import { createRequire } from "node:module";
import react from "@vitejs/plugin-react";
const requireBackend = createRequire(import.meta.url);
export default defineConfig(({ command, mode }) => {
  if (mode === "ui-preview" && command !== "serve")
    throw Error("UI preview cannot be built for deployment. Use the normal production build.");
  const preview = command === "serve" && mode === "ui-preview";
  return {
    optimizeDeps: { include: ["@river-poker-lab/core", "./src/lib/localHomeCash.cjs"] },
    build: { commonjsOptions: { include: [/packages\/core/, /apps\/home-cash\/backend\/src/, /localHomeCash\.cjs$/, /node_modules/] } },
    plugins: [react(), ...(preview ? [{
      name: "local-ui-preview",
      configureServer(server: any) {
        const app = requireBackend("../backend/src/preview.js").createPreviewApp();
        server.middlewares.use((req: any, res: any, next: any) => {
          if (req.url?.split("?")[0].startsWith("/api/")) app(req, res, next);
          else next();
        });
      },
    }] : [])],
    ...(preview ? { define: { "import.meta.env.VITE_API_URL": JSON.stringify("/api") } } : {}),
    server: {
      host: preview ? "127.0.0.1" : "0.0.0.0",
      ...(preview ? {} : { proxy: { "/api": { target: "http://127.0.0.1:5002", changeOrigin: true } } }),
    },
  };
});
