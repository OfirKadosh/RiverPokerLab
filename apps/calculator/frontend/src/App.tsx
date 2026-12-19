import { useEffect, useState } from "react";
import { Calculator } from "./components/Calculator";
import { Landing } from "./components/Landing";

const page = () => (window.location.hash.replace(/^#\/?/, "") === "calculator" ? "calculator" : "landing");

export default function App() {
  const [view, setView] = useState(page);
  useEffect(() => {
    const sync = () => { setView(page()); window.scrollTo(0, 0); };
    window.addEventListener("hashchange", sync);
    return () => window.removeEventListener("hashchange", sync);
  }, []);
  return (
    <>
      <header className="topbar">
        <a className="logo" href="#/">RIVER <span>CALCULATOR</span></a>
        <nav><a href="#/">Home</a><a href="#/calculator">Calculator</a></nav>
      </header>
      {view === "calculator" ? <Calculator /> : <Landing />}
    </>
  );
}
