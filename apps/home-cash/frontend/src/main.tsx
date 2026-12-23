import React from "react";
import ReactDOM from "react-dom/client";
import { AuthProvider, localDataEnabled, setLocalApiHandler } from "@river-poker-lab/web-kit";
import "@river-poker-lab/web-kit/src/styles/base.css";
import App from "./App";
import "./index.css";
import localAdapter from "./lib/localHomeCash.cjs";

if (localDataEnabled) setLocalApiHandler(localAdapter.createLocalHomeCashHandler({getItem: (key: string) => localStorage.getItem(key), setItem: (key: string, value: string) => localStorage.setItem(key, value)}));

ReactDOM.createRoot(document.getElementById("root")!).render(
  <React.StrictMode>
    <AuthProvider brand={{ name: "RIVER", sub: "HOME CASH", href: "#/" }}>
      <App />
    </AuthProvider>
  </React.StrictMode>,
);
