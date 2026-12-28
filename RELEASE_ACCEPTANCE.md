# Installed-app release acceptance

Run on a disposable macOS user account/test Mac, with test projects and provider accounts. Never reset the developer's live database, credentials or sessions. Record candidate version/commit, macOS version, architecture, previous public version and the result of each check. A build or unit test is not evidence for these flows. Run on Apple Silicon and Intel before claiming both are verified.

- Fresh install: open the signed/notarized DMG, install and launch without terminal workarounds.
- First run with no agents: setup explains installation and login; skipping or cancelling folder selection is safe; optional appearance/local-model setup does not block the short path.
- First conversation: install/sign in to a primary provider, open a test project, send a read-only prompt, receive a reply. Repeat for every advertised chat and terminal provider, noting unsupported combinations.
- Approvals and stop: request a harmless operation requiring approval, deny once, approve once, stop a running turn, then send a follow-up. Background sessions retain approvals.
- Persistence: close/reopen window, quit/relaunch, reopen the same conversation and continue. Check provider history on disk as well as the UI. Do not confuse app UUIDs with provider IDs.
- Load: run several sessions, switch tabs/splits, hide/unhide and sleep/wake; check output, scroll position, responsiveness and orphan processes.
- Upgrade: upgrade the previous public version with existing conversations and app records. Confirm migration backup creation, records and settings preserved, updater download/signature/relaunch successful.
- Recovery: using a disposable data directory/account, exercise an unreadable database and failed migration. Recovery screen must offer Support, folder access and restart. Restore a known snapshot only after confirmation, verify the original files survive in backups, then relaunch successfully. No automatic reset.
- Support: send a clearly labeled test report to the deployed owner service, attach a screenshot and crash/log file, optionally include a saved performance capture. Confirm receipt ID, matching owner inbox entry, byte-identical owner download, anonymous access denied, status change and no duplicate on double-click. Check offline failure retains the draft. Remove test artifacts using an authorized maintenance flow.
- Teams: verify new-session activity and coverage labels; missing provider history must remain partial and must not be advertised as complete cost/invoice reconciliation.

Record failures and platform/provider coverage explicitly. Do not check off unperformed steps. Service changes (support schema and private attachment bucket) must be deployed before distributing a desktop that depends on them.

## v4.4.2 — 2026-12-27

Candidate from master `5ef25261` plus the version bump: Tauri 2.10.3 → 2.11.6 and other dependency security updates, the vendored wry patch carried forward from 0.54.4 to 0.55.1, GPT-6.2 Astra and Sol in the pickers, agents reaching other computers through agterm, and plain MIT license. Claude Agent SDK stays on ^0.3.322 (0.3.358 was available; owner chose to proceed without upgrading). Machine: macOS 27.3, Apple Silicon. Previous public version: v4.4.1.

Automated checks on `979d251e` (pass): `npx tsc --noEmit`; `npm test` — 7204 passed, 14 skipped; `cd sidecar && npm test` — 335 passed; `cd src-tauri && cargo test -p xanom` — 2542 passed, 27 ignored; analytics 38 and teams 449 passed; debug `tauri build` succeeded. Remote relay: 71 passed, 7 failed, identical on the code before the updates. `5ef25261` only removes an unused lockfile.

Live checks: none. Drag-and-drop and typing on the new wry version, installed-app fresh-install, provider conversations, upgrade/recovery, support and Intel acceptance were not exercised. Do not represent these automated checks as installed-app acceptance.

## v4.4.1 — 2026-11-10

Candidate from master `cf3925b8` plus the version bump: Claude Fable 5.2 pricing and downloaded model prices, Teams counting Claude workflow agents and Codex subagents of agmux sessions, Usage no longer counting subagents as sessions (migration 048), and Claude Agent SDK 0.3.319 → 0.3.322 (release notes 0.3.321–0.3.322 reviewed: fixes and parity only, no breaking signals). Machine: macOS 27.2, Apple Silicon. Previous public version: v4.4.0.

Automated checks (pass): `npx tsc --noEmit`; `npm test` — 7204 passed, 14 skipped (one timing-sensitive CodexSessionView test failed once under heavy machine load and passed on focused and full reruns); `cd sidecar && npm test` — 323 passed; `cd src-tauri && cargo test -p xanom` — 2542 passed, 27 ignored. Teams and analytics services unchanged.

Live checks: none. Installed-app fresh-install, provider conversations, upgrade/recovery, support and Intel acceptance were not exercised. Do not represent these automated checks as installed-app acceptance.

## v4.3.6 — 2026-11-06

Candidate from master `52458247` plus the Teams/Usage pricing fix (Claude Haiku 5.5 and its >100k-token rate, Claude Sonnet 5.5 cache reads, GPT-6.1 Terra), consult session instructions, the Gemini hook script fix, the light-mode "Failed to start" banner, and Claude Agent SDK 0.3.309 → 0.3.319 (release notes 0.3.310–0.3.319 reviewed: additive or parity-only; the removed `file_unchanged` Read output is not used). Machine: macOS 27.2, Apple Silicon. Previous public version: v4.3.5.

Automated checks (pass): `npx tsc --noEmit`; `npm test` — 7196 passed, 14 skipped; `cd sidecar && npm test` — 323 passed; `cd src-tauri && cargo test -p xanom -- --test-threads=1` — 2518 passed, 27 ignored; analytics 29 and teams 423 tests and typechecks.

Live checks: none. Installed-app fresh-install, provider conversations, upgrade/recovery, support and Intel acceptance were not exercised. Do not represent these automated checks as installed-app acceptance.

