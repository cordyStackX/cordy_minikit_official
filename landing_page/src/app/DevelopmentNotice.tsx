"use client";

import { useState } from "react";

export default function DevelopmentNotice() {
  const [open, setOpen] = useState(true);

  if (!open) return null;

  return (
    <div className="development-notice-backdrop">
      <section
        aria-labelledby="development-notice-title"
        aria-describedby="development-notice-copy"
        aria-modal="true"
        className="development-notice-dialog"
        role="dialog"
        tabIndex={-1}
      >
        <span className="development-notice-label"><span /> DEVELOPMENT PREVIEW</span>
        <h2 id="development-notice-title">Some configurations are still under development</h2>
        <p id="development-notice-copy">
          Wallet, network, and bridge configurations shown here are being developed and may change
          or be temporarily unavailable. Check the current docs before testing a specific setup.
        </p>
        <button className="development-notice-button" onClick={() => setOpen(false)} type="button">
          Continue to the site
        </button>
      </section>
    </div>
  );
}
