"use client";

import { useEffect, useState } from "react";

export function DocsReleaseNotice({ version, releaseUrl, changelogUrl, notes }: { version: string; releaseUrl: string; changelogUrl: string; notes: string[] }) {
  const [visible, setVisible] = useState(true);
  const [mounted, setMounted] = useState(true);

  useEffect(() => {
    const hideTimer = window.setTimeout(() => setVisible(false), 5000);
    const removeTimer = window.setTimeout(() => setMounted(false), 5250);
    return () => {
      window.clearTimeout(hideTimer);
      window.clearTimeout(removeTimer);
    };
  }, []);

  if (!mounted) return null;

  return (
    <aside className={`docs-release-notice${visible ? "" : " docs-release-notice-hidden"}`} aria-label="Documentation update" role="status">
      <span className="docs-release-notice-dot" aria-hidden="true" />
      <div>
        <strong>{notes.length > 0 ? `Unreleased updates for v${version}` : `Docs updated for v${version}`}</strong>
        {notes.length > 0 && (
          <>
            <ul>
              {notes.slice(0, 2).map((note, index) => <li key={`${index}-${note}`}>{note}</li>)}
            </ul>
            {notes.length > 2 && <span className="docs-release-more">+{notes.length - 2} more changes</span>}
          </>
        )}
        <a href={notes.length > 0 ? changelogUrl : releaseUrl} target="_blank" rel="noreferrer">
          {notes.length > 0 ? "Review the changelog" : "View release notes"}
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M9 2h5v5M14 2 7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 9v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>
        </a>
      </div>
    </aside>
  );
}
