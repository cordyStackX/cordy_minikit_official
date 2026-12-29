import { notFound } from "next/navigation";
import DocsHome from "../page";
import { DOC_PAGE_KEYS, type DocsPageKey } from "../docs-config";

export function generateStaticParams() {
  return DOC_PAGE_KEYS.filter((key) => key !== "quick-start").map((slug) => ({ slug }));
}

export default async function DocsTopicPage({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  if (!DOC_PAGE_KEYS.includes(slug as DocsPageKey) || slug === "quick-start") notFound();
  return <DocsHome pageKey={slug as DocsPageKey} />;
}
