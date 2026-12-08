import { defineAgent } from "eve";
import { anthropic } from "eve/models/anthropic";

export default defineAgent({
  // Direct Anthropic API via the AI SDK provider (reads ANTHROPIC_API_KEY), not AI Gateway.
  model: anthropic("claude-sonnet-5"),
  // Set explicitly so builds don't look the model up in the AI Gateway catalog.
  // Conservative value: compaction starts before the real context limit.
  modelContextWindowTokens: 200_000,
  // No sandbox shell or file tools: the agent only needs the tools in agent/tools.
  defaultTools: false,
});
