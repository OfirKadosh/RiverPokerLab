import { useRef } from "react";
import { HOME_GROUPS, PAGES, type Page } from "../lib/navigation";

/** Start screen: tool tiles that roll in from the top, one after another. */
function HomeTiles({ page, onSelect }: { page?: Page; onSelect?: () => void }) {
  let index = 0;
  return (
    <>
      {HOME_GROUPS.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h2 className="home-group" style={{ "--i": index++ } as React.CSSProperties}>{group.title}</h2>
          <div className="home-grid">
            {group.pages.map((id) => {
              const tool = PAGES.find((item) => item.id === id)!;
              return (
                <a key={id} className="home-tile" href={`#/${id}`} aria-current={page === id ? "page" : undefined}
                  onClick={onSelect} style={{ "--i": index++ } as React.CSSProperties}>
                  <strong>{tool.label}</strong>
                  <span>{tool.description}</span>
                </a>
              );
            })}
          </div>
        </section>
      ))}
    </>
  );
}

export function HomeMenu() {
  return <main id="main-content" tabIndex={-1} className="home-menu"><HomeTiles /></main>;
}

export function HomeMenuOverlay({ page }: { page: Page }) {
  const dialog = useRef<HTMLDialogElement>(null);

  return (
    <>
      <button
        type="button"
        className="secondary-button tool-menu-toggle"
        aria-label="Open tool menu"
        aria-haspopup="dialog"
        aria-controls="solver-tool-menu"
        onClick={() => dialog.current?.showModal()}
      >
        <span aria-hidden="true">☰</span>
      </button>
      <dialog
        ref={dialog}
        id="solver-tool-menu"
        className="tool-menu-dialog"
        aria-labelledby="solver-tool-menu-title"
        onClick={(event) => {
          if (event.target === event.currentTarget) event.currentTarget.close();
        }}
      >
        <div className="tool-menu-content">
          <header className="tool-menu-header">
            <h2 id="solver-tool-menu-title">Choose a tool</h2>
            <button type="button" className="secondary-button tool-menu-toggle" aria-label="Close tool menu"
              onClick={() => dialog.current?.close()}>
              <span aria-hidden="true">×</span>
            </button>
          </header>
          <div className="home-menu">
            <HomeTiles page={page} onSelect={() => dialog.current?.close()} />
          </div>
        </div>
      </dialog>
    </>
  );
}
