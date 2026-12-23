import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import type { Metadata } from "next";
import "./globals.css";
import Providers from "./providers";
import { DemoReleaseNotice } from "@/components/DemoReleaseNotice";

const CHANGELOG_URL = "https://github.com/cordyStackX/cordy_minikit_official/blob/main/CHANGELOG.md";

function readDemoVersion(): string {
  const pkg = JSON.parse(readFileSync(resolve(process.cwd(), "../package.json"), "utf8")) as { version?: string };
  return pkg.version ?? "unknown";
}

function readUnreleasedNotes(): string[] {
  const changelog = readFileSync(resolve(process.cwd(), "../CHANGELOG.md"), "utf8");
  const header = /^## \[Unreleased\][^\n]*\n/m.exec(changelog);
  if (!header || header.index === undefined) return [];
  const remaining = changelog.slice(header.index + header[0].length);
  const nextSection = /^##\s+\[/m.exec(remaining);
  const section = nextSection?.index === undefined ? remaining : remaining.slice(0, nextSection.index);
  return section
    .split("\n")
    .filter((line) => /^-\s+/.test(line))
    .map((line) => line.replace(/^-\s+/, "").replace(/`([^`]+)`/g, "$1").replace(/\*\*/g, ""));
}

export const metadata: Metadata = {
  title: "Cordy Minikit · Local Preview",
  description: "Local preview of the Cordy Minikit wallet connection UI.",
};

export default function RootLayout({ children }: LayoutProps<"/">) {
  const version = readDemoVersion();
  const unreleasedNotes = readUnreleasedNotes();

  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <DemoReleaseNotice version={version} changelogUrl={CHANGELOG_URL} notes={unreleasedNotes} />
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
