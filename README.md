# Line of Sight tool

Browse geotagged **Wikimedia Commons** photos on 3D terrain. Each photo with a known
camera **and** subject location is drawn as a small direction **cone** — the cone points
the way the photo faces, and its **width reflects how far the subject is**. Hover any
photo for an instant thumbnail; click to open it full-size with author, license, and an
"edit location" link to the Wikimedia Locator Tool.

**▶ Live: https://daanvr.github.io/Line-of-Sight-tool/** · current version **1.9.0** ·
[changelog](CHANGELOG.md) · older versions under
[`/versions/`](https://daanvr.github.io/Line-of-Sight-tool/versions/0.5.0/)

It's a static page (no build step) using
[Mapbox GL JS](https://www.mapbox.com/mapbox-gljs) and the public Wikimedia Commons API:
`index.html` plus the stylesheets under `css/` and small plain-JS modules under `js/`, loaded as
classic scripts so opening the file directly (no server) still works.

## Three designs

The same tool comes in three designs. A design is a layout and a way of working, not a
colour scheme; the photo list, your selection and unsaved edits stay when you switch.

| Design | What it is | State |
| --- | --- | --- |
| **Classic** | A full-screen map with floating panels: the design the tool always had. The default. | released |
| **Modern** | A workbench built around the loop of an experienced user: a tool rail, the photo list as a queue, the map, and the selected photo in an inspector. Panels dock beside the map and never cover it. | released (1.7.0) |
| **Codex** | Built with Wikimedia's [Codex](https://doc.wikimedia.org/codex/latest/) design system (its real tokens, components and icons): a header, a sidebar with four tabs, a labelled toolbar. Explicit, and familiar to Wikimedians. | released (1.8.0) |

Switch with the **Design** control (under the title in Classic, in the menu at the bottom of
Modern's rail, in the header of Codex, in Settings, at the bottom of the keys overview, and on a phone under **More**) or with a link: `?ui=classic`, `?ui=modern`, `?ui=codex`. The choice is
remembered in the browser. The reasoning behind each design is in
[docs/redesign.md](docs/redesign.md).

In every design:

- **Map levels**: **Focus** (`1`) draws only the photo you work on plus unsaved edits,
  **Quiet** (`2`) draws the other photos small and faint, **Explore** (`3`) draws everything.
  In Quiet, `I` decides whether the other photos still react to the mouse.
- **Preview on hover** can be switched off (`P`).
- **Small rewards**: a camera and a subject confirm with their own animation, the line of
  sight draws itself when a photo is complete, the list shows its progress and a chip counts
  the session. One switch turns all of it off.
- **Help**: `?` lists every key; a short intro explains a design the first time you use it.
- Four kinds of things are kept apart: **tools** (edit, select an area), **map** things
  (level, layers, basemap, filters, zoom), **photo** things (the list, the viewer, the
  gallery) and **settings**.

### Modern

- **Workbench**: a tool rail at the left, the photo list as a **queue** beside it, the map
  in the middle, the selected photo in an **inspector** at the right. `L` hides or shows the
  queue, `K` the inspector; the map takes the room.
- **A click selects.** Clicking a photo on the map or in the queue shows it in the inspector
  and leaves the map alone. `Space` or a double-click opens it big.
- **The inspector** shows the photo, its camera and its subject as two large buttons (state
  and key on them), distance and direction, previous / next, *Next to do*, related photos and
  the Commons page.
- **Tools are modes**: *Browse* (`V`) cannot move a point by accident; *Move points* (`M`)
  lets you drag; *Select area* (`R`) fills the queue. `Q` and `E` place the camera and the
  subject from any tool and return to the tool you were in.
- **Command palette**: `⌘K` (or `/`) finds every command and shows its key.
- Layers, basemap, filters and the map level sit together at the bottom right of the map;
  undo, redo and Save in the top bar; lists, wishes, versions and settings in the menu at
  the bottom of the rail.

### Codex

- Built with **Codex 2.8.0**, the design system of Wikimedia: its design tokens, its
  component styles and its icons, vendored unchanged under `css/codex/` and loaded only
  when this design is used. Light, labelled, one primary button per view.
- **Header**: name, version, place search, the Design menu, Help, your account, and a menu
  for the rare things (saved lists, wishes, versions, settings).
- **Sidebar with four tabs** (`T` goes to the next one):
  **List** (add photos, filters, the photos, progress), **Photo** (the selected photo, with
  *Camera location* and *Subject location* as labelled fields with a status chip),
  **Map** (display level, hover switches, basemap, layers, filters) and **Edits**
  (unpublished changes, autosave, failed saves).
- **Toolbar** above the map: *Select area*, *Move points*, *Camera*, *Subject*, *Undo*,
  *Redo*, and **Publish changes**.
- **A click on a photo opens the Photo tab**; *Back to list* returns.
- **Review, then publish**: *Publish changes* first lists every change (photo, point,
  distance moved, new coordinates). *Don't show this review again* turns the step off; the
  menu turns it back on.
- Instructions show as a message above the map, feedback as a toast at the bottom centre.

### On a phone

On a small screen (under 760 px wide, or a phone held sideways) every design switches to a
phone layout, made for quick edits with one thumb. `?form=phone` or `?form=desktop` forces
one or the other. Classic only does so on a touch device: a narrow window with a mouse keeps
its desktop layout.

- **Five screens**, with a tab bar at the bottom: **Edit** (the selected photo on top, the
  map below), **Photo** (the photo large, pinch to zoom, its details), **List** (the
  selection, minimal, with a *Needs work only* switch and an options button for filters,
  hiding a photo and saving the list), **Gallery** (related photos) and
  **More** (find a place, add photos, map level and layers, the edits, touch controls,
  settings, sign in and out, the design switch, help).
- **Crosshair**: a cross stays in the middle of the map; move the map under it and tap
  **Camera here** or **Subject here**.
- **Hold and swipe**: press and hold on the map until a pin appears, then swipe **left for
  the camera** or **right for the subject** and let go. The point lands where you held, not
  where the finger ends. Letting go in the middle places nothing.
- **Zoom bar** along the right edge: slide a thumb up or down, or tap its upper or lower half.
- **Joystick** in the thumb zone: drag it and the map pans that way, faster the further you
  drag, up to a maximum speed. Tap it to zoom in a step; after three steps the fourth tap
  returns to the zoom you started from.
- **Swipe the photo** left or right for the next or previous photo. A tap on a photo on the
  map selects it; it never opens big by accident.
- Each of the four touch controls has a switch under **More → Touch controls**, remembered
  per design. A phone starts in the Focus map level; the button at the top left of the map
  steps through the levels.

| Design | On by default | Character |
| --- | --- | --- |
| Classic | Crosshair with its two buttons, zoom bar | The map fills the screen; the photo, the buttons and the list float over it as dark glass; the list is a sheet over the lower half. |
| Modern | Hold and swipe, joystick, zoom bar | Fewest buttons: gestures place the points, Undo and Save are two round buttons, the tab bar shows icons only. |
| Codex | Crosshair with its two buttons, zoom bar | Light and labelled: a header, a caption under the photo, two rows of labelled Codex buttons, review before publish. |

The phone layouts were tested with touch emulation in a headless browser only, not yet on
a real phone.

## Features

- **3D terrain** with satellite / outdoors / streets / dark basemaps and a terrain toggle.
- **Direction cones** that stay a constant on-screen size (so they declutter as you zoom in),
  with the cone width and an optional white→blue colour ramp encoding camera→subject distance.
- **Filters** — line-of-sight length (min/max), has / no line of sight, and facing direction
  (with wrap-around through North).
- **Configurable layers** — per-layer visibility, colour, size, and opacity for cones, the
  line of sight, subjects, and cameras.
- **Hover thumbnails** in the bottom-right that never flash the wrong image.
- **Right-click any spot** to open it in Google Maps, Street View, Google Earth, Apple Maps,
  Yandex, OpenStreetMap, WikiShootMe, Mapillary, the Strava heatmap, or Bing.
  **Right-click a photo** instead for photo actions: open it, place its camera/subject,
  hide it from the list, undo its individual edits, or browse its categories (with file
  and subcategory counts) to pull more photos into the list.
- **Photo list (tray)** — filled by lassoing an area, by a `?files=` link, from a category
  search, from the gallery, or via right-click → "Add to the photo list". Every row shows
  two big **location badges** — 📷 Camera and ◎ Subject — green ✓ when set, dashed red ＋
  when missing, pink while unsaved; the badge *is* the button (click it, then click the
  map, to place or move that location). Filter the list on has / missing camera and
  subject location, and hide photos that probably don't need a location. Hover a row for
  the big preview, click to select, ↑/↓ (or `W`/`S`) to walk the list. Hide distracting photos with the ✕ on a
  row (or right-click the row); the 👁 button shows the hidden ones and restores them one by
  one or all at once (hiding is list-only — the map markers stay, and it persists).
- **Does it need a location?** — photos without a location get an estimate: Commons marks
  "no location needed" with the hidden category *Location not applicable* (and
  *Location withheld* for privacy, *Location possible* the other way round) — there is no
  template or structured-data statement in common use for it. On top of those explicit
  markers the tool looks at the file type (SVG, PDF, audio, video…) and category-name hints
  (screenshot, logo, diagram, map, portrait, studio, scan, painting…). The big viewer
  offers one click to mark a file *Location not applicable* on Commons.
- **Gallery** — justified rows of photos, each at its own aspect ratio (size S / M / L),
  to pick photos from: a category, a depicted item (structured
  data P180), the uploader's **upload series** (uploaded right before/after), the photos
  the uploader **took around the same time** (it checks *own work*, then scans the
  uploader's uploads around this one and keeps those whose capture date is within
  ±15 min … ±1 week), or files with the **same name pattern**. Click to pick (shift-click
  for a range), then add them to the list. Hover a photo and press `Space` to see it big,
  or `Q` / `E` to place its camera / subject: the gallery steps aside for the map click
  and comes back afterwards. Opened from "Related photos" in the big viewer,
  the ▦ button on the list, right-click on a photo, or a category in the category search.
- **Where is the selected photo?** — it gets a ring on the map and a brighter line of
  sight; an edge pill points to it when it's off-screen; `F` (or ⌖) flies there. Turn on
  "Map follows the selected photo" in the panel to have the map go to each newly selected
  photo that isn't already in view.
- **Big viewer** — hover the photo for **100 %** (one image pixel per screen pixel), click
  for **200 %**; the original file starts loading the moment the photo opens and the zoom
  stays inside the photo's frame. Below it: uploader (own work?), capture date, depicted
  items and every category (hidden ones folded away) — each opens in the gallery.
- **Saved photo lists** — save the photo list under a title and description to
  `User:<you>/Line of Sight tool/Photo lists` on Commons (one section per list, with a
  link that reopens the photos by M-id and a gallery of the files), and reopen saved lists
  later from **★ Saved photo lists**. The first save may ask you to create that page once
  with one click, since the sign-in can't create pages.
- **Wishes & feedback** — file a wish, follow its status and discussion, comment. Wishes live
  under
  [User:Daanvr/Line of Sight tool/Tickets](https://commons.wikimedia.org/wiki/User:Daanvr/Line_of_Sight_tool/Tickets)
  on Commons (a section on that page, or its own subpage once the sign-in may create
  pages; see below), written through the API with your Wikimedia sign-in.
- **Versions** — the version badge next to the title opens the changelog and links to every
  archived version (`/versions/X.Y.Z/`), so you can go back to an earlier version; an open
  tab tells you when a newer version is live.
- **Category search** — the box at the top of the list suggests the categories of the photos
  currently in view (most-used first, always with `N files · M subcats` counts), supports
  prefix search of all Commons categories, and drills into subcategories; one click adds a
  whole category's files to the list — **including files with no location yet**, ready to be
  placed on the map.
- **Polygon select → Locator Tool** — lasso an area to open all enclosed photos for geolocating.
- **Shareable URL** — the map position lives in the URL hash (`#map=zoom/lat/lon/bearing/pitch`),
  and `?files=File:A.jpg|B_with_underscores.jpg|M12345` (pipe-separated titles, Locator-tool
  style names, or MediaInfo M-ids) preloads those photos into the list; a single-file link
  auto-fits its whole line of sight. A `#map=` view in the link always wins over auto-zoom.
- **Remembers your session** — all panel settings (layers, filters, basemap, terrain), the
  collapsed/open state, the search box, the open photo, hidden photos, and the map view are
  saved in your browser, so a reload brings the page back exactly as you left it.
- **Edit mode (experimental)** — press `⇧E` (or the ✎ buttons) and drag any camera or subject
  point to move it; **double-click** a photo's lone dot (or use the "＋ Add … location here"
  button in its viewer) to place the missing camera/subject location. With a photo selected,
  `C`/`Q` place its camera and `O`/`E` its subject by clicking the map (edit mode turns on by
  itself). Edits stack up in an iD-style undo/redo counter with a list (hover an entry to
  highlight it on the map, click to fly there — an edge arrow with the distance points the way
  when it's off-screen, ↩ to undo just that one), every unsaved change is drawn in pink with a
  dashed line from the original spot, the Save button gets louder as unsaved edits pile up, and
  closing the tab with unsaved edits asks for confirmation. **Autosave** (the "auto" switch
  in the edit bar, off by default) saves a photo once it has had no new edits for 10 s … 5 min:
  every move, undo or redo restarts that photo's cooldown, and only the end result is saved,
  as one edit. An edit conflict (HTTP 409: the file page got a newer revision while saving)
  is retried by re-reading the page, unless someone else changed that location meanwhile.
  Saves that still fail go to **⚠ failed** in the edit bar, which keeps (also after a reload)
  a link to each file, the coordinates that were being saved and the template to paste, so
  you can redo it by hand. Saving updates **both** the wikitext
  templates (`{{Location dec}}` / `{{Object location dec}}`, via the MediaWiki REST API) **and**
  the structured data statements (SDC `P1259` point of view / `P9149` depicted place, via the
  action API) with an OAuth token. Edit summaries say what changed and how far (e.g.
  `Move camera position 38 m — via Line of Sight tool | <deep link>`) and carry a deep link
  that reopens the tool zoomed to that photo's line of sight.

## Keyboard

| Key | Action |
| --- | --- |
| `H` (hold) | Flip to the other view while held — see the map behind an open photo, or the last photo over the map. Releasing returns to where you were. |
| `Space` | Toggle between the map and the last opened photo. In the gallery: open the photo under the mouse big. |
| `↑`/`↓` or `W`/`S` | Walk the photo list (shows each photo's preview). Also works while a photo is open big — the big image follows. |
| `W` / `S` (no list open) | Step back / forward through the photos you selected before. |
| `F` | Fly the map to the selected photo (its whole line of sight). |
| `C` or `Q` | Place/move the **camera** location of the selected photo by clicking the map. |
| `O` or `E` | Place/move the **object** (subject) location of the selected photo. |
| `Q` / `E` in the gallery | Place the camera / subject of the photo under the mouse (or the selected one); the gallery comes back after the map click. |
| `A` / `D` | Undo / redo (also `⌘Z` / `⇧⌘Z`). |
| `⇧E` | Toggle edit mode manually. |
| `Esc` | Cancel placing / selection / menus / viewer / deselect photo / list, in that order. After deselecting, `↑`/`↓` resume where the selection was. |
| `1` / `2` / `3` | Map level: focus / quiet / explore. |
| `I` | In the quiet level: the other photos react to the mouse, or not. |
| `P` | Preview on hover on / off. |
| `N` / `⇧N` | Next / previous photo in the list that still needs a location. |
| `G` | Gallery of photos related to the selected one. |
| `?` | All keys, and how the active design works. |

Only in **Modern**:

| Key | Action |
| --- | --- |
| `V` | Browse tool: look around, nothing can move. |
| `M` | Move points tool (edit mode): drag a camera or a subject. |
| `R` | Select an area. |
| `L` / `K` | Show or hide the queue / the inspector. |
| `⌘K` or `/` | Command palette. |
| `Esc` | As above, but the queue stays docked. |

Only in **Codex**:

| Key | Action |
| --- | --- |
| `T` / `⇧T` | Next / previous tab of the sidebar (List, Photo, Map, Edits). |
| `Esc` | As above; it also closes the review dialog, and the list stays. |

## Editing setup

Saving runs a standard OAuth 2.0 **authorization-code + PKCE** flow entirely in the browser
(Meta-Wiki's token endpoint allows CORS), so the tool stays a plain static site — GitHub
Pages is all it takes. Users click **Sign in to save**, approve the app on Meta-Wiki in a
popup, and the tool keeps the session in `localStorage`, refreshing the ~4-hour access
tokens automatically.

One-time client registration (needs a Wikimedia account with a confirmed email):

1. Open [Special:OAuthConsumerRegistration/propose/oauth2](https://meta.wikimedia.org/wiki/Special:OAuthConsumerRegistration/propose/oauth2)
   on Meta-Wiki.
2. Fill in:
   - **Application name** — `Line of Sight tool` (users see this on the consent screen).
   - **OAuth "callback" URL** — `https://daanvr.github.io/Line-of-Sight-tool/callback.html`
     (must match exactly; leave *"Allow consumer to specify a callback"* unchecked).
   - **Untick "This is a confidential client"** — a browser can't keep a secret; this makes
     it a public PKCE client, which is what `js/auth.js` implements.
   - Leave *"for use only by [you]"* **unchecked** so other people can sign in too.
   - **Grants** — *"Request authorization for specific permissions"* → tick
     **Edit existing pages** only (both the wikitext and SDC edits are edits to existing
     file pages).
3. Submit, then paste the **client ID** into `OAUTH_CLIENT_ID` in `js/config.js`
   (ignore the client secret — public clients don't use it).

A freshly proposed consumer works **immediately for its owner** — you can test the full
flow right away. Other accounts can only sign in after an OAuth administrator approves the
consumer (it lands in [the approval queue](https://meta.wikimedia.org/wiki/Special:OAuthManageConsumers);
usually a few days).

Both wikitext and structured-data (SDC) updates work from any origin — the SDC calls go
through the action API with the `crossorigin=` parameter, which since MediaWiki 1.44 keeps
OAuth Bearer requests authenticated cross-origin.

### Local development

The sign-in popup needs the exact registered callback, so on `localhost` either:

- create a git-ignored `oauth_config.local.js` with a personal access token (from an
  owner-only OAuth 2 consumer) — this skips the sign-in flow entirely:

  ```js
  window.LOS_OAUTH = { accessToken: "…your OAuth2 access token…" };
  ```

- or register a second (dev) consumer with callback `http://localhost:8000/callback.html`
  and point the same file at it: `window.LOS_OAUTH = { clientId: "…dev client id…" };`

Any static server does:

```sh
python3 serve.py          # → http://localhost:8000/  (sends no-store, so edits show on reload)
```

## Wishes (tickets) on Commons

Each wish is the page `User:Daanvr/Line of Sight tool/Tickets/<n>`; the list is read
anonymously with `list=allpages`, and writes go through the action API as the signed-in
user. The page format is plain wikitext, readable and editable on the wiki:

```
== <title> ==
<!-- los-ticket status: open -->
'''Status: open''' · filed by ~~~ · 2026-12-03 · via the Line of Sight tool v1.0.0

<description>

=== Discussion ===
* <comment> — ~~~~
```

Statuses: `open`, `planned`, `in progress`, `done`, `declined` (only `TICKET_ADMINS` in
`js/config.js` get the status dropdown; anyone can still edit the page on the wiki).

**OAuth grants:** commenting and changing a status are edits of existing pages, which the
current consumer's *Edit existing pages* grant covers. **Creating** the subpage for a new
wish needs *Create, edit, and move pages*, which the registered consumer doesn't have.
Until it does, a new wish is added as a new **section of the root page**
`User:Daanvr/Line of Sight tool/Tickets` (an edit), and shows up in the list just the
same — that root page must exist. MediaWiki can't add grants to an existing consumer:
register a new version of the consumer with both grants, then put its client ID in
`OAUTH_CLIENT_ID` (works for its owner at once; other accounts after approval).

## Versions

The site root always serves the latest version; every release is also copied to
`versions/X.Y.Z/` (archived copies sign in through the root `callback.html`, so saving
keeps working there). To release:

1. Bump `VERSION` in `js/version.js`, `version` in `version.json`, and the `?v=`
   cache-busters in `index.html`.
2. Add the release on top of `CHANGELOG` in `js/version.js` and in `CHANGELOG.md`.
3. `sh tools/release.sh` — checks the numbers agree and archives the version.
4. Commit and push to `main`; GitHub Pages publishes it.

## Usage

Just open `index.html` in a browser, or visit the live link above. Pan/zoom to an area with
geotagged photos (it starts at the Roman ruins of Djémila, Algeria); zoom in to load nearby
photos from Commons.

> **Note:** the bundled Mapbox access token is a public demo token. Replace `MAPBOX_TOKEN` in
> `js/config.js` with your own ([free Mapbox account](https://account.mapbox.com/)) for your own
> deployment.

## Code layout

Everything is plain JS — no build step, no dependencies beyond the two Mapbox CDN scripts.
Each file under `js/` owns one concern and exposes it on the `LOS` namespace; `js/main.js`
runs the boot sequence (restore persisted state → create the map → wire the modules →
preload any `?files=` photos).

**One core, three design layers.** The shared components (the photo list, the viewer, the
gallery, the edit bar, the dialogs) exist once in `index.html` under stable ids and are owned by
the core modules below. A design (`js/ui/<name>.js` + `css/ui-<name>.css`) builds its own
chrome and *moves* those components into its layout; `js/ui.js` is the contract between the
two: commands (`data-cmd`), settings switches (`data-pref`), popovers (`data-pop`), the map
insets and the few dynamics a design may change (what a click on a photo does, what Save
does). Switching design unmounts one layer and mounts the other; nothing in the core is
forked. Colours and shapes are tokens in `css/app.css` that a design overrides.

| File | Owns |
| --- | --- |
| `js/util.js` | pure helpers: geometry, formatting, HTML escaping/sanitising, debounce |
| `js/bus.js` | a tiny event bus (`LOS.bus`): the core announces, designs listen |
| `js/prefs.js` | settings added with the designs (`LOS.prefs`): design, map level, hover preview, rewards |
| `js/version.js` | the running version, the changelog, archived versions |
| `js/config.js` | constants (`LOS.config`) and persisted user settings (`LOS.settings`) |
| `js/status.js` | the status pill |
| `js/images.js` | direct Commons thumb URLs (md5 path) + the in-session image cache |
| `js/api.js` | anonymous Commons API reads: attribution, categories (cached) |
| `js/store.js` | photo records, their GeoJSON features, geosearch loading, eviction |
| `js/persist.js` | localStorage state + the `#map=` URL hash |
| `js/map.js` | the Mapbox map: layers, styling, filters, cones, hover/dim, event routing |
| `js/panel.js` | the map settings as four sections (basemap, layers, filters, selection) a design places |
| `js/viewer.js` | hover preview + full-size modal + H-key peek |
| `js/tray.js` | the photo list: selection, location badges, filters, hidden photos, thumbnails |
| `js/history.js` | previously selected photos (`W`/`S` with no list) |
| `js/locate.js` | the selected photo on the map: ring, edge pill, fly-to, follow |
| `js/geoneed.js` | the "does it need a location?" estimate |
| `js/gallery.js` | the gallery: category / depicts / upload series / same time / name series |
| `js/tickets.js` | wishes & feedback, stored as wiki pages on Commons |
| `js/lists.js` | saved photo lists: one page in your user space, a section per list |
| `js/versionui.js` | version badge, what's new / older versions, update notice |
| `js/categories.js` | the category search box (suggest / search / drill-down / add) |
| `js/select.js` | polygon selection |
| `js/edit.js` | edit mode: drag, click-to-place, undo/redo, overlay, edit list |
| `js/auth.js` | Wikimedia OAuth 2.0 sign-in (PKCE popup flow, token refresh) |
| `js/save.js` | writing to Commons: wikitext templates, SDC statements, retry |
| `js/savelog.js` | failed saves: why, file link, coordinates and template to redo by hand |
| `js/autosave.js` | autosave with a per-photo cooldown (only the end result is saved) |
| `js/ctxmenu.js` | the right-click menus |
| `js/keys.js` | the global keyboard router |
| `js/game.js` | confirmation animations, list progress, the session chip |
| `js/help.js` | the keys overview (`?`) and the first-time intro |
| `js/ui.js` | the design contract: registry, live switching, commands, popovers, toasts, policies |
| `js/inspector.js` | the selected photo as a docked panel (used by Modern and Codex, and by the Photo screen on a phone) |
| `js/touch.js` | touch controls (`LOS.touch`): joystick, zoom bar, hold-and-swipe, photo swipe, pinch |
| `js/phone.js` + `css/phone.css` | the phone layout shared by the three designs (`LOS.phone`): the five screens, the crosshair, the banner for a running tool; a design passes its labels, buttons and defaults and styles it in its own sheet |
| `js/ui/classic.js` + `css/ui-classic.css` | the Classic design |
| `js/ui/modern.js` + `css/ui-modern.css` | the Modern design |
| `js/ui/codex.js` + `css/ui-codex.css` | the Codex design |
| `js/ui/codex-icons.js` | the Codex icons this tool uses (generated by `tools/codex-icons.py`) |
| `css/codex/` | Codex 2.8.0, vendored: design tokens and component styles, with their licences |
| `tools/test/` | headless test harness (software rendering only): `states.js` walks the app and takes screenshots, `features.js` asserts the features every design must have (saving is stubbed), `regress.js` asserts that everything 1.5.0 did still works, `phone.js` asserts the phone layout of a design with emulated touch |

## Credits

Photos and metadata © their respective authors via
[Wikimedia Commons](https://commons.wikimedia.org/). Basemaps and terrain © Mapbox & OpenStreetMap.
