import { readFileSync } from "node:fs";
import { resolve } from "node:path";
import packageJson from "../../../../package.json";
import { connection, NextResponse } from "next/server";

export async function GET() {
  await connection();
  let changelog: string;
  try {
    const response = await fetch(
      "https://raw.githubusercontent.com/cordyStackX/cordy_minikit_official/main/CHANGELOG.md",
      { next: { revalidate: 60 }, signal: AbortSignal.timeout(8_000) },
    );
    if (!response.ok) throw new Error(`GitHub returned ${response.status}`);
    changelog = await response.text();
  } catch {
    // Keep the notices usable if GitHub is temporarily unavailable.
    changelog = readFileSync(resolve(process.cwd(), "../CHANGELOG.md"), "utf8");
  }
  const header = /^## \[Unreleased\](?:\s+[—–-]\s+planned for v?([^\s]+))?[^\n]*\n/m.exec(changelog);
  let upcomingVersion: string | undefined;
  let notes: string[] = [];

  if (header?.index !== undefined) {
    upcomingVersion = header[1];
    const remaining = changelog.slice(header.index + header[0].length);
    const nextSection = /^##\s+\[/m.exec(remaining);
    const section = nextSection?.index === undefined ? remaining : remaining.slice(0, nextSection.index);
    notes = section
      .split("\n")
      .filter((line) => /^-\s+/.test(line))
      .map((line) => line.replace(/^-\s+/, "").replace(/`([^`]+)`/g, "$1").replace(/\*\*/g, ""));
  }

  return NextResponse.json(
    { version: packageJson.dependencies["@cordystackx/cordy_minikit"], upcomingVersion, notes },
    { headers: { "Cache-Control": "no-store, max-age=0" } },
  );
}
