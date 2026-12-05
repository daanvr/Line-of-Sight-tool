# Redesign progress

What is done, what is next, and the decisions taken. A later session can continue from this file, [redesign.md](redesign.md) (the design) and [redesign-brief.md](redesign-brief.md) (the task).

## Status

| Phase | What | State | Release |
| --- | --- | --- | --- |
| 0 | Design document | done | (no release) |
| 1 | Shared core, clutter levels, hover switch, gamification, Classic fixes | done | 1.6.0 |
| 2 | Modern | done | 1.7.0 |
| 3 | Codex | done | 1.8.0 |
| 4 | Phones, all three | done | 1.9.0 |

## How to test on this machine

- **Never run WebGL on the GPU of this Mac mini.** Use only `tools/test/` (headless Chrome with SwiftShader). `node tools/test/gate.js` proves the renderer first; every script runs the same gate and aborts if the renderer is not SwiftShader.
- `cd tools/test && npm install` once (puppeteer-core 19, the newest that runs on the Node 15 installed here; `node_modules` is git-ignored).
- The harness starts `serve.py` on port 8731 itself and stops it, blocks every non-GET request to Wikimedia hosts, and has a hard time limit. `LOS_LIVE=1` runs a script against the live site. Screenshots go to `tools/test/out/<outdir>/` (git-ignored).
- The scripts, each `node tools/test/<script> <outdir> ...`:
  - `states.js <outdir> "<path?query>" [WxH] [mobile]`: walks the app through its 13 main states, one screenshot each. Works on any version (baseline: `states.js baseline-1.5.0 versions/1.5.0/`).
  - `features.js <outdir> <design> [WxH]`: asserts what every design must have: mount, intro, map levels (keys and on-screen), hover switch, what a click on a photo does, N / G / ? / Space, placing with Q / E and the two confirmations, progress, undo / redo, a **stubbed** save, every popover inside the window, no map button covered, live design switch, remembered after a reload.
  - `regress.js <outdir> <design> [WxH]`: asserts 1.5.0 behaviour: boots on 1.5.0's stored state, dragging a point, ⌘Z / ⇧⌘Z, double-click to add a subject, selecting an area end to end, every key of the 1.5.0 README including the Esc order and H-hold, no shortcut while typing in a text field, both right-click menus, placing from the gallery, a **stubbed failing** save and the failed-saves list, a basemap switch under focus and quiet, and that the archived 1.5.0 still boots afterwards.
  - `phone.js <outdir> <design> [WxH]`: asserts the phone layout of a design with **emulated touch** (a phone-sized viewport that reports touch; taps, drags, holds and a two-finger pinch are sent as touch events): mount and intro, the five screens, a tap selects, the crosshair and its two buttons (the point lands under the cross), zoom bar, joystick (tap steps, capped pan speed), hold and swipe (left camera, right subject, release in the middle, a quick drag pans, the map stays still), swiping the photo, the list, pinch on the photo, the tool banner, the gallery, the More screen, selecting an area with taps, a **stubbed** save, overlap of the controls, keys and mouse, landscape, live switch to the other two designs, and back to a desktop width.
  - `peek.js <outdir> "<query>" <WxH> [mobile|desktop] [js step ...]`: open once, run small steps, screenshot after each.
  - `fileurl.js`: boots `index.html` from `file://`.
- Screenshots taken right after a change can show a panel without its content (software rendering paints late). It is an artifact of the capture: a second screenshot of the same state is complete. `lib.shot` waits for an idle map to reduce it.
- **Commit before each test run and push to the branch `redesign-wip`** (`git push origin main:refs/heads/redesign-wip`), not to `main`: `main` is the live site, so it only gets finished releases. Delete the branch when the project is done.

## Decisions

See section 9 of the design document. Added while working:

