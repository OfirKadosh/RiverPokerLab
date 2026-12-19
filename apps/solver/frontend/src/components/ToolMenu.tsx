import { useEffect, useRef, useState } from "react";
import { HOME_GROUPS, PAGES, type Page } from "../lib/navigation";

export function ToolMenu({ page }: { page: Page }) {
  const [open, setOpen] = useState(false);
  const container = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open) return;

    function dismissOutside(event: PointerEvent) {
      if (event.target instanceof Node && !container.current?.contains(event.target)) {
        setOpen(false);
      }
    }

    function dismissOnEscape(event: KeyboardEvent) {
      if (event.key === "Escape") {
        setOpen(false);
        trigger.current?.focus();
      }
    }

    document.addEventListener("pointerdown", dismissOutside);
    document.addEventListener("keydown", dismissOnEscape);
    return () => {
      document.removeEventListener("pointerdown", dismissOutside);
      document.removeEventListener("keydown", dismissOnEscape);
    };
  }, [open]);

  function closeAfterSelection() {
    setOpen(false);
    trigger.current?.focus();
  }

  return (
    <div ref={container} className="tool-menu">
      <button
        ref={trigger}
        type="button"
        className="secondary-button tool-menu-toggle"
        aria-label="Tool menu"
        aria-expanded={open}
        aria-controls="solver-tool-menu"
        onClick={() => setOpen((current) => !current)}
      >
        <span aria-hidden="true"><i /><i /><i /></span>
      </button>
      <div id="solver-tool-menu" className="tool-menu-panel" hidden={!open}>
        <a href="#/home" aria-current={page === "home" ? "page" : undefined} onClick={closeAfterSelection}>Home</a>
        {HOME_GROUPS.map((group) => (
          <section key={group.title} aria-label={group.title}>
            <h2>{group.title}</h2>
            {group.pages.map((id) => (
              <a key={id} href={`#/${id}`} aria-current={page === id ? "page" : undefined} onClick={closeAfterSelection}>
                {PAGES.find((tool) => tool.id === id)?.label}
              </a>
            ))}
          </section>
        ))}
      </div>
    </div>
  );
}
