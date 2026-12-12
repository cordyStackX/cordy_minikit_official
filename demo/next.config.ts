import path from "node:path";
import type { NextConfig } from "next";

const minikitRoot = path.resolve(process.cwd(), "..");

const nextConfig: NextConfig = {
  allowedDevOrigins: ["192.168.24.244"],
  experimental: {
    agentUpgrade: "security",
  },
  turbopack: {
    root: minikitRoot,
    resolveAlias: {
      react: path.join(minikitRoot, "node_modules/react"),
      "react-dom": path.join(minikitRoot, "node_modules/react-dom"),
    },
  },
};

export default nextConfig;
