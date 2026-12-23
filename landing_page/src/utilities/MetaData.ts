import type { Metadata } from "next";
import setting from "@/config/json_conf/Meta_data.json"; 


export default function MetadataUtils() {
  const metadata: Metadata = {
    title: setting.title,
    description: setting.description,
    keywords: [
      "Cordy Minikit",
      "cordy_minikit",
      "@cordystackx/cordy_minikit",
      "CordyStackX",
      "Web3 wallet toolkit",
      "Next.js Web3 SDK",
      "React wallet connector",
      "TypeScript Web3 SDK",
      "EVM wallet connect",
      "Stellar wallet SDK",
      "Solana wallet SDK",
      "WalletConnect",
      "Varial",
      "Phantom",
      "MetaMask",
      "CCTP bridge",
      "SIWE",
      "SEP-10",
      "SIWS",
      "cross-chain bridge",
      "multi-chain wallet",
      "wagmi",
      "viem",
      "ethers",
      "Pulsar transaction tracker",
    ],
    alternates: {
      canonical: setting.domain__links,
    },
    robots: {
      index: true,
      follow: true,
      googleBot: {
        index: true,
        follow: true,
        "max-video-preview": -1,
        "max-image-preview": "large",
        "max-snippet": -1,
      },
    },
    openGraph: {
      title: setting.title,
      description: setting.description,
      url: setting.domain__links,
      siteName: setting.site_name,
      images: [
        {
            url: setting.openGraph,
            width: 1200,
            height: 630,
            type: "image/png",
            alt: "Cordy Minikit preview banner",
        },
        {
            url: setting.openGraphSvg,
            width: 1200,
            height: 630,
            type: "image/svg+xml",
            alt: "Cordy Minikit logo",
        },
      ],
      locale: "en-US",
      type: "website",
      },
    twitter: {
      card: "summary_large_image",
      title: setting.title,
      description: setting.description,
      images: [setting.openGraph],
      creator: "@CordyStackX",
    },
    other: {
      publisher: setting.site_name,
      "article:publisher": setting.links__src.Social__links.github,
    },                                  
  };

  return metadata;

}
