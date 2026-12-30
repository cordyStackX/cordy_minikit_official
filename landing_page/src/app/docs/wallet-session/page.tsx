import type { Metadata } from "next";
import DocsHome from "../page";

export const metadata: Metadata = { title: "Wallet Sessions | Cordy Minikit Docs" };

export default function WalletSessionsPage() {
  return <DocsHome pageKey="wallet-session" />;
}
