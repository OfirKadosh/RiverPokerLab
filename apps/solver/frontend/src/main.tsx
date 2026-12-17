import React from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider } from "@river-poker-lab/web-kit";
import "@river-poker-lab/web-kit/src/styles/base.css";
import App from "./App";
import "./index.css";

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AuthProvider brand={{ name: "RIVER", sub: "SOLVER", href: "#/spot" }}>
      <App />
    </AuthProvider>
  </React.StrictMode>,
);
