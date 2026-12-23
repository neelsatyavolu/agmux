/**
 * consult (second opinions) MCP server, as agmux registers it with Claude,
 * Codex and Grok sessions. Bundled to dist/agmux-consult-mcp.bundle.mjs.
 *
 * It is `consult serve` from the pinned consult-mcp package, with two agmux
 * differences:
 *   - list_sessions / ask_session / send_message use agmux's own session list
 *     and delivery (agmux-consult-sessions.mjs), so they cover every agmux
 *     session and can wake any of them.
 *   - It never touches consult's hooks or registrations in the CLIs' configs.
 * Advisors run with consult's unchanged read-only, no-MCP flags.
 *
 * No shebang here: build.mjs adds exactly one.
 */

import { answerTeamAsk, createAgmuxServer, errorMessage, serveStdio } from "./agmux-consult-server.mjs";

async function main() {
  const shutdown = new AbortController();
  if (process.argv.includes("--answer-team-ask")) return answerTeamAsk({ shutdown });
  const { server } = await createAgmuxServer({ shutdown });
  await serveStdio(server, shutdown);
}

main().catch((err) => {
  process.stderr.write(`agmux consult: ${errorMessage(err)}\n`);
  process.exit(1);
});
