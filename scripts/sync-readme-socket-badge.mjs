import { readFile, writeFile } from "node:fs/promises";

const packagePath = new URL("../package.json", import.meta.url);
const readmePath = new URL("../README.md", import.meta.url);
const packageJson = JSON.parse(await readFile(packagePath, "utf8"));
const readme = await readFile(readmePath, "utf8");
const badgeBlockPattern = /<!--[ ]*socket-badge:start[ ]*-->[\s\S]*?<!--[ ]*socket-badge:end[ ]*-->/;

if (!badgeBlockPattern.test(readme)) {
  throw new Error("Socket badge markers were not found in README.md");
}

const badgeUrl = `https://badge.socket.dev/npm/package/@cordystackx/cordy_minikit/${packageJson.version}`;
const badgeBlock = `<!-- socket-badge:start -->\n  <a href="${badgeUrl}">\n    <img src="${badgeUrl}" alt="Socket Badge for Cordy Minikit ${packageJson.version}" />\n  </a>\n  <!-- socket-badge:end -->`;

await writeFile(readmePath, readme.replace(badgeBlockPattern, badgeBlock));
process.stdout.write(`README Socket badge synced to Cordy Minikit ${packageJson.version}\n`);
