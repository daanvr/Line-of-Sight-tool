# Redesign: three interfaces on one core

Design document for the redesign described in [redesign-brief.md](redesign-brief.md).
Progress, decisions taken along the way and what is next: [redesign-progress.md](redesign-progress.md).

The tool gets three complete interfaces the user can switch between on the live site:

| Design | In one line | Interaction model |
| --- | --- | --- |
| **Classic** (default) | The 1.5.0 interface, tidied | Floating glass panels on a full-screen map. Hover to preview, click to open big, the list on the right. |
| **Modern** | A workbench for the placing loop | Docked panels that never cover the map. A tool rail, a work queue, and a photo inspector that keeps the photo next to the map while you place. Click selects; keys do the rest. |
| **Codex** | Wikimedia's design system | Light, labelled, explicit. One sidebar with tabs (List, Photo, Map, Edits), a labelled map toolbar, and a review step before publishing. |

A design is the layout and the interaction model, not a skin: what is always visible, what sits behind a menu, what opens on which action.

## 1. What the tool does today (inventory)

Every row must work in every design. The IDs are used in the per-phase checks in the progress file.

| ID | Feature | Use |
| --- | --- | --- |
| **Map** | | |
| M01 | 3D terrain map, four basemaps, terrain on/off | B |
| M02 | Photo symbols: direction cone, line of sight, subject dot, camera dot | A |
| M03 | Photos in view load by themselves; status line with counts | A |
| M04 | Place search (geocoder) | B |
| M05 | Zoom, compass, pitch | A |
| M06 | Map filters: line-of-sight length, has / no line of sight, facing direction | C |
| M07 | Layer styling: visibility, colour, size, opacity, distance colour ramp | D |
| M08 | Hover a dot: preview, others dim | A |
| M09 | Click a dot: open the photo; double-click a lone dot: place the missing point | A |
| M10 | Right-click a spot: external map services; right-click a photo: photo actions and categories | C |
| M11 | Shareable links: `#map=` view, `?files=` photo list | C |
| M12 | The session is remembered (settings, view, open photo, hidden photos) | A |
| M13 | The selected photo on the map: ring, brighter line, edge pill, `F` fly-to, "map follows" | A |
| **Photos** | | |
| P01 | Photo list with location badges that are the place buttons | A |
| P02 | List filters: camera / subject has or missing, hide "no location needed" | B |
| P03 | Hide photos from the list, show and restore hidden ones | B |
| P04 | Row hover previews, click selects, thumbnail opens big, `↑`/`↓` `W`/`S` walk the list | A |
| P05 | Category search: categories in view, prefix search, drill-down, add all, browse in gallery | B |
| P06 | Open the whole list in the Locator Tool | D |
| P07 | Select photos in an area (polygon) | B |
| P08 | Selection history (`W`/`S` with no list) | C |
| P09 | Big viewer: 100 % / 200 % zoom, author, links, uploader, depicts, categories, "location not applicable" | B |
| P10 | `Space` toggles map and photo; hold `H` to peek at the other one | A |
| P11 | Gallery: five sources, filters, sizes, pick (shift-range), add to list, `Space`, `Q`/`E`, `F` | B |
| P12 | Saved photo lists on Commons: save, reopen | C |
| P13 | "Does it need a location?" estimate | B |
| **Editing** | | |
| E01 | Edit mode: drag camera and subject points | B |
| E02 | Place or move a point by clicking the map (`C`/`Q`, `O`/`E`, badges, menus) | A |
| E03 | Undo / redo (`A`/`D`, `⌘Z`), edit count | A |
| E04 | Edit list: hover highlights, click flies there, undo one edit, edge arrow | C |
| E05 | Unsaved edits drawn in pink, with an on/off switch | B |
| E06 | Save to Commons (sign-in on first save, button gets louder), retry countdown | B |
| E07 | Autosave with a cooldown | C |
| E08 | Failed-saves list | D |
| E09 | Closing the tab with unsaved edits asks first | A |
| E10 | Sign in / sign out | D |
| **About the tool** | | |
| X01 | Wishes and feedback | D |
| X02 | Version badge, changelog, archived versions, "new version is live" | D |
| X03 | Status line | A |
| **New in this redesign** | | |
| N01 | Design switch, remembered, linkable with `?ui=` | D |
| N02 | Map clutter levels: focus, quiet, explore | B |
| N03 | Hover preview on / off | C |
| N04 | Gamification: placing animations, progress, small rewards, off switch | A |
| N05 | Keys overview and a short first-time intro per design | D |
| N06 | Jump to the next photo that still needs a location (`N`) | A |

