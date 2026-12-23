import React from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider, setLocalApiHandler } from "@river-poker-lab/web-kit";
import "@river-poker-lab/web-kit/src/styles/base.css";
import App from "./App";
import "./index.css";
import { createSolverLocalHandler } from "./lib/localData";

if (import.meta.env.VITE_LOCAL_DATA === "true") {
  const api = (import.meta.env.VITE_API_URL || "/api").replace(/\/$/, "");
  setLocalApiHandler(createSolverLocalHandler({
    storage: () => window.localStorage,
    network: (relative, init) => fetch(api + relative, init),
  }));
}

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AuthProvider brand={{ name: "RIVER", sub: "SOLVER", href: "#/spot" }}>
      <App />
    </AuthProvider>
  </React.StrictMode>,
);
