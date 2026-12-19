import { HOME_GROUPS, PAGES } from "../lib/navigation";

/** Start screen: tool tiles that roll in from the top, one after another. */
export function HomeMenu() {
  let index = 0;
  return (
    <main id="main-content" tabIndex={-1} className="home-menu">
      {HOME_GROUPS.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h2 className="home-group" style={{ "--i": index++ } as React.CSSProperties}>{group.title}</h2>
          <div className="home-grid">
            {group.pages.map((id) => {
              const page = PAGES.find((item) => item.id === id)!;
              return (
                <a key={id} className="home-tile" href={`#/${id}`} style={{ "--i": index++ } as React.CSSProperties}>
                  <strong>{page.label}</strong>
                  <span>{page.description}</span>
                </a>
              );
            })}
          </div>
        </section>
      ))}
    </main>
  );
}
