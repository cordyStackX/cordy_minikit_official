"use client";

import { useEffect, useState } from "react";

export function DemoReleaseNotice({
  version,
  changelogUrl,
  notes,
}: {
  version: string;
  changelogUrl: string;
  notes: string[];
}) {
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
    <aside
      className={`demo-release-notice${visible ? "" : " demo-release-notice-hidden"}`}
      aria-label="Demo version and changelog notice"
      role="status"
    >
      <span className="demo-release-notice-dot" aria-hidden="true" />
      <div>
        <strong>{notes.length > 0 ? `Unreleased updates for v${version}` : `Demo running v${version}`}</strong>
        {notes.length > 0 && (
          <>
            <ul>
              {notes.slice(0, 2).map((note, index) => (
                <li key={`${index}-${note}`}>{note}</li>
              ))}
            </ul>
            {notes.length > 2 && <span className="demo-release-more">+{notes.length - 2} more changes</span>}
          </>
        )}
        <a href={changelogUrl} target="_blank" rel="noreferrer">
          Review the changelog
          <svg aria-hidden="true" viewBox="0 0 16 16" fill="none">
            <path d="M9 2h5v5M14 2 7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
            <path d="M12 9v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" />
          </svg>
        </a>
      </div>
    </aside>
  );
}