**Use** is how often an experienced user needs it: **A** with every photo, **B** every few minutes, **C** now and then, **D** rarely.

The core loop is: take the next photo from the list, look at it, find the place on the map, place the camera, place the subject, next. Everything ranked A serves that loop. Each design puts A within one key or one click and never behind a menu, keeps B one click away, puts C in a labelled menu or panel, and tucks D into a "more" or settings menu.

## 2. Four kinds of things

The user asked for the kinds of things to be kept apart. All three designs group their controls the same way, in different places:

- **Tools**: what the next click on the map does. Browse, move points (edit mode), place camera, place subject, select an area.
- **Map**: basemap, terrain, zoom, compass, place search, clutter level, layers, filters.
- **Photos**: the list and its filters, the selected photo, the gallery, the big viewer, category search, saved lists.
- **Settings and the rest**: hover preview, map follows, autosave, gamification, layer styling, design, sign-in, wishes, versions, help. The rare ones sit deepest.

## 3. One core, three design layers

No build step, classic scripts, works from `file://`: all of that stays.

**Shared core** (one copy): store, API, images, save, autosave, failed saves, auth, edit, select, tray, viewer, gallery, categories, lists, tickets, versions, the map, the key router. These keep the DOM they own (the list, the viewer, the gallery, the edit bar, the dialogs) under stable element ids, defined once in `index.html`.

**New shared modules**:

| File | Owns |
| --- | --- |
| `js/bus.js` | A tiny event bus (`LOS.bus.on / emit`). Core modules announce what happened (`edit:placed`, `tray:changed`, `select:changed`, `save:done`…); designs and the game layer react. |
| `js/prefs.js` | The new settings (design, clutter level, hover preview, gamification, intro seen, counters) under their own storage key `los-prefs-v3`. Archived versions rewrite the two older keys without the fields they don't know, so new settings must not live there. |
| `js/ui.js` | The design registry and the contract between core and design (below). |
| `js/game.js` | Placing animations, progress, rewards. |
| `js/help.js` | Keys overview and the first-time intro. |
| `js/inspector.js` | The selected-photo card (photo, the two location buttons, previous / next). Used by Modern, Codex and the phone layouts. |
| `js/touch.js` | Phone interactions: crosshair placing, zoom bar, joystick, hold-and-swipe (phase 4). |

**Design layers**: `js/ui/classic.js`, `js/ui/modern.js`, `js/ui/codex.js` and `css/ui-classic.css`, `css/ui-modern.css`, `css/ui-codex.css`. A design module builds its own chrome (bars, rails, menus), moves the shared components into its slots, and decides the dynamics. It never re-implements a component and never talks to Commons.

**The contract (`LOS.ui`)** replaces the layout knowledge that was hard-coded in the core:

- `LOS.ui.insets()`: how many pixels of the map are covered on each side. Fly-to padding and the edge pills use it (it replaces the literal `330` / `340` in `locate.js`).
- **Commands**: every action has a name (`edit.toggle`, `select.area`, `place.camera`, `lists.open`, `clutter.set`…). A design writes any markup it likes with `data-cmd="…"`; one delegated listener runs it and keeps `.active` in sync. Core modules no longer look buttons up by id.
- **Policies** a design may override: what a click on a photo dot does, whether the edit list opens by itself, what `Esc` does to the list, where the edit list and the failed-saves list attach, how a toast looks.
- `LOS.ui.icon(name)`: the icon set of the design (glyphs in Classic, line icons in Modern, real Codex icons in Codex).

**Switching is live**, without a reload: the active design unmounts (removes its chrome, hands the shared components back), the next one mounts, the map resizes. The photo list, the selection and unsaved edits survive, so trying another design in the middle of work is safe. The choice is stored in `los-prefs-v3` and written to the URL as `?ui=classic|modern|codex`; a `?ui=` in a link wins over the stored choice. Every design shows a visible switch.

