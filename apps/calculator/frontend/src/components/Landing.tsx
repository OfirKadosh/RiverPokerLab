import { Waitlist } from "./Waitlist";

export function Landing() {
  return (
    <main className="page landing">
      <section className="hero">
        <p className="eyebrow">Free · no sign-up · runs in your browser</p>
        <h1>Tournament push/fold, solved exactly.</h1>
        <p className="lead">Nash-equilibrium shove and call ranges for short-stacked tournament spots, with ICM, big-blind ante and PKO bounties. Heads-up and 3-handed.</p>
        <a className="primary-button" href="#/calculator">Open the calculator</a>
      </section>
      <section className="features">
        <article><h2>Exact heads-up</h2><p>Equilibrium over all 169 hands against a full equity table, not a rough chart.</p></article>
        <article><h2>ICM and bounties</h2><p>Enter prizes, other tables’ stacks and knockout bounties and see how ranges move.</p></article>
        <article><h2>Live-tournament antes</h2><p>Standard, 1/8 and big-blind ante, as played in live events.</p></article>
        <article><h2>Open source</h2><p>The solver is published under AGPL-3.0, so you can check the maths.</p></article>
      </section>
      <section className="cta">
        <h2>A full solver is coming</h2>
        <p>Post-flop spots, practice drills and range libraries are next. We build them only if enough players want them, so leave your email and we’ll tell you when it opens.</p>
        <Waitlist source="landing" />
      </section>
      <footer><small>Charts are equilibrium approximations for educational use. Not affiliated with any poker site.</small></footer>
    </main>
  );
}
