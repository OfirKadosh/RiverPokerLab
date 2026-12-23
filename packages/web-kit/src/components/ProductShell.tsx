import { useEffect, useState } from "react";
import type { ReactNode } from "react";
import { AccountPanel, useAuth, useBrand } from "./AuthProvider";
import { AccountSwitch } from "./AccountSwitch";
import { localDataEnabled } from "../lib/api";
import { AdminPanel } from "./AdminPanel";

type View = "main" | "account" | "admin";
function currentView(): View {
  const value = window.location.hash.replace(/^#\/?/, "");
  return value === "account" || value === "admin" ? value : "main";
}

/** Page frame for a single-tool product: logo, account links and the product's own screen. */
export function ProductShell({ eyebrow, title, description, children }: {
  eyebrow: string; title: string; description: string; children: ReactNode;
}) {
  const auth = useAuth();
  const brand = useBrand();
  const [view, setView] = useState<View>(currentView);
  useEffect(() => {
    const sync = () => setView(currentView());
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  const effectiveView = auth.accountsDisabled ? "main" : view;
  const heading = effectiveView === "account"
    ? { title: "Account", description: "Your identity, verification and current device session." }
    : effectiveView === "admin"
      ? { title: "Admin", description: "Review verification requests and manage access." }
      : { title, description };
  return (
    <div className="app-shell">
      <header className="topbar">
        <a className="brand" href={brand.href} aria-label={`${brand.name} ${brand.sub} home`}>
          <span className="brand-mark">♠</span>
          <span>{brand.name}<small>{brand.sub}</small></span>
        </a>
        <div className="topbar-right">
          {!auth.accountsDisabled && <>
            <a className="account-link" href="#/account">{auth.user?.username}</a>
            <AccountSwitch />
            {auth.user?.role === "admin" && <a className="account-link" href="#/admin">Admin</a>}
          </>}
          <span className="build-badge">BETA</span>
        </div>
      </header>
      <main id="main-content" tabIndex={-1} className="workspace standalone-workspace">
        <div className="workspace-heading page-heading">
          <div>
            <span className="eyebrow">{eyebrow}</span>
            <h1>{heading.title}</h1>
            <p>{heading.description}</p>
          </div>
        </div>
        {effectiveView === "account" && <AccountPanel />}
        {effectiveView === "admin" && (auth.user?.role === "admin" ? <AdminPanel /> : <p className="validation-note">Administrator access is required.</p>)}
        {localDataEnabled && <p className="field-help" role="note">Saved only in this browser. Clearing site data or changing devices will not preserve these records.</p>}
        {effectiveView === "main" && children}
      </main>
    </div>
  );
}
