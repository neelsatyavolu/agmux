import assert from "node:assert/strict";
import { lstatSync, mkdtempSync, readdirSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, beforeEach, describe, it } from "node:test";
import { renameWhenFree, setSymlinkForTest } from "./agmux-lock-files.mjs";
import { addEntry, withStore } from "./agmux-memory-store.mjs";
import { upsertSession, withHandoffStore } from "./agmux-handoff-store.mjs";

const refuse = () => { throw Object.assign(new Error("operation not permitted, symlink"), { code: "EPERM" }); };

describe("locks where symlinks aren't allowed (Windows)", () => {
  let dir;
  beforeEach(() => { dir = mkdtempSync(join(tmpdir(), "agmux-lock-")); setSymlinkForTest(refuse); });
  afterEach(() => { setSymlinkForTest(null); rmSync(dir, { recursive: true, force: true }); });

  it("saves memory and handoffs, holding a folder as the lock and leaving nothing behind", () => {
    const store = join(dir, "memory.json");
    const env = {
      AGMUX_PROJECT_ID: "p", AGMUX_MEMORY_STORE: store, AGMUX_MEMORY_MD: join(dir, "MEMORY.md"),
      AGMUX_HANDOFF_STORE: join(dir, "handoffs.json"), AGMUX_HANDOFF_MD: join(dir, "HANDOFFS.md"),
    };
    for (const title of ["one", "two"]) {
      withStore(env, (current) => {
        assert.equal(lstatSync(`${store}.lock`).isDirectory(), true);
        return addEntry(current, { title, content: title });
      });
    }
    withHandoffStore(env, (current) => upsertSession(current, { id: "s", title: "S", summary: "x" }));
    assert.deepEqual(readdirSync(dir).filter((name) => name.includes(".lock")), []);
  });
});

describe("renameWhenFree", () => {
  const busy = (times) => { let left = times; return () => { if (left-- > 0) throw Object.assign(new Error("busy"), { code: "EPERM" }); return "done"; }; };
  it("waits on Windows only", () => {
    assert.equal(renameWhenFree("a", "b", { platform: "win32", rename: busy(3) }), "done");
    assert.throws(() => renameWhenFree("a", "b", { platform: "darwin", rename: busy(1) }), /busy/);
  });
});
