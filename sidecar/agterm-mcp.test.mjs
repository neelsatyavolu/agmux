import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { EventEmitter } from "node:events";
import { mkdtempSync, existsSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import net from "node:net";
import os from "node:os";
import path from "node:path";
import { PassThrough } from "node:stream";
import { test } from "node:test";
import { renameHints, repoEnv } from "./agterm-memory-tools.mjs";
import { runRemote, tail, waitForSession } from "./agterm-tabs.mjs";

const HERE = import.meta.dirname;

/** agterm's socket, answering from `answers` (method → result, function or Error) and recording calls. */
async function fakeApp(answers) {
  const dir = mkdtempSync(path.join(os.tmpdir(), "agterm-mcp-"));
  const socket = path.join(dir, "s.sock");
  const calls = [];
  const server = net.createServer((conn) => {
    let buffer = "";
    conn.on("data", (chunk) => {
      buffer += chunk;
      const nl = buffer.indexOf("\n");
      if (nl < 0) return;
      const { id, method, params } = JSON.parse(buffer.slice(0, nl));
      calls.push({ method, params });
      const answer = typeof answers[method] === "function" ? answers[method](params) : answers[method];
      conn.end(JSON.stringify(answer === undefined || answer instanceof Error
        ? { id, error: { message: answer?.message ?? `unknown ${method}` } } : { id, result: answer }) + "\n");
    });
    conn.on("error", () => {});
  });
  await new Promise((resolve) => server.listen(socket, resolve));
  return { dir, socket, calls, close: () => { server.close(); rmSync(dir, { recursive: true, force: true }); } };
}

/** The server as a child process, driven over stdio as an agent would. */
function startServer(env, file = process.env.AGTERM_MCP_BUNDLE || path.join(HERE, "agterm-mcp.mjs")) {
  const clean = Object.fromEntries(Object.entries(process.env).filter(([k]) => !/^(AGTERM|AGMUX|XANOM)_/.test(k)));
  const child = spawn(process.execPath, [file], { env: { ...clean, ...env }, stdio: ["pipe", "pipe", "inherit"] });
  const waiting = new Map();
  let buffer = "";
  child.stdout.setEncoding("utf8").on("data", (chunk) => {
    buffer += chunk;
    for (let nl; (nl = buffer.indexOf("\n")) >= 0; buffer = buffer.slice(nl + 1)) {
      const message = JSON.parse(buffer.slice(0, nl));
      waiting.get(message.id)?.(message);
    }
  });
  let next = 1;
  const send = (method, params) => new Promise((resolve) => {
    const id = next++;
    waiting.set(id, resolve);
    child.stdin.write(JSON.stringify({ jsonrpc: "2.0", id, method, params }) + "\n");
  });
  return {
    start: () => send("initialize", { protocolVersion: "2025-06-18", capabilities: {}, clientInfo: { name: "claude-code", version: "1" } }),
    tools: async () => (await send("tools/list", {})).result.tools,
    call: async (name, args = {}) => (await send("tools/call", { name, arguments: args })).result,
    stop: () => child.kill(),
  };
}

const APP = {
  "app.status": { app: "agterm", features: ["tabs", "notify", "usage"] },
  "team.status": { teamSessions: false },
  "sessions.list": { sessions: [{ session_id: "tab-2", agent: "codex", title: "Tests", status: "idle", cwd: "/r" }] },
  "tabs.open": { tab_id: "tab-9" },
  "tabs.read": { tab_id: "tab-9", title: "server", text: "listening on 3000" },
  "tabs.type": { ok: true },
};

test("one server named agterm has the agents, memory and terminal tools", async (t) => {
  const app = await fakeApp(APP);
  const store = path.join(app.dir, "projects", "p");
  const server = startServer({
    AGTERM_TEAM_SOCK: app.socket, AGTERM_TAB_ID: "tab-1", AGTERM_COMPUTERS: "1", AGMUX_PROJECT_ID: "p", AGMUX_SESSION_ID: "agterm-tab-1",
    AGMUX_MEMORY_STORE: path.join(store, "memory.json"), AGMUX_HANDOFF_STORE: path.join(store, "handoffs.json"),
    AGMUX_MEMORY_MD: path.join(store, "MEMORY.md"), AGMUX_SESSIONS_MD: path.join(store, "SESSIONS.md"),
  });
  t.after(() => { server.stop(); app.close(); });
  const hello = await server.start();
  assert.equal(hello.result.serverInfo.name, "agterm");
  assert.ok(hello.result.instructions.length < 2048, "Claude Code cuts instructions at 2 KB");
  const tools = await server.tools();
  const names = tools.map((x) => x.name);
  for (const name of ["list_sessions", "ask_session", "send_message", "wait_for_session", "read_broadcasts", "ask_agent", "review_changes",
    "memory_search", "memory_add", "memory_set_state", "handoff_write", "open_tab", "read_tab", "type_in_tab", "close_tab", "notify_user",
    "get_usage", "agterm_status", "list_computers", "run_on_computer"]) assert.ok(names.includes(name), name);
  assert.equal(new Set(names).size, names.length);
  assert.ok(!names.some((n) => n.startsWith("room_") || n.startsWith("debug_") || n === "list_team_sessions"));
  for (const tool of tools) assert.ok(!/\bagmux\b/.test(tool.description), `${tool.name} mentions agmux`);

  const added = await server.call("memory_add", { title: "Build on Windows", content: "Use mingw", kind: "fact" });
  assert.ok(!added.isError, added.content[0].text);
  const found = await server.call("memory_search", { query: "mingw" });
  assert.match(found.content[0].text, /Build on Windows/);
  const handoff = await server.call("handoff_write", { summary: "Did the thing" });
  assert.match(handoff.content[0].text, /agterm-tab-1/);
  assert.ok(existsSync(path.join(store, "handoffs.json")));

  assert.match((await server.call("open_tab", { agent: "codex", prompt: "Fix it" })).content[0].text, /tab-9 with codex/);
  const opened = app.calls.find((c) => c.method === "tabs.open").params;
  assert.equal(opened.callerThreadId, "tab-1");
  assert.equal(opened.prompt, "Fix it");
  assert.match((await server.call("read_tab", { tab_id: "tab-9" })).content[0].text, /listening on 3000/);
  assert.ok((await server.call("open_tab", { prompt: "no agent" })).isError);
  assert.ok((await server.call("type_in_tab", { tab_id: "tab-9" })).isError);
  const closed = await server.call("close_tab", { tab_id: "tab-2" });
  assert.ok(closed.isError);
});

test("features the app lacks, and memory outside a repo, are left out", async (t) => {
  const app = await fakeApp({ ...APP, "app.status": { features: ["notify"] }, "team.status": { teamSessions: true } });
  const server = startServer({ AGTERM_TEAM_SOCK: app.socket });
  t.after(() => { server.stop(); app.close(); });
  await server.start();
  const names = (await server.tools()).map((x) => x.name);
  assert.ok(names.includes("notify_user") && names.includes("list_team_sessions"));
  assert.ok(!names.some((n) => ["open_tab", "get_usage", "memory_add", "run_on_computer"].includes(n)));
});

test("run_on_computer without a folder uses the WSL tab's own", { skip: process.platform === "win32" }, async (t) => {
  const app = await fakeApp(APP);
  const remote = path.join(app.dir, "agterm-remote");
  writeFileSync(remote, '#!/bin/sh\necho "in $AGTERM_WSL_CWD"\n', { mode: 0o755 });
  const server = startServer({ AGTERM_TEAM_SOCK: app.socket, AGTERM_TAB_ID: "t", AGTERM_COMPUTERS: "1", AGTERM_REMOTE: remote, AGTERM_WSL: "Ubuntu", AGTERM_WSL_CWD: "/home/me/shop" });
  t.after(() => { server.stop(); app.close(); });
  await server.start();
  assert.match((await server.call("run_on_computer", { command: "make" })).content[0].text, /in \/home\/me\/shop/);
  assert.match((await server.call("run_on_computer", { command: "make", cwd: "/home/me/api" })).content[0].text, /in \/home\/me\/api/);
});

test("a WSL tab's repo gets its own store, and agent tools can be off", async (t) => {
  const app = await fakeApp(APP);
  const server = startServer({ AGTERM_TEAM_SOCK: app.socket, AGTERM_TAB_ID: "t", AGTERM_PROJECTS_DIR: app.dir, AGTERM_REPO: "Ubuntu:/home/me/r", AGTERM_AGENT_TOOLS: "0" });
  t.after(() => { server.stop(); app.close(); });
  await server.start();
  const names = (await server.tools()).map((x) => x.name);
  assert.ok(names.includes("memory_add") && names.includes("open_tab") && !names.includes("list_sessions"));
  await server.call("handoff_write", { summary: "from WSL" });
  const file = repoEnv(app.dir, "Ubuntu:/home/me/r").AGMUX_HANDOFF_STORE;
  assert.match(readFileSync(file, "utf8"), /from WSL/);
});

test("waiting: a session finishes, needs its user, closes or runs out of time", async () => {
  const wait = (statuses, more = {}) => {
    let i = 0, clock = 0;
    const list = async () => {
      const status = statuses[Math.min(i++, statuses.length - 1)];
      return status ? [{ session_id: "a", status }] : [];
    };
    return waitForSession({ list, sessionId: "a", timeoutMs: 60_000, pollMs: 0, now: () => (clock += 1_000), ...more });
  };
  assert.equal((await wait(["working", "working", "done"])).outcome, "finished");
  assert.equal((await wait(["idle", "working", "needs_you"])).outcome, "needs_you");
  assert.equal((await wait(["working", null])).outcome, "closed");
  assert.equal((await wait(["working"])).outcome, "timeout");
  assert.equal((await wait(["idle"])).outcome, "finished");
  await assert.rejects(wait([null]), /no session a/);
});

test("hints use agterm's tool names; saved text is untouched", () => {
  assert.equal(renameHints("   → next: session_get → session_excerpt"), "   → next: handoff_get → handoff_excerpt");
  assert.equal(renameHints("we renamed session_get"), "we renamed session_get");
});

test("tail keeps the end at a line break", () => {
  assert.equal(tail("short"), "short");
  assert.match(tail("a\n".repeat(50) + "last", 20), /left out]\n(a\n)*last$/);
});

test("a WSL agent's commands go to Windows' agterm-remote with its Linux folder", async () => {
  const started = [];
  const spawnImpl = (command, args, options) => {
    started.push({ command, args, options });
    const child = new EventEmitter();
    child.stdout = new PassThrough();
    child.stderr = new PassThrough();
    setImmediate(() => child.emit("close", 0));
    return child;
  };
  const env = { AGTERM_REMOTE: "C:\\bin\\agterm-remote.exe", AGTERM_WSL: "Ubuntu", AGTERM_WSL_CWD: "/home/me/shop" };
  await runRemote(["list"], { env, spawnImpl });
  await runRemote(["run"], { env, cwd: "/home/me/api", spawnImpl });
  await runRemote(["run"], { env: {}, cwd: "/Users/me/api", spawnImpl });
  assert.deepEqual(started.map((s) => [s.command, s.options.cwd, s.options.env?.AGTERM_WSL_CWD]), [
    [env.AGTERM_REMOTE, undefined, "/home/me/shop"],
    [env.AGTERM_REMOTE, undefined, "/home/me/api"],
    ["agterm-remote", "/Users/me/api", undefined],
  ]);
});
