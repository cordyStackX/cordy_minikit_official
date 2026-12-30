"use client";

import { useEffect, useState } from "react";

const DOCS_NOTICE_DISMISSED_KEY = "cordy-docs-release-notices-dismissed";

export function DocsReleaseNotice({ version, upcomingVersion, releaseUrl, changelogUrl, notes, autoOpen }: { version: string; upcomingVersion?: string; releaseUrl: string; changelogUrl: string; notes: string[]; autoOpen: boolean }) {
  const [currentVersion, setCurrentVersion] = useState(version);
  const [updates, setUpdates] = useState({ upcomingVersion, notes });
  const [shownCount, setShownCount] = useState(0);
  const [panelOpen, setPanelOpen] = useState(false);
  const [hovered, setHovered] = useState(false);

  useEffect(() => {
    if (!autoOpen) {
      if (panelOpen) window.sessionStorage.setItem(DOCS_NOTICE_DISMISSED_KEY, "true");
      setPanelOpen(false);
      setShownCount(2);
      return;
    }
    if (window.sessionStorage.getItem(DOCS_NOTICE_DISMISSED_KEY) !== "true") {
      setPanelOpen(true);
      setShownCount(0);
    } else {
      setShownCount(2);
    }
  }, [autoOpen]);

  useEffect(() => {
    if (!panelOpen) return;
    const currentNoticeTimer = window.setTimeout(() => setShownCount(1), 500);
    const unreleasedNoticeTimer = updates.notes.length > 0
      ? window.setTimeout(() => setShownCount(2), 700)
      : undefined;
    return () => {
      window.clearTimeout(currentNoticeTimer);
      if (unreleasedNoticeTimer !== undefined) window.clearTimeout(unreleasedNoticeTimer);
    };
  }, [panelOpen, updates]);

  useEffect(() => {
    if (!panelOpen || hovered) return;
    const hideTimer = window.setTimeout(() => {
      window.sessionStorage.setItem(DOCS_NOTICE_DISMISSED_KEY, "true");
      setPanelOpen(false);
    }, 5000);
    return () => window.clearTimeout(hideTimer);
  }, [panelOpen, hovered, updates]);

  useEffect(() => {
    let active = true;
    const checkChangelog = async () => {
      try {
        const response = await fetch("/api/changelog-status", { cache: "no-store" });
        if (!response.ok) return;
        const latest = await response.json() as { version: string; upcomingVersion?: string; notes: string[] };
        if (!active) return;
        const changed = latest.version !== currentVersion
          || latest.upcomingVersion !== updates.upcomingVersion
          || JSON.stringify(latest.notes) !== JSON.stringify(updates.notes);
        if (changed) {
          window.sessionStorage.removeItem(DOCS_NOTICE_DISMISSED_KEY);
          setCurrentVersion(latest.version);
          setUpdates({ upcomingVersion: latest.upcomingVersion, notes: latest.notes });
          setShownCount(0);
          setPanelOpen(autoOpen);
        }
      } catch {
        // Keep the last successfully loaded changelog state if polling is unavailable.
      }
    };

    void checkChangelog();
    const pollTimer = window.setInterval(checkChangelog, 60_000);
    return () => {
      active = false;
      window.clearInterval(pollTimer);
    };
  }, [currentVersion, updates]);

  const currentNoticeClass = `docs-release-notice${panelOpen && shownCount >= 1 ? "" : " docs-release-notice-hidden"}`;
  const unreleasedNoticeClass = `docs-release-notice${panelOpen && shownCount >= 2 ? "" : " docs-release-notice-hidden"}`;
  const externalIcon = <svg aria-hidden="true" viewBox="0 0 16 16" fill="none"><path d="M9 2h5v5M14 2 7 9" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/><path d="M12 9v4a1 1 0 0 1-1 1H3a1 1 0 0 1-1-1V5a1 1 0 0 1 1-1h4" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round"/></svg>;

  return (
    <div className="docs-notification-center" onMouseEnter={() => setHovered(true)} onMouseLeave={() => setHovered(false)}>
      <button className="docs-notification-trigger" type="button" aria-label="Notifications" aria-expanded={panelOpen} onClick={() => {
        if (panelOpen) {
          window.sessionStorage.setItem(DOCS_NOTICE_DISMISSED_KEY, "true");
          setPanelOpen(false);
        }
        else {
          window.sessionStorage.removeItem(DOCS_NOTICE_DISMISSED_KEY);
          setPanelOpen(true);
          setShownCount(2);
        }
      }}>
        <svg aria-hidden="true" viewBox="0 0 24 24" fill="none"><path d="M18 9a6 6 0 0 0-12 0c0 7-3 7-3 9h18c0-2-3-2-3-9ZM10 21h4" stroke="currentColor" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round"/></svg>
        {(updates.notes.length > 0 || currentVersion !== version) && <span className="docs-notification-indicator" aria-hidden="true" />}
      </button>
      <div className={`docs-release-notices${panelOpen ? " docs-release-notices-open" : ""}`} aria-live="polite">
      <aside className={currentNoticeClass} aria-label="Current Cordy Minikit version" role="status" aria-hidden={!panelOpen || shownCount < 1}>
        <span className="docs-release-notice-dot" aria-hidden="true" />
        <div>
          <strong>Docs supported version v{currentVersion}</strong>
          <a href={releaseUrl} target="_blank" rel="noreferrer">View release notes {externalIcon}</a>
        </div>
      </aside>
      {updates.notes.length > 0 && (
        <aside className={unreleasedNoticeClass} aria-label="Unreleased changelog updates" role="status" aria-hidden={!panelOpen || shownCount < 2}>
          <span className="docs-release-notice-dot" aria-hidden="true" />
          <div>
            <strong>{updates.upcomingVersion ? `Unreleased updates planned for v${updates.upcomingVersion}` : "Unreleased updates"}</strong>
            <ul>{updates.notes.slice(0, 2).map((note, index) => <li key={`${index}-${note}`}>{note}</li>)}</ul>
            {updates.notes.length > 2 && <span className="docs-release-more">+{updates.notes.length - 2} more changes</span>}
            <a href={changelogUrl} target="_blank" rel="noreferrer">Review the changelog {externalIcon}</a>
          </div>
        </aside>
      )}
      </div>
    </div>
  );
}
