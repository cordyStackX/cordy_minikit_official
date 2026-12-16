import { rm } from "node:fs/promises";

for (const appOutput of ["demo", "demo2copy", "landing_page"]) {
  await rm(new URL(`../dist/${appOutput}`, import.meta.url), { recursive: true, force: true });
}
