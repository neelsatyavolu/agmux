/**
 * Project memory as agterm's server offers it: the same store and handler as agmux's memory server
 * (agmux-memory-tools.mjs), with fewer tools and names that don't collide with the session tools.
 * A handoff is what agmux's server calls a session; archive, restore, resolve and reopen are one tool.
 */

import { createHash } from "node:crypto";
import { mkdirSync } from "node:fs";
import { dirname, join } from "node:path";
import { z } from "zod";
import { TOOLS, handleTool } from "./agmux-memory-tools.mjs";
import { ensureStore } from "./agmux-memory-store.mjs";

/** agterm's name → the shared handler's name. */
const RENAMED = {
  memory_search: "search",
  memory_list: "memory_list",
  memory_get: "memory_get",
  memory_add: "memory_add",
  memory_update: "memory_update",
  memory_supersede: "memory_supersede",
  handoff_write: "session_upsert",
  handoff_list: "session_list",
  handoff_get: "session_get",
  handoff_excerpt: "session_excerpt",
};
const READ_ONLY = new Set(["memory_search", "memory_list", "memory_get", "handoff_list", "handoff_get", "handoff_excerpt"]);

const DESCRIPTIONS = {
  memory_search: "Search this repo's memory: what agents saved and their handoffs from past sessions. Use it when a task touches something earlier work may have covered. Results are short; memory_get and handoff_get give the full text.",
  memory_list: "List what is saved in this repo's memory, newest first. [BINDING] entries are constraints to follow; [IMPORTANT] ones are worth attention.",
  memory_add: "Save something the next agent in this repo would otherwise have to rediscover: a decision and why, a gotcha, a convention, a command that must be run a certain way. One specific fact per entry, with file names. Not what the code, README or git log already say, never secrets, and not routine progress (that is handoff_write). Set binding only for a constraint you verified that every agent must follow.",
  handoff_write: "Write this session's handoff for the next agent: what you did, what is left and what to watch for, in a few lines. Call it before your final reply in any turn where you changed files. It replaces this session's earlier handoff.",
  handoff_list: "List recent handoffs from agent sessions in this repo, newest first.",
  handoff_get: "One session's handoff in full, with its transcript's path when known.",
  handoff_excerpt: "A bounded slice of a past session's transcript, for details its handoff leaves out. Start small.",
};

const HINT_NAMES = [
  ["session_upsert", "handoff_write"], ["session_excerpt", "handoff_excerpt"], ["session_list", "handoff_list"], ["session_get", "handoff_get"],
];

/** Points the shared handler's own hints ("→ next: session_get") at agterm's names, leaving saved text alone. */
export function renameHints(text) {
  return text
    .split("\n")
    .map((line) =>
      /^\s*→ next:|^1\) Review hits|^Progressive:|^Next: if you need|^No FTS matches/.test(line)
        ? HINT_NAMES.reduce((l, [from, to]) => l.replaceAll(from, to), line)
        : line)
    .join("\n");
}

/** The env the store reads for a repo known only by path (a WSL tab), as agterm's apps make it. */
export function repoEnv(projectsDir, repoKey, sessionId) {
  const id = `agterm-${createHash("sha256").update(repoKey).digest("hex").slice(0, 16)}`;
  const file = (name) => join(projectsDir, id, name);
  return {
    AGMUX_PROJECT_ID: id,
    AGMUX_MEMORY_STORE: file("memory.json"),
    AGMUX_HANDOFF_STORE: file("handoffs.json"),
    AGMUX_MEMORY_MD: file("MEMORY.md"),
    AGMUX_SESSIONS_MD: file("SESSIONS.md"),
    ...(sessionId ? { AGMUX_SESSION_ID: sessionId } : {}),
  };
}

/** Whether this server has a memory store; fills it in from AGTERM_REPO when only that is set. */
export function memoryConfigured(env = process.env) {
  if (!env.AGMUX_MEMORY_STORE && env.AGTERM_PROJECTS_DIR && env.AGTERM_REPO) {
    Object.assign(env, repoEnv(env.AGTERM_PROJECTS_DIR, env.AGTERM_REPO, env.AGTERM_TAB_ID && `agterm-${env.AGTERM_TAB_ID}`));
  }
  return Boolean(env.AGMUX_MEMORY_STORE);
}

export function registerMemoryTools(server, { sessionId, env = process.env, call = handleTool }) {
  // The store writes into its folder but doesn't create it.
  mkdirSync(dirname(env.AGMUX_MEMORY_STORE), { recursive: true });
  try {
    ensureStore(env);
  } catch (err) {
    process.stderr.write(`agterm: couldn't prepare the project memory: ${err?.message ?? err}\n`);
  }
  const run = async (name, args) => {
    const result = await call(name, args);
    return { ...result, content: result.content.map((c) => (c.type === "text" ? { ...c, text: renameHints(c.text) } : c)) };
  };
  for (const [name, original] of Object.entries(RENAMED)) {
    const def = TOOLS.find((t) => t.name === original);
    const shape = z.fromJSONSchema(def.inputSchema).shape;
    if (name === "handoff_write") delete shape.id;
    server.registerTool(
      name,
      {
        description: DESCRIPTIONS[name] ?? def.description,
        inputSchema: shape,
        annotations: { readOnlyHint: READ_ONLY.has(name), destructiveHint: false, idempotentHint: false, openWorldHint: false },
      },
      (args) => run(original, name === "handoff_write" ? { ...args, id: sessionId } : args),
    );
  }
  server.registerTool(
    "memory_set_state",
    {
      description: "Archive a memory entry that no longer applies, or restore it; mark an issue entry resolved, or reopen it.",
      inputSchema: { id: z.string().min(1), state: z.enum(["archived", "restored", "resolved", "reopened"]) },
      annotations: { readOnlyHint: false, destructiveHint: false, idempotentHint: true, openWorldHint: false },
    },
    ({ id, state }) =>
      run({ archived: "memory_archive", restored: "memory_restore", resolved: "memory_resolve", reopened: "memory_reopen" }[state], { id }),
  );
}
