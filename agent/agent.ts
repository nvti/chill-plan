import { defineAgent } from "eve";

export default defineAgent({
  // Routed through Vercel AI Gateway (OIDC on Vercel, no API key needed).
  model: "anthropic/claude-sonnet-5",
  // No sandbox shell or file tools: the agent only needs the tools in agent/tools.
  defaultTools: false,
});
