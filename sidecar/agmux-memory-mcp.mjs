/**
 * agmux-memory MCP server (stdio, JSON-RPC 2.0).
 *
 * Tools:
 *   memory_list / memory_get / memory_add / memory_update / memory_archive
 *   session_list / session_get / session_upsert / session_excerpt
 *   search — keyword index over memory + sessions (progressive disclosure)
 *
 * Env:
 *   AGMUX_MEMORY_STORE — path to memory.json
 *   AGMUX_MEMORY_MD    — path to MEMORY.md projection
 *   AGMUX_HANDOFF_STORE — path to handoffs.json
 *   AGMUX_SESSIONS_MD   — path to SESSIONS.md projection
 *   AGMUX_PROJECT_ID   — project uuid (metadata; legacy: AGMUX_THREAD_ID)
 *
 * No external deps — hand-rolled MCP tool surface over stdin/stdout.
 *
 * Shebang is added only by esbuild banner in build.mjs. Do NOT put
 * `#!/usr/bin/env node` here — a double shebang in the bundle is a
 * SyntaxError under `node dist/*.bundle.mjs` (Claude/Codex MCP fail).
 */

import readline from "node:readline";
import { ensureStore, loadStore, renderMemoryMarkdown, resolvePaths } from "./agmux-memory-store.mjs";
import { TOOLS, handleTool } from "./agmux-memory-tools.mjs";

const SERVER_INFO = { name: "agmux-memory", version: "1.3.0" };
const PROTOCOL_VERSION = "2024-11-05";

function send(msg) {
  process.stdout.write(JSON.stringify(msg) + "\n");
}

function respond(id, result) {
  send({ jsonrpc: "2.0", id, result });
}

function respondError(id, code, message) {
  send({ jsonrpc: "2.0", id, error: { code, message } });
}

function handleMessage(msg) {
  if (!msg || typeof msg !== "object" || Array.isArray(msg)) {
    respondError(null, -32600, "Invalid Request");
    return;
  }

  // Notifications (no id) — ignore most; initialized is a no-op ack
  if (msg.method && msg.id === undefined) {
    return;
  }

  const { id, method, params } = msg;
  if (!method || typeof method !== "string") {
    respondError(id ?? null, -32600, "Invalid Request");
    return;
  }

  try {
    switch (method) {
      case "initialize": {
        respond(id, {
          protocolVersion: PROTOCOL_VERSION,
          capabilities: { tools: {}, resources: {} },
          serverInfo: SERVER_INFO,
        });
        break;
      }
      case "ping": {
        respond(id, {});
        break;
      }
      case "tools/list": {
        respond(id, { tools: TOOLS });
        break;
      }
      case "tools/call": {
        const name = params?.name;
        const args = params?.arguments ?? {};
        if (!name) {
          respondError(id, -32602, "tools/call requires name");
          break;
        }
        if (!args || typeof args !== "object" || Array.isArray(args)) {
          respondError(id, -32602, "tools/call arguments must be an object");
          break;
        }
        // handleTool is async (room tools do socket I/O); errors inside are
        // already converted to errText, so this catch is a last resort.
        handleTool(name, args)
          .then((result) => respond(id, result))
          .catch((e) => respondError(id, -32603, e?.message || String(e)));
        break;
      }
      case "resources/list": {
        // Optional: expose MEMORY.md as a resource for clients that support it
        const { mdPath } = resolvePaths();
        respond(id, {
          resources: [
            {
              uri: "agmux-memory://MEMORY.md",
              name: "Project MEMORY.md",
              description: "Local Markdown projection of project memory",
              mimeType: "text/markdown",
            },
          ],
        });
        // silence unused in some paths
        void mdPath;
        break;
      }
      case "resources/read": {
        const uri = params?.uri;
        if (uri !== "agmux-memory://MEMORY.md") {
          respondError(id, -32602, "unknown resource URI");
          break;
        }
        const { storePath, mdPath, projectId } = resolvePaths();
        const store = loadStore(storePath, projectId);
        const text = renderMemoryMarkdown(store);
        respond(id, {
          contents: [
            {
              uri,
              mimeType: "text/markdown",
              text,
            },
          ],
        });
        void mdPath;
        break;
      }
      default: {
        // Method not found — MCP clients tolerate this for optional methods
        respondError(id, -32601, `Method not found: ${method}`);
      }
    }
  } catch (e) {
    respondError(id, -32603, e?.message || String(e));
  }
}

// Ensure store + projection exist on startup so agents can Read the file immediately.
try {
  ensureStore();
} catch (e) {
  // Non-fatal: tools will still work on first write
  process.stderr.write(`[agmux-memory] startup materialize failed: ${e?.message || e}\n`);
}

const rl = readline.createInterface({ input: process.stdin, crlfDelay: Infinity });
rl.on("line", (line) => {
  const trimmed = line.trim();
  if (!trimmed) return;
  let msg;
  try {
    msg = JSON.parse(trimmed);
  } catch (error) {
    respondError(null, -32700, `Parse error: ${error?.message || error}`);
    return;
  }
  // Support batch arrays (rare)
  if (Array.isArray(msg)) {
    for (const m of msg) handleMessage(m);
  } else {
    handleMessage(msg);
  }
});

rl.on("close", () => {
  process.exit(0);
});
