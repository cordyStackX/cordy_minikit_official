import type { Metadata } from "next";
import DocsHome from "../page";

export const metadata: Metadata = { title: "Resources | Cordy Minikit Docs" };

export default function ResourcesPage() {
  return <DocsHome pageKey="resources" />;
}
