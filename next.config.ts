import type { NextConfig } from "next";
import { withEve } from "eve/next";

const nextConfig: NextConfig = {};

// Next.js hosts the eve agent: /eve/v1/* (Telegram webhook, HTTP API) and /mcp
// go to the agent; pages go to Next.js. One Vercel project.
export default withEve(nextConfig);
