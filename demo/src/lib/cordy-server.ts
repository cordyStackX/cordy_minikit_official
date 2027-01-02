import "server-only";
import { createCordyServer } from "@cordystackx/cordy_minikit/server";
import GoogleClientId from "@/config/config.json";

export const cordyServer = createCordyServer({
  signingSecret: process.env.SIGNING_SECRET,
  jwtKey: process.env.JWT_SECRET,
  googleClientId: GoogleClientId.googleClientId,
  trustedProxyHeaders: true,
  // Optional: allowedDomains: ["yourdomain.com"],
});
