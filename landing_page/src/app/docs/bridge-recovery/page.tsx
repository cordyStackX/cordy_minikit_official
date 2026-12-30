import type { Metadata } from "next";
import DocsHome from "../page";

export const metadata: Metadata = { title: "Bridge and Recovery | Cordy Minikit Docs" };

export default function BridgeRecoveryPage() {
  return <DocsHome pageKey="bridge-recovery" />;
}