**Stylesheets**: `css/app.css` stays the shared sheet for the components and gains a token layer (`--surface`, `--ctl-bg`, `--accent`, `--ok`, `--danger`, radii, shadow, font) so a design re-themes the list, the viewer, the gallery and the dialogs by setting tokens, not by rewriting them. It keeps the Classic placement as the default placement. Each design sheet is scoped to `html[data-ui="…"]`; an inline script in `<head>` sets that attribute before the first paint. Codex's own files (`css/codex/`: the design tokens and the component styles of `@wikimedia/codex` 2.8.0, pinned and vendored with their licence) load only when Codex is active.

**Release**: every new file sits under `css/` or `js/` with a `?v=` cache-buster, because `tools/release.sh` archives exactly those folders.

## 4. New functionality in every design

### Map clutter levels (N02)

| Level | Key | On the map | Interaction with other photos |
| --- | --- | --- | --- |
| **Focus** | `1` | Only the selected photo and photos with unsaved edits. Everything else is gone. | None (they are not there). |
| **Quiet** | `2` | The selected and edited photos at full size; all others much smaller and fainter, cones nearly invisible. | A switch (`I`): on = they react to hover and click as usual; off = they are decoration, the mouse goes through them. |
| **Explore** | `3` | Everything, as in 1.5.0. | Full. |

- Implemented in `js/map.js`: focus is one more clause in the layer filters (`id == selected or edited`), re-applied when the selection changes; quiet is a size and opacity expression on feature state, so it costs nothing while hovering. "Inert" gates hover, click, double-click, drag start and the right-click photo menu in one place.
- Selecting an area in focus level lifts the map to quiet for the duration, so you can see what you are selecting, and returns afterwards.
- With nothing selected, focus shows a hint ("Focus: select a photo, or press 3 to explore").
- Hovering a row in the list still highlights that photo on the map in quiet.

### Hover preview switch (N03)

Key `P`. Off means: hovering a dot shows no preview and dims nothing; `Space` ignores what is under the mouse and opens the selected photo; hovering a list row no longer swaps the preview. The preview then always shows the selected photo. Clicking still works.

### Gamification (N04)

Tasteful, quick, never blocking, one switch to turn it off (and it follows the system "reduce motion" setting).

- **Placing a camera**: a viewfinder closes on the point, four corner brackets snap in with a short white flash. **Placing a subject**: orange rings converge on the point like a target locking. Two shapes and two colours, so there is no doubt which one was placed.
- **Photo completed** (it now has both points): the line of sight draws itself from camera to subject, with a toast "Line of sight complete · 187 m".
- **Progress**: the list shows "12 of 40 complete" with a bar. A session chip counts points placed and photos completed since the page opened.
- **Small rewards**: a toast at 5, 10, 25, 50, 100 points in a session; a short celebration when every photo in the list is complete; after a save, "Saved 3 photos · 41 saved from this browser".

### Help (N05), next photo (N06)

- `?` opens the keys overview of the current design. The first time a design is used, a three-step intro card explains its model; it can be dismissed for good and never blocks.
- `N` selects the next photo in the list that still misses a location (`⇧N` the previous one).

### Keyboard, shared by all designs

Everything from 1.5.0 keeps working (`H`, `Space`, `↑`/`↓`, `W`/`S`, `F`, `C`/`Q`, `O`/`E`, `A`/`D`, `⌘Z`, `⇧E`, `Esc`). Added everywhere: `1` `2` `3` clutter level, `I` interaction in quiet, `P` hover preview, `N` / `⇧N` next / previous photo that needs work, `G` gallery for the selected photo, `?` keys overview. Design-specific keys are listed with each design.

## 5. Classic

The 1.5.0 look and habits, with its three known problems fixed. Nothing a returning user relies on moves far.

**Layout**

- **Top left**: the title card, now one line (title, version badge, design switch, `?`). The explanation text shows on the first visit only.
- **Top centre**: one column that stacks the status line, the "new version" notice and the edit bar, so they can no longer sit on top of each other.
- **Top right, the map column**: place search, zoom and compass, then the map buttons: **clutter level** (three segments), **Layers** (basemap, terrain, layer visibility; styling folded below), **Filters**. Each opens a popover to its left. *Layers, filters and basemap used to be the bottom-left panel; they are map things and now live with the map buttons.*
- **The map column is never covered.** When the photo list opens, the whole column slides left of it. No panel may overlap it; the layout uses one inset value for this.
- **Right**: the photo list, full height.
- **Bottom left, tools**: Edit photo locations, Select photos in an area, Photo list, and **More** (saved lists, wishes, keys, settings: hover preview, map follows, gamification, design).
- **Bottom right** (left of the list): the hover preview.

