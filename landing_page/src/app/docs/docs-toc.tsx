"use client";

import { useEffect, useState } from "react";

type TocSection = { id: string; label: string };

export function DocsToc({ sections }: { sections: readonly TocSection[] }) {
  const [activeId, setActiveId] = useState<string | null>(null);

  useEffect(() => {
    let frame = 0;
    const updateActiveSection = () => {
      window.cancelAnimationFrame(frame);
      frame = window.requestAnimationFrame(() => {
        const activeSection = [...sections].reverse().find(({ id }) => {
          const section = document.getElementById(id);
          return section && section.getBoundingClientRect().top <= 150;
        });
        setActiveId(activeSection?.id ?? sections[0]?.id ?? null);
      });
    };

    updateActiveSection();
    window.addEventListener("scroll", updateActiveSection, { passive: true });
    window.addEventListener("resize", updateActiveSection);
    window.addEventListener("hashchange", updateActiveSection);

    return () => {
      window.cancelAnimationFrame(frame);
      window.removeEventListener("scroll", updateActiveSection);
      window.removeEventListener("resize", updateActiveSection);
      window.removeEventListener("hashchange", updateActiveSection);
    };
  }, [sections]);

  return (
    <aside className="documentation-toc" aria-label="On this page">
      <p>ON THIS PAGE</p>
      {sections.map((section) => (
        <a
          key={section.id}
          className={activeId === section.id ? "active" : undefined}
          aria-current={activeId === section.id ? "location" : undefined}
          href={`#${section.id}`}
        >
          {section.label}
        </a>
      ))}
      <a className="toc-github" href="https://github.com/cordyStackX/cordy_minikit_official/blob/main/README.md" target="_blank" rel="noreferrer">
        View README <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M9 2h5v5M14 2 7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 9v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
      </a>
    </aside>
  );
}