- Phase 4 (phones) is done by this session as its own phase, not by a separate session: this session was itself started by another session, and the app refuses to start further sessions from it without the user, who is away.
- puppeteer-core is pinned to 19.11.1 because Node here is 15.2.
- Work in progress is pushed to the branch `redesign-wip`, never to `main`: the brief asks to commit and push before each test run, but `main` is served to real users, and a half-built core would break Classic for them.
- Classic at narrow windows (under 1180 px): the status and the edit bar get their own row under the title; the map-button column steps down under the edit bar (and under an open edit list when it fits) instead of being covered. Computed in `js/ui/classic.js`, because the edit bar changes width with its notes.
- Classic keeps Esc closing an empty-selection list (1.5.0 behaviour); that is a design policy (`escList`), so Modern and Codex can keep the list docked.
- The "edits" and "auto" (autosave) switches moved from the edit bar into the edit list's options row in Classic: rarely changed, and the bar must stay short.

- Modern's queue keeps the shared list's two filter rows (camera, subject) instead of the single chip row sketched in the design document: the shared filter is one component, and the rows say more.
- Modern: dialogs (gallery, wishes, lists, versions) cover the map and the inspector but leave the rail and the queue visible, so the list stays in view while you pick photos.
- Modern: tools are modes. Edit mode that a placement (`Q` / `E`) switched on is switched off again after the click, so Browse never leaves you able to drag a point by accident. Edit mode you chose yourself (`M`, `⇧E`) stays.
- Modern, narrow map column (both docks open in a window under about 1250 px): the status line hides first, then the search folds to its icon and opens on focus. Computed in `js/ui/modern.js` (`tight`, `tighter`), because it depends on which docks are open.
- Modern on a phone-sized window, until phase 4: the docks start closed and lie over the map when opened.
- `js/inspector.js` is a shared component (the selected photo as a docked panel), built once and placed by Modern and Codex; a design passes class names for its buttons.
- Codex: the instruction messages lie over the top edge of the map (absolutely placed) instead of in the toolbar's flow, so the map does not change size, and so does not jump, when a tool starts or stops.
- Codex: edit mode that a placement switched on stays on (the new point can be dragged at once, as in Classic), but only Move points chosen by the user shows the instruction message. Modern switches it off instead; both are deliberate.
- Codex says "publish" in its own controls. The lines the shared edit bar and the status line write ("unsaved, click Save", "remember to save", "Saved 2 photos") are re-worded for this design in `js/ui/codex.js` rather than adding a wording hook to the core. The failed-saves list keeps its title.
- Codex's two style sheets are loaded only when the design is active (the links are added by `js/ui/codex.js`, before `app.css`), so Classic and Modern do not download 180 KB they never use. The sheets only hold `.cdx-*` rules and `:root` tokens, so they cannot restyle the other designs after a live switch.
- The icons are generated from the Codex icon package by `tools/codex-icons.py` into `js/ui/codex-icons.js` (59 of them), instead of shipping the whole icon set.
- A design can draw its own toasts (`toast` in its definition) and its own two location fields in the inspector (`insp.locHtml`).
- Two small fixes found on the Codex screenshots apply to every design: the author name no longer repeats text that Commons hides for machines ("Unknown artistUnknown artist"), and the gallery's sub-line can no longer be squeezed under the tools row.

Phase 4 (phones):