**Dynamics**

- *The edit list no longer opens by itself.* The edit bar shows the count; its ☰ button drops the list down from the bar, where it belongs, and it closes again on `Esc` or a click elsewhere. The failed-saves list hangs from the same bar.
- Click on a dot opens the photo big, hover previews: as in 1.5.0.
- The list opens when photos arrive; `×` or `Esc` closes and empties it, as before.

**Keys**: the shared set, nothing replaced.

## 6. Modern

Built around the loop of an experienced user: next photo, look, place, place, next. The map is the work surface; panels dock beside it and resize it, so nothing ever floats over the map or its controls.

**Layout** (desktop)

```
┌──┬───────────────┬───────────────────────────────┬───────────────┐
│  │ Queue         │ search · status      ↶ ↷ 3 edits ▾  [Save 2]  │
│T │ 12 / 40 ▓▓▓░░ ├───────────────────────────────┤ Inspector     │
│o │ filter chips  │                               │ ┌───────────┐ │
│o │ ▸ photo row   │             MAP               │ │  photo    │ │
│l │ ▸ photo row   │                               │ └───────────┘ │
│s │ ▸ photo row   │                               │ [Camera  Q ✓] │
│  │ …             │  hover card      level · ＋ − │ [Subject E ＋]│
│  │ ＋ Add photos │                  ⌖ layers     │ ‹ prev next › │
└──┴───────────────┴───────────────────────────────┴───────────────┘
```

- **Tool rail** (left edge, icons with tooltips and key hints). Tools on top: Browse `V`, Move points `M` (edit mode), Camera `Q`, Subject `E`, Area `R`. Then panels: Queue `L`, Inspector `K`, Gallery `G`. At the bottom: Help `?` and the **menu** (settings, saved lists, wishes, versions, sign-in, design).
- **Queue** (left dock): the photo list as a work queue. Progress bar on top, one row of filter chips (All, Needs camera, Needs subject, Complete), compact rows. "＋ Add photos" at the bottom opens the ways to fill it: category search, select an area, gallery, saved lists. `L` collapses the dock without emptying the list.
- **Inspector** (right dock): the selected photo, large, always next to the map. Under it the two location buttons with their state and key, distance and bearing, previous / next, and open big, related photos, Commons. `K` collapses it; a click on the photo or `Space` opens the big viewer.
- **Top bar** over the map: place search and the status text on the left; on the right, always in the same spot, undo, redo, the edit count (opens the edit list, show-edits, autosave and failed saves) and the Save button.
- **Map controls** (bottom right of the map): clutter level, zoom, compass, fly to selected, and **Layers** (basemap as four tiles, terrain, layer toggles, filters; styling under "Appearance", collapsed).
- **Hover card**: bottom left of the map, small. The inspector is for the selected photo, the card for the one under the mouse.

**Dynamics**

- **Click selects, it does not open.** A click on a dot or a row puts the photo in the inspector. `Space` or a double-click opens it big. This is the main change from Classic: the map stays in view.
- **Tools are modes**, as in a drawing program. Browse cannot move anything by accident; Move points makes points draggable; Camera and Subject place one point and fall back to the tool before.
- Finishing an area selection opens the queue and selects its first photo. Selecting a photo opens the inspector unless you closed it yourself.
- The edit list, layers and menus are closed until asked for. Dialogs (gallery, saved lists, wishes, versions) cover the map and inspector, not the queue.
- **Command palette** (`⌘K` or `/`): type to run any command; each entry shows its key, so it doubles as the way to learn them.
- Optional (menu): go to the next photo that needs work by itself once a photo is complete.

**Look**: dark, flat, dense. Near-black surfaces, hairline borders, 8 px corners, 12–13 px text, one accent (the line-of-sight cyan), camera white, subject orange, unsaved pink. Line icons.

