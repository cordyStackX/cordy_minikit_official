import "server-only";
import { createCordyServer } from "@cordystackx/cordy_minikit/server";

export const cordyServer = createCordyServer({
  signingSecret: process.env.SIGNING_SECRET,
  jwtKey: process.env.JWT_SECRET,
  trustedProxyHeaders: true,
  // Optional: allowedDomains: ["yourdomain.com"],
});
