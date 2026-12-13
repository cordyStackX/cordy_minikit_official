import path from "node:path";
const minikitRoot = path.resolve(process.cwd(), "..");
const nextConfig = {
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
