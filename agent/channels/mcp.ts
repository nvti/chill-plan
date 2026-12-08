import { timingSafeEqual } from "node:crypto";
import { type AuthFn, extractBearerToken, localDev } from "eve/channels/auth";
import { mcpChannel } from "eve/channels/mcp";

/**
 * MCP server for the yearly/quarterly planning chat in Claude.
 *
 * Publishes the agent's tools directly (get_plan, get_progress, upsert_goal,
 * set_schedule, get_fund, …) so Claude calls them without a second model.
 *
 * Auth (temporary): a long random bearer token in MCP_ACCESS_TOKEN. Works for
 * Claude Code / Claude Desktop configs that can send headers. For claude.ai
 * custom connectors, replace with OAuth (see docs/PLAN.md, "MCP auth").
 */
const bearerToken: AuthFn<Request> = async (request) => {
  const expected = process.env.MCP_ACCESS_TOKEN;
  if (!expected || expected.length < 32) return null;
  const got = extractBearerToken(request.headers.get("authorization"));
  if (!got) return null;
  const a = Buffer.from(got);
  const b = Buffer.from(expected);
  if (a.length !== b.length || !timingSafeEqual(a, b)) return null;
  return {
    authenticator: "mcp-bearer",
    principalType: "user",
    principalId: "household",
    attributes: {},
  };
};

export default mcpChannel({
  auth: [bearerToken, localDev()],
  route: "/mcp",
  agent: false,
  tools: true,
});