**Keys added in Modern**: `V` `M` `R` tools, `L` `K` panels, `⌘K` or `/` palette. `⇧E` still toggles Move points.

## 7. Codex

Follows the Codex design system (https://doc.wikimedia.org/codex/latest/), version 2.8.0: its design tokens for every colour, size, radius and shadow, its component styles (the CSS-only versions; no Vue), its icons. Light surfaces, text `#202122`, progressive blue `#36c`, 2 px corners, system sans-serif at 1 rem, serif for the title, minimum control size 32 px. Its principles shape the model: *content first* (map and photo are the content), *trustworthy* (say what will be published before publishing it), *for curious humans* (labels, not riddles).

**Layout** (desktop, as built)

```
┌────────────────────────────────────────────────────────────────────┐
│ Line of Sight  v1.8.0    [Search]    Design ▾  Help  Sign in   ⋯   │
├──────────────────────┬─────────────────────────────────────────────┤
│ List│Photo│Map│Edits │ Select area · Move points │ Camera · Subject│
│──────────────────────│                   Undo Redo [Publish 2 …]   │
│ (tab content)        ├─────────────────────────────────────────────┤
│                      │        (messages lie over this edge)        │
│                      │                   MAP                       │
│                      │ Display: Focus│Quiet│Explore        ＋ − ⌖  │
│                      ├─────────────────────────────────────────────┤
│                      │ status line                    session chip │
└──────────────────────┴─────────────────────────────────────────────┘
```

- **Header**: the name (serif), version, the place search, and on the right the design switch, Help, sign-in state and a menu for the rare things (saved lists, wishes, versions, the introduction, three settings).
- **Sidebar with four tabs**, one job each:
  - **List**: add photos (category search field, "Select an area", "Saved lists"), a progress bar, the filters, the photos as rows with status chips.
  - **Photo**: the selected photo and, as two labelled fields, *Camera location* and *Subject location*, each with a status chip (Set, Missing, Unpublished change) and a button (Place on the map / Move on the map). Distance and direction, Previous and Next, next to do, show on the map, related photos, the file page on Commons.
  - **Map**: Display level (three radio buttons with a description each), "Other photos react to the mouse", "Preview a photo on hover" (toggle switches), basemap, 3D terrain, layers, appearance of the selection; the line-of-sight filters in an accordion.
  - **Edits** (with a count): the changes not yet published, show them on the map, publish automatically after a delay, failed saves with the reason for each.
- **Map toolbar**: the tools as labelled buttons (toggle buttons for the two modes), then Undo, Redo and the one primary button, **Publish changes**. Labels fold to icons when the map column is narrow.
- **On the map**: Display level as a toggle-button group (bottom left), zoom, compass, fly to selected (bottom right). The hover preview is a card above the Display group.
- **Footer line**: the status text and the session chip.

**Dynamics**

- **Master and detail in one sidebar.** Clicking a photo (map or list) opens the *Photo* tab with "Back to list" and Previous / Next; the map stays put. The big viewer opens from the photo or `Space`.
- **Review, then publish.** "Publish changes…" opens a dialog that lists every change (photo, which point, how far it moved) and the edit summary, with *Publish* and *Cancel*. A checkbox "Don't show this review again" lets an experienced user skip it (also a switch in the ⋯ menu). No other design has this step.
- Starting a tool that needs the map (place, select area, Move points) shows a notice message with the instruction and a Cancel button. It lies over the top edge of the map instead of pushing the map down, so the map does not jump under the mouse. Edit mode that a placement switched on (so the new point can be dragged at once) shows no message; the Move points button shows it is on.
- Events (published, rewards, short notes) are Codex toasts at the bottom centre, short and auto-dismissing; a failed publish is an error message that stays, and opens the Edits tab. The running status is the footer line.
- The design says "publish" where the others say "save", also in the lines the shared edit bar and the status line write (re-worded for this design in `js/ui/codex.js`). The failed-saves list is one shared component and keeps its own title.
- Settings are instant toggle switches; nothing needs an "apply".
- The review is a Codex dialog (the real dialog markup). The shared dialogs (gallery, saved lists, wishes, versions, help) are the same components as in the other designs, drawn with Codex tokens: light, 2 px corners, progressive primary buttons.

**Keys**: the shared set. `T` and `⇧T` cycle the sidebar tabs; `Esc` stops a tool or closes a dialog and never empties the list.

**Not followed, on purpose**: the map symbols keep the tool's own colours (white camera, orange subject, pink unsaved), because they are data, not interface. The photo viewer stays dark, like a lightbox. Codex has CSS-only tabs that reload the page per click; the tabs here use the Codex tab markup and styles with a few lines of script, since a reload would drop unsaved edits. Dialog, toggle button and toast have no CSS-only version in Codex's documentation, so they use Codex's own class names and styles with a few lines of script instead of Vue. The checkboxes and sliders inside the shared map settings are native controls coloured with the tokens, not Codex checkbox markup: they are one component for all three designs. Light mode only for now.

## 8. Phones (phase 4), as built

On a phone the job is smaller: quick edits to a handful of photos, one thumb, no data management. The request allowed it to be "complicated for a first-timer if very effective for an experienced user", so the gestures come first and the labelled way stays available.

**One phone layout, shared; three characters.** `js/phone.js` builds the phone layout once (`LOS.phone.mount(ctx, opts)`), from the same shared components as the desktop (the list, the inspector, the edit bar, the edit list, the map settings, the dialogs), and `js/touch.js` holds the touch controls. Each design calls it from its own `mount` with its options (which controls are on, its labels, its button markup, a header or not, the list as a sheet or a screen) and styles it in its own sheet. A design is still a layout and a way of working: the three differ in which controls carry the work and where they sit, not only in colour.

A phone layout is used when the window is under 760 px wide or its short side is under 560 px (a phone held sideways); `?form=phone` and `?form=desktop` force it. In Classic it also takes a touch device (see below). Every control works with a mouse as well as a finger, and the keys keep working. When the size crosses the limit the design is mounted again in the other form; the list and unsaved edits stay.

**Screens** instead of panels, with a tab bar at the bottom, in the thumb zone:

| Screen | What it holds |
| --- | --- |
| **Edit** (default) | The selected photo on top (you only look at it): thumbnail, title, position in the list, a chip for each of the two locations. The map below (you touch it). Swipe the photo left or right for the next or previous photo; a tap on it opens the Photo screen. Undo, the two place buttons and Save at the bottom. |
| **Photo** | The inspector: the photo large (pinch to zoom, drag when zoomed, tap to zoom back), its two locations, distance and direction, previous / next, related photos, Commons. |
| **List** | The selection, minimal: thumbnail, title, the two status badges; a *Needs work only* switch (on by default), *Area*, *Saved lists*, and an options button for the rest (filters, hide a photo, save the list, Locator Tool); with the options open the whole screen scrolls as one, and Classic's sheet takes the full height. A tap on a row selects it and returns to Edit. |
| **Gallery** | Related photos of the selected photo; the tab bar stays. |
| **More** | Find a place; add photos (select an area, saved lists, empty the list); map (level, interaction in Quiet, basemap and layers, filters); the edits (edit bar, failed saves, edit list); touch controls; settings and the Wikimedia account (sign in, sign out); the design switch; how it works, keys, what's new, wishes. |

A tool that needs the map (placing from the Photo screen or with `Q` / `E`, selecting an area) switches to Edit and shows a **banner** in place of the action row, in the thumb zone, with the instruction and its buttons: *Place here* (at the cross) and *Cancel*; for an area *Add corner* (at the cross), *Finish* and *Cancel*. Taps on the map work too. Edit mode that a placement switched on is switched off again when it is done, so nothing stays draggable behind your back (dragging a point needs a mouse anyway; with a finger you place again).

**The four touch controls.** All four exist in every design; each has a switch under More, remembered per design.

- **Crosshair**: a cross stays in the middle of the visible part of the map; you move the map under it. Two clear buttons, *Camera here* and *Subject here*, place the point at the cross. No fat-finger problem. The point is taken from where the cross is drawn (its place on screen, unprojected by the map), so it stays exact when the photo strip or the buttons cover part of the map.
- **Hold and swipe**: press and hold on the map (0.38 s without moving more than 10 px), a pin appears under the finger with *Camera* to its left and *Subject* to its right; swipe left (44 px) and it becomes the camera, right and it becomes the subject. The point lands where the hold began, not where the finger ends. Lifting in the middle cancels. The map does not move during the gesture, the browser's long-press menu is suppressed, and the gesture confirms which one was placed by itself (also with the reward animations switched off); with them on, the two confirming animations of the desktop play too.
- **Zoom bar**: a strip along the right edge; slide a thumb up or down to zoom (46 px per level), or tap its upper or lower half for one level.
- **Joystick**: a round pad in the thumb zone, bottom left. Drag it and the map pans in that direction, faster the further you drag, up to a maximum speed (620 px per second at the edge of the pad). Tap it to zoom in a step of 1.25 levels; after three steps the fourth tap returns to the zoom you started from (the place on the map stays, only the zoom returns).
- The map level is set to Focus the first time the tool is used on a phone (once: it is your setting afterwards), with one button at the top left of the map that steps through the levels. The status line sits beside it. A tap on a photo on the map selects it and never opens it big.

| Design | On by default | Layout and character |
| --- | --- | --- |
| Classic | Crosshair with its two buttons, zoom bar | The map fills the whole screen, as on the desktop; the photo, the button row and the tab bar float over it as dark glass. The list is a sheet over the lower half, so the photo and the map stay in view. Closest to the desktop Classic. |
| Modern | Hold and swipe, joystick, zoom bar | Gestures carry the work: no place buttons, Undo and Save as two round buttons at the bottom right of the map, a low tab bar with icons only. Fewest buttons, fastest once learned. |
| Codex | Crosshair with its two buttons, zoom bar | Light, a header with the name, the photo with a caption and Codex status chips, two rows of labelled Codex buttons (*Camera here* / *Subject here*, then *Undo* / *Publish*), a labelled tab bar, review before publish in a full-screen dialog. Explicit and guided. |

The first-time intro has its own phone text per design (remembered apart from the desktop intro).

**Reachable on a phone, and where**: sign in and out (More, Settings; saving asks too), filters of the list, hiding and restoring a photo, saving the list to Commons and the Locator Tool (the options button on the List screen), saved lists, wishes, versions, the intro and the keys overview (More), the edit list, autosave and failed saves (More, Edits), basemap, layers and map filters (More, Map), place search (More), the big photo viewer (the photo on the Photo screen).

**Not on a phone, or different from the plan**: the right-click menus (a spot's links to other maps and its coordinates; a photo's categories and "add to the list") have no touch equivalent yet. There is no hover, so no hover preview, no edge arrow for a hovered photo and no `H` peek. Dragging an existing point needs a mouse; with a finger you place it again. The keys work when a keyboard is attached, and Modern's command palette with them. The joystick's fourth tap returns the zoom, not the map position. *Needs work only* is on by default and remembered, as planned; the switch is at the top of the List screen.

**Phone or desktop**: Modern and Codex switch by size alone, so a narrow desktop window gets their phone layout too (every control there works with a mouse). Classic also asks for a touch device: a narrow window with a mouse keeps Classic's desktop layout, as in 1.5.0.

**Tested with touch emulation only** (headless Chrome with a phone-sized viewport that reports touch, at 390×844, 360×740 and 844×390): not on a real phone. Unknown until someone tries: the safe areas around a notch and the home bar, the browser's own bars changing the height, real finger sizes, and performance.

## 9. Decisions

1. **Live switching, not a reload**, so the list and unsaved edits survive a design change.
2. **Components keep their ids and are moved, not re-rendered**: the core modules bind to them at load.
3. **New settings in their own storage key** (`los-prefs-v3`), so archived versions cannot wipe them.
4. **`app.css` keeps the Classic placement as the default** and gains tokens; design sheets override placement and tokens. A full split of every rule into "look" and "place" would touch every line of a sheet real users depend on, for no visible gain.
5. **Codex is vendored, pinned to 2.8.0**, not loaded from a CDN: the tool must keep working from an archived copy and from `file://`.
6. **Clutter levels live in the map module**, as filter and paint expressions, not as a separate layer set.
7. **Classic keeps click-opens-big**; Modern and Codex change it to click-selects. That is the clearest difference in feel, and Classic users keep their habit.
8. **Versions**: 1.6.0 core and Classic, 1.7.0 Modern, 1.8.0 Codex, 1.9.0 phones. Until a design is released, the switch lists it as "coming".