## v4.3.5 — 2026-11-04

Candidate from `0679b6d8` (team sessions in agmux Teams and consult's team tools) on `2987fd17`, built in an isolated worktree to preserve unrelated local changes. Machine: macOS 27.2, Apple Silicon. Previous public version: v4.3.4.

Automated checks (pass): `npx tsc --noEmit`; `npm test` — 7196 passed, 14 skipped; `cd sidecar && npm test` — 318 passed; `cd src-tauri && cargo test -p xanom -- --test-threads=1` — 2515 passed, 27 ignored; analytics 29 and teams 414 tests and typechecks.

Live checks: the bundled consult's `--answer-team-ask` forked a real Claude Code session and answered through a local Teams Worker (wrangler dev, local D1) end to end; a real fork of a session saved in bypassPermissions answered with `--permission-mode default`. The Teams Worker with migration 017 is deployed (`11ab83a3`) and answered signed-out and signed-in smoke checks.

Installed-app fresh-install, provider conversations, upgrade/recovery, support and Intel acceptance were not exercised. Do not represent these automated checks as installed-app acceptance.

## v4.3.4 — 2026-10-22

Security-only candidate from `6cb69955`, built in an isolated worktree to preserve unrelated local changes. Machine: macOS 27.2, Apple Silicon. Previous public version: v4.3.2.

Automated checks: frontend typecheck/build pass; frontend 7196 passed and 14 skipped (one timing-sensitive test passed on focused and full reruns); sidecar 310 passed; Rust 2515 passed and 27 ignored; analytics 29 and teams 397 tests/typechecks passed before assembling the candidate.

The existing vendored WebView drag-crash patch is preserved. Network TLS, certificate roots, HTTP/2 and XML parsing dependencies are patched. Remaining cross-platform lockfile advisories concern Windows ZIP updating and unused optional MySQL RSA; neither appears in the macOS normal dependency graph.

Installed-app fresh-install, provider conversations, upgrade/recovery, support and Intel acceptance were not exercised. Do not represent these automated checks as installed-app acceptance.

## v4.3.2 — 2026-10-17

Candidate recorded before a signed DMG existed. Machine: macOS 27.2, Apple Silicon. Previous public version: v4.3.1. Parent commit at the start of the bump: `4752a7e4`.

Automated checks (pass):

- `npx tsc --noEmit`
- `npm test` — 7196 passed, 14 skipped (two phone-question tests were counting the phone Settings switches as answer choices; the tests now look only inside the question sheet)
- `cd sidecar && npm test` — 310 passed
- `cd analytics-service && npx tsc --noEmit && npm test` — 29 passed
- `cd src-tauri && cargo test -p xanom` — 2514 passed, 27 ignored
- `cd src-tauri && python3 -m unittest discover -s tests -p 'test_codex_diff_hook.py'` — 126 tests, 2 skipped

Not run on an installed app, so these are not accepted: fresh install of the signed DMG, first-run setup, a live conversation for each provider, approvals and stop, quit/relaunch persistence, load, upgrade from the installed v4.3.1, recovery, a real support submission, or Teams on the live site. Second opinions, the Muse terminal and the reworked account switching were not exercised end to end in an installed build or with teammate accounts. Intel was not tested on this Mac. The release workflow repeats the automated checks and builds both Mac architectures.

## v4.3.1 — 2026-10-01

Candidate recorded before a signed DMG existed. Machine: macOS 27.2, Apple Silicon. Previous public version: v4.3.0. Parent commit at the start of the bump: `a04ab9a7`.

Automated checks (pass):

- `npx tsc --noEmit`
- `npm test` — 7144 passed, 14 skipped
- `cd sidecar && npm test` — 301 passed
- `cd analytics-service && npm run typecheck && npm test` — 29 passed
- `cd src-tauri && cargo test -p xanom -- --test-threads=1` — 2484 passed, 26 ignored
- `cd src-tauri && python3 -m unittest discover -s tests -p 'test_codex_diff_hook.py'` — 126 tests, 1 skipped

Not run on an installed app, so these are not accepted: fresh install of the signed DMG, first-run setup, a live conversation for each provider, approvals and stop, quit/relaunch persistence, load, upgrade from the installed v4.3.0, recovery, a real support submission, or Teams on the live site. This release's phone fixes (questions, approvals, messages, Stop and model changes for Claude terminals) and the account-switch fixes were not exercised end to end on a phone or with teammate accounts. Intel was not tested on this Mac. The release workflow repeats the automated checks and builds both Mac architectures.

## v4.3.0 — 2026-09-26

Candidate recorded before a signed DMG existed. Machine: macOS 27.2, Apple Silicon. Previous public version: v4.2.0. Parent commit at the start of the bump: `02677c33`.

Automated checks (pass):

- `npx tsc --noEmit`
- `npm test` — 7098 passed, 14 skipped
- `cd sidecar && npm test`
- `cd analytics-service && npm run typecheck && npm test` — 29 passed
- `cd src-tauri && cargo test -p xanom -- --test-threads=1` — 2454 passed, 26 ignored
- `cd src-tauri && python3 -m unittest discover -s tests -p 'test_codex_diff_hook.py'` — 126 tests, 1 skipped

Not run on an installed app, so these are not accepted: fresh install of the signed DMG, first-run setup, a live conversation for each provider, approvals and stop, quit/relaunch persistence, load, upgrade from the installed v4.2.0, recovery, a real support submission, or Teams on the live site. Intel was not tested on this Mac. The release workflow repeats the automated checks and builds both Mac architectures.
