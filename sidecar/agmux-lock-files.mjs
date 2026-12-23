/**
 * File steps of the stores' locks and writes that differ on Windows.
 * A lock is published as a symlink to its owner folder. Windows only lets administrators and
 * Developer Mode make symlinks, so there the owner folder itself is renamed into place, which is
 * as atomic (the stores read both forms). Windows also refuses to rename a file or folder while
 * any process has it, or a file in it, open; that passes within milliseconds, so it is retried.
 */

import { lstatSync, renameSync, symlinkSync } from "node:fs";
import { dirname, join } from "node:path";

const BUSY_CODES = new Set(["EPERM", "EACCES", "EBUSY"]);
const BUSY_RETRY_MS = 1_000;
const sleepArray = new Int32Array(new SharedArrayBuffer(4));

let symlink = symlinkSync;

/** Tests stand in Windows' refusal here; null restores the real one. */
export function setSymlinkForTest(replacement) {
  symlink = replacement ?? symlinkSync;
}

function present(path) {
  try { lstatSync(path); return true; } catch { return false; }
}

/** renameSync that waits out another process having the file open on Windows. */
export function renameWhenFree(from, to, { platform = process.platform, rename = renameSync } = {}) {
  const deadline = Date.now() + BUSY_RETRY_MS;
  while (true) {
    try {
      return rename(from, to);
    } catch (error) {
      if (platform !== "win32" || !BUSY_CODES.has(error?.code) || Date.now() >= deadline) throw error;
      Atomics.wait(sleepArray, 0, 0, 5);
    }
  }
}

/** Makes `path` the lock whose owner folder is its sibling `targetName`; EEXIST if one is there. */
export function publishLock(targetName, path) {
  try {
    symlink(targetName, path, "dir");
  } catch (error) {
    if (error?.code !== "EPERM") throw error;
    const taken = () => Object.assign(new Error(`lock already exists: ${path}`), { code: "EEXIST" });
    if (present(path)) throw taken();
    try {
      renameSync(join(dirname(path), targetName), path);
    } catch (renameError) {
      // Another process published first, or is reading ours: both are contention.
      if (present(path) || BUSY_CODES.has(renameError?.code)) throw taken();
      throw renameError;
    }
  }
}