- **One phone layout, three characters.** `js/phone.js` builds the phone layout once from the shared components; each design mounts it with its own options (which touch controls are on, labels, button markup, header, list as sheet) and styles it in its own sheet. Forking it three times would have tripled the gesture and screen code for no gain; the designs still differ in which controls carry the work and where things sit.
- **Phone or desktop follows the window size** (under 760 px wide, or a short side under 560 px) in Modern and Codex: their desktop layouts do not fit a narrow window, so a narrow desktop window gets the phone layout, and every phone control also works with a mouse (pointer events). **Classic also asks for a touch device** (`phoneNeedsTouch`): its desktop layout in a narrow window is what 1.5.0 users know, and a mouse user must not lose it (hover preview, click opens big, the full list).
- **All four touch controls exist in every design**, each with a switch under More, stored per design (`prefs.phone[design]`). Defaults: Classic crosshair + zoom bar; Modern hold-and-swipe + joystick + zoom bar; Codex crosshair + zoom bar.
- **The crosshair places at where the cross is drawn** (its screen position, unprojected), so it is exact when the photo and the buttons cover part of the map (Classic).
- **Hold and swipe places where the hold began**, not where the finger ends; the map's own gestures are switched off for the length of the gesture; the long-press menu and the click after it are swallowed. The gesture confirms which point was placed by itself, so it does not depend on the rewards switch.
- **Taps and holds are timed by the events' own timestamps**, not by when the page handles them: a map that is busy drawing must not turn a quick tap into a long press, or a pan into a hold. (Found because the software renderer used for testing is slow enough to show it.)
- **Joystick**: the fourth tap returns the zoom, not the map position (you may have panned since; jumping back would lose your place).
- **The tool banner** (Place here / Add corner / Finish / Cancel) lies over the action row in the thumb zone. It first lay over the top of the map and covered the cross on Codex's smaller map.
- **Edit mode goes off again after a placement on a phone** unless you switched it on yourself; in Classic on the desktop it stays on (1.5.0 behaviour).
- **A tap on a photo selects it in every design on a phone** (Classic's "click opens big" would hide the map on a small screen); the Photo screen and its tab open it.
- **Focus is set once**, the first time the tool runs on a phone; after that the level is the user's setting, shared with the desktop.
- **"Needs work only"** is a switch at the top of the List screen, on by default and remembered (`prefs.phone.todo`), as sketched; it is switched off again when the phone layout is left, so the desktop list is never filtered without a visible control.
- **The rest of the list's tools** (the filter rows, hiding a photo, saving the list, the Locator Tool) sit behind one options button on the List screen, so the list stays minimal. Sign in and sign out are a row under More.
- **Held sideways** every design puts the photo and the buttons beside the map (Classic too, where upright they float over it).
- The list's close button on a phone only leaves the List screen; emptying the list is a separate button under More, so a mis-tap cannot throw the list away.

## Log

- 2026-12-05: brief committed; test harness written and gated (renderer: SwiftShader); 1.5.0 baseline screenshots taken; Codex 2.8.0 packages inspected (tokens as CSS custom properties, component CSS with CSS-only classes, icons as SVG path strings; licences GPL-2.0+ and MIT); design document written.
- 2026-12-05: phase 1 built and released as 1.6.0. Tested with `states.js`, `features.js` (47 checks) and `regress.js` (46 checks) on Classic at 1440×900 and 1100×720, peeks at 1000×700, 820×1100 and 390×800, boot from `file://`. Saving only with stubs. Phone layout of Classic is not designed yet (phase 4): at 390 px it is usable but crowded, no worse than 1.5.0.
- 2026-12-05: phase 2 built and released as 1.7.0 (Modern). Tested with `features.js` on Modern (62 checks) at 1440×900 and 1100×720, `regress.js` on Modern (45 checks), `states.js` on Modern at both sizes with the screenshots reviewed, and Classic again after the core changes: `features.js` 49 checks, `regress.js` 46 checks. Saving only with stubs.
- 2026-12-05: 1.7.0 checked on the live site after the Pages build: `features.js` on Modern 62 checks and on Classic 49 checks, all passed; `versions/1.7.0/?ui=modern` opens. One check was unstable before that release: "after placing with Q the tool falls back to Browse" (Modern) failed in two runs in a row and then passed in three full runs and 24 isolated rounds with the same code. The cause was not found; the check now prints the state when it fails. It passed in every run since (four more).
- 2026-12-05: phase 3 built and released as 1.8.0 (Codex). Tested with `features.js` on Codex (76 checks) at 1440×900 and 1100×720, `regress.js` on Codex (45 checks), `states.js` on Codex at both sizes and peeks at the menus, the Map tab, help, the viewer, the gallery and a failed save, with the screenshots reviewed; Classic and Modern again after the core changes (`features.js` 51 and 64 checks, `regress.js` 46 and 45 checks); boot from `file://` with `?ui=codex` (the two Codex sheets load from disk). Saving only with stubs. The phone layout of Codex is a stop-gap until phase 4 (map on top, sidebar below).
- 2026-12-05: 1.8.0 checked on the live site after the Pages build: `features.js` on Codex 76 checks, on Modern 64 and on Classic 51, all passed; `versions/1.8.0/?ui=codex` opens with both Codex sheets.
- 2026-12-05: phase 4 built (phones). Tested with `phone.js` (touch emulation) on Classic, Modern and Codex at 390×844 and 360×740, each run ending with the phone held sideways (844×390), a live switch to the other two designs and a return to a desktop width (final pass, all passed: at 390×844 Classic 81 and Codex 82 checks on the release commit, Modern 80 one fix earlier; at 360×740 Classic 81, Modern 81 and Codex 81); the screenshots of every screen in every design were reviewed, and a first load with the phone held sideways and a tool running was looked at in each design. Desktop again after the core changes: `features.js` on Classic 51, Modern 64 and Codex 76 checks, `regress.js` on Classic 46, Modern 45 and Codex 45 checks, boot from `file://`. Saving only with stubs. Things the emulation showed and that were fixed on the way: a tap timed by the page instead of by the touch (a busy map turned taps into long presses), the tool banner covering the cross on Codex's small map (moved to the thumb zone), labels cut off on a 360 px phone, the map not following its box when the action row went away, and, found only in the last run of Classic at 360×740, the list options pushing the photos out of Classic's sheet (the list screen now scrolls as one and the sheet takes the full height while the options are open). In that same run the landscape placement check (740×360) was 4 px off where 3 px is allowed; it was not seen again. The check now measures the map's own screen → ground → screen round trip first and allows for it (the likely cause on terrain, as with hold and swipe, but not shown for certain).
- 2026-12-05: a Mapbox error seen once in a Modern phone run ("this.expression.evaluate is not a function", five frames): switching the map level to or from Quiet flipped the point sizes between plain and feature-state driven expressions, the race `js/map.js` already avoids for opacity. Present since 1.6.0; the size expressions now have one shape in every level.
- 2026-12-05: one phone check failed once and never again: "a one-finger drag pans the map" in Codex, right after "Camera here" (the map centre did not change at all). Ten rounds of the same steps with the events logged all panned (Mapbox starts a pan on the second touch move; a drag whose moves arrive as one would not pan, which is the likely cause under the slow software renderer, but it was not reproduced). The test's drags now take more, slower steps. Not explained for certain.
- 2026-12-05: phase 4 released as 1.9.0 and checked on the live site after the Pages build (`version.json` there says 1.9.0): `phone.js` at 390×844 on Classic 81, Modern 81 and Codex 82 checks, `features.js` on Classic 51, Modern 64 and Codex 76 checks, all passed; `versions/1.9.0/?ui=codex` opens in its phone layout. Also live: Codex at 360×740, 82 checks passed, and the list options with the phone held sideways (844×390) looked at in Classic and Modern (the list screen scrolls, the last photo is reachable). Not run live: `regress.js`. With this the brief's four phases are done; the work-in-progress branch `redesign-wip` is deleted.
- Limits of the phone tests, so nobody reads more into them: touch is emulated (no real finger, no browser bars, no notch or home bar, no real GPU); the joystick tap check sends the touch with its own 60 ms timestamps, because the emulation otherwise waits for the page between down and up; a point placed by hold-and-swipe is accepted within 8 px of the finger (on tilted terrain the map's two conversions differ by a few pixels away from the middle); signing in was not exercised (no OAuth on this machine), only the account row with a stubbed session.

