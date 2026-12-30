import type { Metadata } from "next";
import DocsHome from "../page";

export const metadata: Metadata = { title: "Wallet Operations | Cordy Minikit Docs" };

export default function WalletOperationsPage() {
  return <DocsHome pageKey="wallet-operations" />;
}
