# Changelog

All notable changes to the Line of Sight tool. Versions follow
[semantic versioning](https://semver.org/). Every release from 0.5.0 on is also
archived under [`versions/`](versions/) and can be opened at
`https://daanvr.github.io/Line-of-Sight-tool/versions/<version>/` — the site
root always serves the latest version. In the tool, click the version badge
next to the title to see this list and open an older version.

## 1.9.0 — 2026-12-05

**Phones: all three designs, made for one thumb** (see [docs/redesign.md](docs/redesign.md), section 8)

- On a phone-sized screen every design now switches to a **phone layout**: the
  selected photo on top, the map below, and five screens behind a tab bar at
  the bottom: **Edit**, **Photo**, **List**, **Gallery** and **More**.
  `?form=phone` and `?form=desktop` force the layout.
- **Crosshair**: a cross stays in the middle of the map; move the map under it
  and tap **Camera here** or **Subject here**. Exact, however thick the finger.
- **Hold and swipe**: press and hold on the map until a pin appears, then swipe
  **left for the camera**, **right for the subject**, and let go. The point lands
  where you held. Letting go in the middle places nothing. The gesture confirms
  which of the two was placed, also with the reward animations switched off.
- **Zoom bar** along the right edge: slide a thumb up or down, or tap its upper
  or lower half.
- **Joystick** in the thumb zone: drag it and the map pans that way, faster the
  further you drag, up to a maximum speed. Tap it to zoom in a step; after
  three steps the fourth tap returns to the zoom you started from.
- **Swipe the photo** for the next or previous one; a tap on a photo on the map
  selects it and never opens it big. On the Photo screen, pinch to zoom.
- **List**: minimal rows, a *Needs work only* switch, *Area*, *Saved lists*, and
  an options button for the filters, hiding a photo and saving the list.
  **More**: find a place, add photos, the map level and layers, your edits,
  the four touch controls (each with a switch, remembered per design),
  settings, the design switch, help.
- A tool that needs the map (placing from the Photo screen, selecting an area)
  puts its instruction and buttons in the thumb zone: *Place here* / *Add
  corner*, *Finish* and *Cancel*, so it can be done with the cross or with taps.
- The three designs differ on a phone too:
  - **Classic**: the map fills the screen and the photo, the buttons and the
    tab bar float over it; crosshair and zoom bar on; the list is a sheet over
    the lower half.
  - **Modern**: gestures first: hold and swipe, joystick and zoom bar on, no
    place buttons, Undo and Save as two round buttons, an icon-only tab bar.
  - **Codex**: a header, the photo with a caption, two rows of labelled Codex
    buttons, a labelled tab bar, and the review before publishing as a
    full-screen dialog.
- A phone starts in the **Focus** map level (once; your choice afterwards), with
  one button on the map to step through the levels.
- The desktop designs are unchanged. In Modern and Codex a narrow desktop
  window gets the phone layout too (every control there also works with a
  mouse, and the keys keep working); Classic keeps its desktop layout in a
  narrow window unless the device has a touch screen.
- Fixed in every design: switching the map level to or from Quiet at the
  moment a photo was selected or hovered could make the map library throw an
  error for a frame or two ("this.expression.evaluate is not a function").
- Tested with touch emulation in a headless browser only, not yet on a real
  phone.

## 1.8.0 — 2026-12-05

**Codex: the third design, built on Wikimedia's design system** (see [docs/redesign.md](docs/redesign.md))

- **Codex** is now available: the Design menu, or `?ui=codex`. It is built with
  [Codex](https://doc.wikimedia.org/codex/latest/) 2.8.0, the design system of
  Wikimedia: its design tokens for every colour, size and corner, its component
  styles (button, tabs, message, info chip, radio, toggle switch, accordion,
  dialog, toast, toggle button) and its icons. The three packages are vendored
  under `css/codex/`, pinned and unchanged, and only loaded when this design is
  used.
- **Layout**: a header (name, version, place search, Design, Help, account, a
  menu for the rare things), a **sidebar with four tabs**, a **labelled toolbar**
  above the map (Select area, Move points, Camera, Subject, Undo, Redo and the
  one primary button, Publish changes), and a status line under the map.
  - **List**: add photos, filters, the photos with their two location chips,
    progress.
  - **Photo**: the selected photo, with *Camera location* and *Subject
    location* as two labelled fields, each with a status chip (Set, Missing,
    Unpublished change) and a button to place or move it.
  - **Map**: display level as three radio buttons with a description each,
    the two hover switches, basemap, layers, filters in an accordion.
  - **Edits**: your unpublished changes, autosave, failed saves.
- **A click on a photo opens the Photo tab**; *Back to list* returns. The map
  stays where it is. `T` cycles the tabs.
- **Review, then publish**: *Publish changes* opens a dialog that lists every
  change (which photo, which point, how far it moved, the new coordinates)
  before anything is saved to Commons. *Don't show this review again* skips it
  from then on; the menu switches it back on.
- Instructions for a tool show as a message above the map with a Cancel button;
  feedback shows as a toast at the bottom centre.
- Not followed, on purpose: the map symbols keep the tool's own colours (they
  are data), the photo viewer stays dark, and the checkboxes and sliders inside
  the shared map settings are the browser's own, tinted with Codex's colour.
- All three designs are now available. Classic stays the default.
- Fixed in every design: an author name could show twice ("Unknown
  artistUnknown artist") and break over three lines in the big photo view; in
  the gallery, the line under the tabs could be squeezed under the filter row.

## 1.7.0 — 2026-12-05

**Modern: the second design, a workbench** (see [docs/redesign.md](docs/redesign.md))

- **Modern** is now available next to Classic: the Design switch, or `?ui=modern`.
  It is built around the loop of an experienced user (next photo, look, place,
  place, next) and laid out as a workbench: a **tool rail** at the left, the
  photo list as a **queue** beside it, the map in the middle, and the selected
  photo in an **inspector** on the right. Panels dock next to the map and resize
  it; nothing floats over the map or its buttons.
- **A click selects**: clicking a photo on the map or in the queue shows it in
  the inspector and leaves the map where it is. `Space` or a double-click opens
  it big. The inspector has the camera and the subject as two large buttons
  with their state and key, distance and direction, previous / next.
- **Tools are modes**: Browse `V` cannot move a point by accident, Move points
  `M` makes the dots draggable, Camera `Q` and Subject `E` place one point and
  fall back to the tool you were in, Area `R` selects photos.
- `L` and `K` open and close the queue and the inspector. `Esc` never empties
  the queue. Saving, undo, redo and the edit list sit in the top bar, always in
  the same spot. Map level, fly-to, zoom and Layers (basemap, layers, filters)
  are bottom right on the map; the hover preview is a small card bottom left.
- **Command palette**: `⌘K` or `/`, type what you want; every command shows its
  key, so it doubles as the way to learn them.
- Its own line icons and a darker, flatter, denser look.
- Classic is unchanged and stays the default. Fixed along the way: the
  right-click menu assumed the map filled the window.

## 1.6.0 — 2026-12-05

**Three designs, first step: the shared core, map levels, and Classic tidied**
(see [docs/redesign.md](docs/redesign.md))

- **Three designs to switch between**: Classic (the default, the design the tool
  always had), Modern and Codex. The switch sits under the title, in Settings and
  in the keys overview; `?ui=classic|modern|codex` in a link picks one, and the
  choice is remembered. This release ships the shared core and Classic; Modern
  (1.7.0) and Codex (1.8.0) follow and show as "coming" until then.
- **Map levels** (top right, or keys `1` `2` `3`): **Focus** draws only the photo
  you work on plus unsaved edits, **Quiet** draws the other photos small and
  faint, **Explore** draws everything. In Quiet, `I` (or the switch under the
  level buttons) decides whether the other photos react to the mouse.
- **Preview on hover** can be switched off: key `P`, or Settings.
- **Classic, tidied**: basemap, layers and filters are now with the map buttons,
  top right, and that column steps aside for the photo list, so a map button is
  never covered by a panel. The edit list no longer opens by itself in the
  middle of the screen: it drops down from the edit bar when you ask for it, and
  a click elsewhere closes it. The "edits" and "auto" switches moved into that
  drop-down. Colours, sizes and opacity are folded away under *Appearance*.
  Tools (edit, select an area, photo list) are bottom left; settings have their
  own menu.
- **Small rewards**: placing a camera and placing a subject confirm with two
  different animations, the line of sight draws itself when a photo becomes
  complete, the photo list shows how many photos are complete, and a chip counts
  the points and photos of this session. One switch in Settings turns it all off.
- **New keys**: `N` / `⇧N` next / previous photo that still needs a location,
  `G` gallery of related photos, `?` all keys. Every key of 1.5.0 still works.
- **First visit**: a short intro card (four steps, never in the way, gone for
  good after "Got it" or "Skip").
- Under the hood: an event bus, one settings store, and a contract between the
  shared core and a design (`js/ui.js`); a headless test harness in `tools/test/`.

## 1.5.0 — 2026-12-04

**Save photo lists to your user space** (wish "save photo selections to my user
space to come back to later")

- **★ Save list to Commons…** on the photo list saves it under a title and a
  description to one page in your own user space, named after the tool:
  `User:<you>/Line of Sight tool/Photo lists`.
- Every list is a section on that page: a link that reopens the photos in the
  tool (`?files=M123|M456…`, by M-id so renames don't break it) and a
  `<gallery>` of the files, so the page is useful on Commons too.
- **★ Saved photo lists** (left, under the map buttons) shows your lists;
  **Open** loads one back into the photo list, ready to geolocate.
- The tool's sign-in may not create pages. Then the first save gives a
  one-click link that opens the new page on Commons with its intro filled in:
  click *Publish page*, come back, click Save again. After that every save is
  just a new section.

## 1.4.0 — 2026-12-04

**Gallery: preview with Space, place with Q / E** (wish "previeuw from gallery")

- In the gallery, hover a photo and press **Space** to open it big, the same as
  hovering a dot on the map. Space again brings you back to the gallery.
- That makes it the selected photo (yellow outline), so **Q / E** (or C / O)
  place its camera / subject location: the gallery steps aside, you click the
  map, and the gallery comes back with its 📷 / ◎ badges updated. Esc cancels
  and also brings the gallery back.
- Q / E work straight on the photo under the mouse too, without opening it.
  **F** closes the gallery and shows the photo on the map.

## 1.3.0 — 2026-12-04

**Failed saves list; edit conflicts (HTTP 409) retried**

- **HTTP 409** is Commons' *edit conflict*: the save says "based on revision X"
  and the file page has a newer one by then. Mostly that's our own previous
  save of the same photo (its structured-data edits are revisions too) that the
  read copy didn't show yet, which autosave made likely. The tool now always
  reads the newest revision and, on a 409, re-reads and redoes the edit, up to
  3 times.
- If someone else changed that same location in the meantime, the save stops
  instead of overwriting their change.
- **⚠ failed** in the edit bar lists every save that still failed: a link to
  the file, the coordinates that were being saved (with copy buttons and the
  previous position), the `{{Location dec}}` / `{{Object location dec}}`
  template to paste, an "Edit on Commons" link, and the reason in plain words.
  Kept in the browser after a reload (unsaved edits aren't), "copy all" gives
  everything as text, and an entry clears itself when a later save works.
- No automatic retry when it can't help: someone else's change, signed out,
  no permission, or the file is gone.

## 1.2.0 — 2026-12-03

**Gallery: photos at their own shape, scrolling fixed**

- Fixed: the gallery squeezed every photo into a thin strip and didn't
  scroll (the grid rows shrank to fit the window).
- Photos now sit in justified rows, each at its own aspect ratio (portraits
  narrow, panoramas wide, capped at 3:1), and every row fills the width.
- Size switch **S / M / L** in the gallery toolbar, remembered in the browser;
  bigger tiles load sharper thumbnails.

## 1.1.0 — 2026-12-03

**Autosave with a cooldown**: the first wish filed through the tool
([A autosave cooldown](https://commons.wikimedia.org/wiki/User:Daanvr/Line_of_Sight_tool/Tickets#A_autosave_cooldown)).

- Switch on **auto** in the edit bar and pick a cooldown (10 s, 30 s, 1 min,
  2 min, 5 min). A photo is saved once it has had no new edits for that long.
  Only the end result is saved, as one edit, not the steps in between.
- Every move, undo or redo restarts that photo's cooldown; the edit bar counts
  down to the next autosave. Off by default, remembered in the browser; needs a
  sign-in (click Save once).
- Saving is now snapshot-based: an edit made while a save is running stays
  unsaved (and undoable) instead of being marked as saved.

## 1.0.1 — 2026-12-03

- A busy Commons API no longer shows up as "0 photos" on the first visit: the
  tool says Commons is busy and retries after 2, 5 and 10 seconds.
- Map reads no longer send `maxlag` (meant for bots), so server lag doesn't
  turn into errors.
- Wishes: wording corrected. While the tool's sign-in can only edit existing
  pages, a new wish is added as a section on the Tickets page; with the
  "create pages" grant it becomes its own subpage.

## 1.0.0 — 2026-12-03

**Gallery, uploader series, zoom, wishes & versions**

- **Photo list:** big camera / subject badges that are also the place/move
  buttons (green ✓ = set, dashed red ＋ = missing, pink = unsaved edit), a
  coloured stripe per row (complete / half / none), and filters on
  has / missing camera and subject location.
- **"Location not needed?" estimate** per photo without a location, from
  Commons' hidden categories *Location not applicable*, *Location withheld*
  and *Location possible*, the file type, and category-name hints. Filter to
  hide those photos; in the big viewer, one click marks a file
  *Location not applicable* on Commons.
- **Gallery view:** browse a category, a depicted item (SDC P180), the
  uploader's upload series, the photos the uploader took around the same time,
  or files with the same name pattern; pick photos (shift-click for a range)
  and add them to the list.
- **Same uploader, same moment:** checks whether the photo is marked *own work*
  and scans the uploader's uploads for photos taken within ±15 min … ±1 week of
  this one (capture date, `DateTimeOriginal`).
- **Where is the selected photo?** A ring on the map, its line of sight drawn
  brighter, an edge pill when it's off-screen, `F` / ⌖ to fly there, and an
  optional "map follows the selected photo" setting.
- **Line of sight on by default** (also switched on once for existing sessions).
- **`W` / `S` without a list** step back and forth through the photos you
  selected before.
- **Zoom in the big viewer:** hover for 100 % (one image pixel per screen
  pixel), click for 200 %. The original file starts loading as soon as the
  photo opens; the zoom stays inside the photo's frame.
- **Under the big photo:** uploader (own work?), capture date, depicted items
  and all categories (hidden ones folded away) — each opens in the gallery.
- **Wishes & feedback:** file a wish, follow its status and discussion,
  stored on Commons under `User:Daanvr/Line of Sight tool/Tickets`.
- **Versions:** version number, this changelog in the tool, archived older
  versions, and a notice when a newer version is live.
- Dev server sends `Cache-Control: no-store`; geosearch retries once after an
  API hiccup instead of showing "0 photos".

## 0.5.0 — 2026-07-14

- Edit summaries carry a short M-id deep link back to the tool; no redundant
  attribution.

## 0.4.0 — 2026-07-14

- Client-side OAuth 2.0 sign-in (PKCE): saving works from any static host,
  GitHub Pages included. Structured data (SDC) saved alongside the wikitext.

## 0.3.0 — 2026-07-14

- Edit mode (drag / click-to-place, undo/redo, edit list), photo list (tray),
  hidden photos, category search. Code split into modules.

## 0.2.0 — 2026-06-24

- UI state persisted in the browser; panel collapsed by default.

## 0.1.0 — 2026-06-24

- First version: Wikimedia Commons photos as direction cones on 3D terrain.
