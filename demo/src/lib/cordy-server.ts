import "server-only";
import { createCordyServer } from "@cordystackx/cordy_minikit/server";
import evmConfig from "../config/evm.json";

export const cordyServer = createCordyServer({
  signingSecret: process.env.SIGNING_SECRET,
  jwtKey: process.env.JWT_SECRET,
  evmRpcUrls: Object.fromEntries(evmConfig.networks.map(({ chainId, rpcUrl }) => [chainId, rpcUrl])),
  trustedProxyHeaders: true,
  // Optional: allowedDomains: ["yourdomain.com"],
});
