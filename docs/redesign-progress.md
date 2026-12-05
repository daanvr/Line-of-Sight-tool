# Redesign progress

What is done, what is next, and the decisions taken. A later session can continue from this file, [redesign.md](redesign.md) (the design) and [redesign-brief.md](redesign-brief.md) (the task).

## Status

| Phase | What | State | Release |
| --- | --- | --- | --- |
| 0 | Design document | done | (no release) |
| 1 | Shared core, clutter levels, hover switch, gamification, Classic fixes | next | 1.6.0 |
| 2 | Modern | to do | 1.7.0 |
| 3 | Codex | to do | 1.8.0 |
| 4 | Phones, all three | to do | 1.9.0 |

## How to test on this machine

- **Never run WebGL on the GPU of this Mac mini.** Use only `tools/test/` (headless Chrome with SwiftShader). `node tools/test/gate.js` proves the renderer first; every script runs the same gate and aborts if the renderer is not SwiftShader.
- `cd tools/test && npm install` once (puppeteer-core 19, the newest that runs on the Node 15 installed here; `node_modules` is git-ignored).
- `node tools/test/states.js <outdir> "<path?query>" [WxH] [mobile]` walks the app through its main states and writes screenshots to `tools/test/out/<outdir>/` (git-ignored). `LOS_LIVE=1` runs it against the live site.
- The harness starts `serve.py` on port 8731 itself and stops it, blocks every non-GET request to Wikimedia hosts, and has a hard time limit.
- Commit and push before each test run.
- Baseline of 1.5.0: `node tools/test/states.js baseline-1.5.0 versions/1.5.0/`.

## Decisions

See section 9 of the design document. Added while working:

- Phase 4 (phones) is done by this session as its own phase, not by a separate session: this session was itself started by another session, and the app refuses to start further sessions from it without the user, who is away.
- puppeteer-core is pinned to 19.11.1 because Node here is 15.2.

## Log

- 2026-12-05: brief committed; test harness written and gated (renderer: SwiftShader); 1.5.0 baseline screenshots taken; Codex 2.8.0 packages inspected (tokens as CSS custom properties, component CSS with CSS-only classes, icons as SVG path strings; licences GPL-2.0+ and MIT); design document written.
