/* Line of Sight tool — version: the running version, the changelog, and the
   list of archived versions a user can go back to.

   Releasing (see README, "Versions"): bump VERSION here and in version.json,
   add a CHANGELOG entry on top (also in CHANGELOG.md), then run
   `tools/release.sh` which copies the app into versions/<VERSION>/ so it stays
   reachable after the next release. The root of the site is always the
   latest version; versions/X.Y.Z/ are frozen copies. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});

  const VERSION = "1.9.0";

  // Newest first. `archived: true` → a frozen copy lives in versions/<v>/.
  const CHANGELOG = [
    {
      v: "1.9.0", date: "2026-12-05", archived: true,
      title: "Phones: all three designs, made for one thumb",
      changes: [
        "On a phone every design now has a phone layout: the selected photo on top, the map below, and five screens behind a tab bar at the bottom (Edit, Photo, List, Gallery, More).",
        "Crosshair: a cross stays in the middle of the map; move the map under it and tap Camera here or Subject here.",
        "Hold and swipe: press and hold on the map, then swipe left for the camera or right for the subject. The point lands where you held; letting go in the middle places nothing.",
        "A zoom bar along the right edge (slide a thumb), and a joystick in the thumb zone: drag it to pan, up to a maximum speed; tap it to zoom in a step, the fourth tap returns to the zoom you started from.",
        "Swipe the photo for the next or previous one; a tap on a photo on the map selects it. On the Photo screen, pinch to zoom.",
        "Each touch control has a switch under More, remembered per design. Classic: crosshair and floating panels over a full-screen map. Modern: gestures first, fewest buttons. Codex: labelled buttons and the review before publishing.",
        "A phone starts in the Focus map level. The desktop designs are unchanged.",
        "Fixed in every design: switching the map level to or from Quiet could make the map throw an error for a moment.",
        "Tested with touch emulation only, not yet on a real phone.",
      ],
    },
    {
      v: "1.8.0", date: "2026-12-05", archived: true,
      title: "Codex: the third design, built on Wikimedia's design system",
      changes: [
        "New design, Codex (Design menu, or ?ui=codex): built with Codex 2.8.0, the design system of Wikimedia, using its real tokens, components and icons. A header, a sidebar with four tabs (List, Photo, Map, Edits) and a labelled toolbar above the map.",
        "In Codex a click on a photo opens the Photo tab: the photo, and its camera and subject location as two labelled fields with a status (Set, Missing, Unpublished change). Back to list returns; T cycles the tabs.",
        "Review, then publish: Publish changes lists every change (which photo, which point, how far it moved) before anything is saved. An experienced user can switch the review off.",
        "Instructions for a tool show as a message above the map with a Cancel button; feedback shows as a toast at the bottom centre.",
        "All three designs are now available. Classic stays the default.",
        "Fixed in every design: an author name could show twice (\"Unknown artistUnknown artist\"), and the line under the gallery's tabs could be squeezed under the filter row.",
      ],
    },
    {
      v: "1.7.0", date: "2026-12-05", archived: true,
      title: "Modern: a second design, built as a workbench",
      changes: [
        "New design, Modern (switch under the title, in Settings, or ?ui=modern): tools on a rail at the left, your photos as a queue beside it, the selected photo in an inspector on the right. Panels dock next to the map instead of floating over it.",
        "In Modern a click selects a photo and the map stays put; Space or a double-click opens it big. The inspector shows the photo with its camera and subject as two big buttons.",
        "Tools are modes: Browse (V) cannot move anything by accident, Move points (M) drags dots, Camera (Q) and Subject (E) place one point and fall back to the tool before. R selects an area.",
        "L and K open and close the queue and the inspector; Esc never empties the queue. ⌘K or / opens a command palette that runs any command and shows its key.",
        "Classic is unchanged and stays the default. The right-click menu now also lands in the right place when the map does not fill the window.",
      ],
    },
    {
      v: "1.6.0", date: "2026-12-05", archived: true,
      title: "Three designs (first: Classic, tidied); map levels; hover switch",
      changes: [
        "The tool is getting three designs you can switch between: Classic (this one, the default), Modern and Codex. The switch is under the title, in Settings and in the keys overview; ?ui=classic|modern|codex in a link picks one. Modern and Codex follow in the next releases.",
        "Map levels, top right or keys 1 / 2 / 3: Focus shows only the photo you work on (and unsaved edits), Quiet draws the other photos small and faint, Explore shows everything. In Quiet, I decides whether the other photos react to the mouse.",
        "The preview on hover can be switched off (key P, or Settings).",
        "Classic, tidied: layers, basemap and filters are now with the map buttons (top right) and that column steps aside for the photo list, so it is never covered. The edit list no longer opens by itself in the middle: it drops down from the edit bar when you ask for it. Colours, sizes and opacity are folded away under Appearance.",
        "Small rewards: a camera and a subject confirm with their own animation, the line of sight draws itself when a photo is complete, the photo list shows its progress, and a chip counts this session. Switch it all off in Settings.",
        "N / ⇧N jump to the next / previous photo that still needs a location; G opens the gallery; ? shows all keys. A short intro explains the design on the first visit.",
      ],
    },
    {
      v: "1.5.0", date: "2026-12-04", archived: true,
      title: "Save photo lists to your user space (wish)",
      changes: [
        "“★ Save list to Commons…” on the photo list saves it under a title and description to one page in your user space: User:<you>/Line of Sight tool/Photo lists.",
        "Every list is a section there with a link that reopens the photos in the tool (by M-id, so renames don't break it) and a gallery of the files.",
        "“★ Saved photo lists” shows your lists; Open loads one back into the photo list, ready to geolocate.",
        "If the tool can't create pages, the first save gives a one-click link to create the page on Commons (text filled in); after that, saving works from the tool.",
      ],
    },
    {
      v: "1.4.0", date: "2026-12-04", archived: true,
      title: "Gallery: preview with Space, place with Q / E (wish)",
      changes: [
        "In the gallery, hover a photo and press Space to open it big, like hovering a dot on the map. Space again returns to the gallery.",
        "That photo becomes the selection (yellow outline). Q / E (or C / O) place its camera / subject: the gallery steps aside, you click the map, and the gallery comes back with the badges updated. Esc cancels.",
        "Q / E also work straight on the photo under the mouse; F closes the gallery and shows the photo on the map.",
      ],
    },
    {
      v: "1.3.0", date: "2026-12-04", archived: true,
      title: "Failed saves list; edit conflicts (HTTP 409) retried",
      changes: [
        "HTTP 409 (edit conflict: the file page got a newer revision while saving, often our own previous save that Commons hadn't caught up with) is now retried by re-reading the page, up to 3 times.",
        "If someone else changed that location in the meantime, the save stops instead of overwriting them.",
        "New “⚠ failed” list in the edit bar: every failed save with a link to the file, the coordinates that were being saved (copy buttons), the template to paste, and the reason in plain words. Kept after a reload; “copy all” gives it as text.",
        "No automatic retry when a retry can't help (someone else's change, signed out, no permission, file gone).",
      ],
    },
    {
      v: "1.2.0", date: "2026-12-03", archived: true,
      title: "Gallery: photos at their own shape, scrolling fixed",
      changes: [
        "Fixed: the gallery squeezed every photo into a thin strip and didn't scroll.",
        "Photos now sit in justified rows, each at its own aspect ratio (portraits narrow, panoramas wide), and every row fills the width.",
        "Size switch S / M / L in the gallery toolbar, remembered in the browser; sharper thumbnails for bigger tiles.",
      ],
    },
    {
      v: "1.1.0", date: "2026-12-03", archived: true,
      title: "Autosave with a cooldown (the first wish)",
      changes: [
        "Autosave: switch on “auto” in the edit bar and pick a cooldown (10 s … 5 min). A photo is saved once it has had no new edits for that long. Only the end result is saved, as one edit, not the steps in between.",
        "Every move, undo or redo restarts that photo's cooldown; the edit bar counts down to the next autosave.",
        "An edit made while a save is running is no longer marked as saved; it stays unsaved (and can still be undone) until the next save.",
      ],
    },
    {
      v: "1.0.1", date: "2026-12-03", archived: true,
      title: "Photos load reliably on the first visit",
      changes: [
        "A busy Commons API no longer shows up as “0 photos”: the tool says Commons is busy and retries (2 s, 5 s, 10 s).",
        "Map reads no longer send maxlag (meant for bots), so server lag doesn't turn into errors.",
        "Wishes: wording corrected. Until the sign-in can create pages, a new wish is a section on the Tickets page.",
      ],
    },
    {
      v: "1.0.0", date: "2026-12-03", archived: true,
      title: "Gallery, uploader series, zoom, wishes & versions",
      changes: [
        "Photo list: big camera / subject badges that are also the place/move buttons; filter the list on has / missing camera and subject location.",
        "“Location not needed?” estimate per photo (Commons' hidden “Location not applicable” / “Location withheld” / “Location possible” categories, file type and category hints), with a filter to hide those photos and a one-click “mark as location not applicable”.",
        "Gallery view: browse a category, a depicted item, the uploader's upload series, photos the uploader took around the same time, or files with the same name pattern — and add any of them to the list.",
        "Same-uploader search: checks whether the uploader marked the photo as own work and finds their photos taken within a chosen time of this one.",
        "Selected photo pulses on the map; F (or ⌖) flies to it; an edge pill points to it when it's off-screen; optional “follow selection” setting.",
        "Blue line of sight is on by default.",
        "W / S walk back and forth through previously selected photos when the list is closed.",
        "Big photo: hover to see it at 100 %, click for 200 % (full resolution starts loading the moment the photo opens).",
        "Under the big photo: all categories (hidden ones folded away), depicted items and uploader links — each opens in the gallery.",
        "Wishes: file a wish, follow its status and the discussion — stored on Commons under User:Daanvr/Line of Sight tool/Tickets.",
        "Version numbers, this changelog, and older versions you can go back to.",
        "The page tells you when a newer version is live.",
      ],
    },
    {
      v: "0.5.0", date: "2026-07-14", archived: true,
      title: "Shorter edit summaries",
      changes: [
        "Edit summaries carry a short M-id deep link back to the tool; no redundant attribution.",
      ],
    },
    {
      v: "0.4.0", date: "2026-07-14",
      title: "Sign in from the browser",
      changes: [
        "Client-side OAuth 2.0 sign-in (PKCE) — saving works from any static host, GitHub Pages included.",
        "Structured data (SDC) saved alongside the wikitext templates.",
      ],
    },
    {
      v: "0.3.0", date: "2026-07-14",
      title: "Edit mode, photo list, category search",
      changes: [
        "Edit mode: drag or click-to-place camera and subject locations, undo/redo, edit list.",
        "Photo list (tray), hidden photos, category search with counts.",
        "Code split into small modules.",
      ],
    },
    {
      v: "0.2.0", date: "2026-06-24",
      title: "Remembers your session",
      changes: ["UI state persisted in the browser; panel collapsed by default."],
    },
    {
      v: "0.1.0", date: "2026-06-24",
      title: "First version",
      changes: ["Wikimedia Commons photos as direction cones on 3D terrain."],
    },
  ];

  /** Running inside versions/X.Y.Z/? → that archived version's number. */
  const archivedMatch = /\/versions\/([^/]+)\//.exec(location.pathname);
  const siteRoot = () => location.href.replace(/\/versions\/[^/]+\/.*$/, "/").replace(/[?#].*$/, "").replace(/[^/]*$/, "");

  LOS.version = {
    VERSION, CHANGELOG,
    isArchived: !!archivedMatch,
    siteRoot,
    archiveUrl: (v) => `${siteRoot()}versions/${v}/`,
  };
})();
