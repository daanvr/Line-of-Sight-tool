/* Line of Sight tool — gallery: a big grid of related photos to pick from.

   Sources:
     category  — the files in a Commons category
     depicts   — files whose structured data says they depict an item (P180)
     uploads   — the uploader's upload series: files uploaded right before
                 and after the photo, in upload order
     timenear  — the uploader's photos TAKEN within a chosen time of this one.
                 The API can't list by capture time, so this scans the
                 uploader's uploads around this one (in upload order, both
                 directions) and keeps those whose capture date
                 (DateTimeOriginal) is close. "Scan further" widens the scan.
     series    — files whose name starts the same way ("Djemila 2019 012")

   Opened from a photo ("Related photos", the chips under the big photo, the
   ▦ button on the list) it shows that photo's sources as tabs. Pick photos
   (click; shift-click for a range) and add them to the photo list, where
   their locations can be set. Gallery pages are NOT registered in the store
   until added — they're queried with full camera+object coordinates so
   adding them is exact.

   Keyboard (wish "preview from gallery"): hover a photo and press Space to
   open it big, like hovering a dot on the map. That also selects it, and
   Q / E (C / O) then place its camera / subject: the gallery steps aside
   while you click the map, and comes back when the point is placed. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;
  const A = () => LOS.api;

  const $g = document.getElementById("gallery");
  const $title = document.getElementById("g-title");
  const $tabs = document.getElementById("g-tabs");
  const $sub = document.getElementById("g-sub");
  const $tools = document.getElementById("g-tools");
  const $grid = document.getElementById("g-grid");
  const $foot = document.getElementById("g-foot");

  const WINDOWS = [
    { ms: 15 * 60e3, label: "±15 min" }, { ms: 60 * 60e3, label: "±1 hour" },
    { ms: 3 * 3600e3, label: "±3 hours" }, { ms: 24 * 3600e3, label: "±1 day" },
    { ms: 3 * 86400e3, label: "±3 days" }, { ms: 7 * 86400e3, label: "±1 week" },
  ];

  let ctx = null;          // {title, details, depicts} — the photo the gallery is "for"
  let src = null;          // current source descriptor
  let pages = new Map();   // title -> page (with coordinates [+ imageinfo])
  let order = [];          // titles in display order
  let selected = new Set();
  let lastClicked = null;  // for shift-click ranges
  let filter = "all";      // all | nocam | noobj | noloc | complete
  let hideNN = false;      // hide "no location needed"
  let token = 0;           // guards async fills
  let busy = false;
  let more = null;         // () => Promise — loads the next page of the source, or null
  let tn = null;           // timenear scan state
  let winIdx = 2;          // ±3 hours
  let hoverT = null;       // title of the tile under the mouse (set on mouse MOVE only)
  let parked = false;      // hidden while a location is placed on the map

  const isOpen = () => $g.classList.contains("show");

  // ---- Location of a page (mirrors store.addPhoto) -----------------------------
  function locOf(pg) {
    const rec = LOS.store.get(LOS.store.urlOf(pg.title));
    if (rec) return { cam: !!rec.cam, obj: !!rec.obj };
    const c = pg.coordinates || [];
    if (c.length === 1) {
      const cam = c[0].type === "camera" || "primary" in c[0];
      return { cam, obj: !cam };
    }
    return { cam: c.length > 1, obj: c.length > 1 };
  }
  function passes(t) {
    const pg = pages.get(t);
    const l = locOf(pg);
    if (filter === "nocam" && l.cam) return false;
    if (filter === "noobj" && l.obj) return false;
    if (filter === "noloc" && (l.cam || l.obj)) return false;
    if (filter === "complete" && !(l.cam && l.obj)) return false;
    if (hideNN && !(l.cam && l.obj) && LOS.geoneed.isNotNeeded(t)) return false;
    return true;
  }
  const shown = () => order.filter(passes);

  // ---- Opening ---------------------------------------------------------------------
  function show() {
    $g.classList.add("show");
    document.body.classList.add("gallery-open");
    // A tile that happens to be under a still mouse when the gallery appears
    // is not a choice: only a real mouse move makes a tile the hover target.
    hoverT = null;
    parked = false;
  }
  function close() {
    $g.classList.remove("show");
    document.body.classList.remove("gallery-open");
    token++;
    hoverT = null;
    parked = false;
  }

  // ---- Keyboard: Space opens the hovered photo big, Q/E place its locations ---------
  /** Register a gallery page in the store (so the viewer and placing can use it). */
  function recFor(t) {
    const pg = t && pages.get(t);
    if (!pg) return null;
    const known = LOS.store.get(LOS.store.urlOf(t));
    if (known) return known;
    const rec = LOS.store.addPhoto(pg);
    if (rec) LOS.store.syncSources();
    return rec;
  }
  /** The photo under the mouse, registered; null when none. */
  function hoverRec() {
    if (!isOpen() || !hoverT) return null;
    const rec = recFor(hoverT);
    return rec ? { url: rec.url, title: rec.title } : null;
  }

  /** Q/E/C/O in the gallery: place a location for the hovered photo, or else
      the selected one. The gallery steps aside for the map click and returns
      once the point is placed (or Esc cancels). */
  function placeKey(kind) {
    const rec = (hoverT && recFor(hoverT)) || LOS.store.get(LOS.tray.getSelectedUrl() || "");
    if (!rec) {
      LOS.status.set("Hover a photo first (or open one with Space), then press Q or E", false);
      return;
    }
    LOS.tray.setSelected(rec.url);
    markCurrent();
    $g.classList.remove("show");
    document.body.classList.remove("gallery-open");
    parked = true;
    hoverT = null;
    // Bring the map to the photo, or else to the photo the gallery is for.
    const ref = ctx && LOS.store.get(LOS.store.urlOf(ctx.title));
    if (rec.cam || rec.obj) LOS.locate.flyTo(rec.url);
    else if (ref && (ref.cam || ref.obj)) LOS.locate.flyTo(ref.url);
    LOS.edit.startPlacing(rec.url, kind);
    LOS.status.set(`Click the map to place the ${kind === "camera" ? "camera" : "subject"} of ${U.prettyTitle(rec.title)} · Esc to cancel · the gallery comes back after`, false);
  }

  /** Placing ended (point placed or cancelled): bring a parked gallery back. */
  function onPlacingDone(placed) {
    if (!parked) return;
    parked = false;
    setTimeout(() => {
      if (isOpen() || LOS.edit.isPlacing()) return;
      show();
      renderGrid(); // the badges show the new location
      if (placed) LOS.status.set("Placed ✓ · back in the gallery (Esc closes it to stay on the map)", false);
    }, placed ? 700 : 0); // a moment to see the point land
  }

  /** F in the gallery: close it and show the hovered / selected photo on the map. */
  function locateKey() {
    const rec = (hoverT && recFor(hoverT)) || LOS.store.get(LOS.tray.getSelectedUrl() || "");
    if (!rec) return;
    LOS.tray.setSelected(rec.url);
    if (rec.cam || rec.obj) close();
    LOS.locate.flyTo(rec.url);
  }

  /** Outline the selected photo (the one Q/E place for). */
  function markCurrent() {
    if (!isOpen() && !parked) return;
    const sel = LOS.tray.getSelectedUrl();
    $grid.querySelectorAll(".gtile").forEach((el) => {
      el.classList.toggle("cur", !!sel && LOS.store.urlOf(el.getAttribute("data-t")) === sel);
    });
  }

  /** Open a source directly (category chip, depicts chip, uploader chips).
      Uploader/series sources keep their photo as the gallery's context. */
  async function open(source) {
    show();
    if (source.title && (!ctx || ctx.title !== source.title)) {
      $grid.innerHTML = '<div class="g-empty">Loading…</div>';
      await setContext(source.title);
    }
    load(source);
  }

  /** Open the hub for a photo: its tabs, starting on the best source. */
  async function openFor(title) {
    show();
    $title.textContent = U.prettyTitle(title);
    $grid.innerHTML = '<div class="g-empty">Loading…</div>';
    await setContext(title);
    if (!ctx) return;
    const d = ctx.details;
    load({ type: d && d.capture ? "timenear" : "uploads", title });
  }

  async function setContext(title) {
    ctx = { title, details: null, depicts: [] };
    try { ctx.details = await A().fetchFileDetails(title); } catch { ctx.details = null; }
    try { ctx.depicts = ctx.details?.pageId ? await A().fetchDepicts(ctx.details.pageId) : []; } catch { ctx.depicts = []; }
  }

  // ---- Tabs + per-source header ----------------------------------------------------
  function renderTabs() {
    if (!ctx) { $tabs.innerHTML = ""; return; }
    const t = U.escapeHtml(ctx.title);
    const tab = (type, label, tip, extra = "") =>
      `<button class="gtab${src && src.type === type && (!extra || src.key === extra) ? " on" : ""}" data-type="${type}" data-t="${t}" ${extra ? `data-key="${U.escapeHtml(extra)}"` : ""} title="${U.escapeHtml(tip)}">${label}</button>`;
    let html = `<span class="gctx" title="Related to this photo">for <b>${U.escapeHtml(U.prettyTitle(ctx.title))}</b></span>` +
      tab("timenear", "⏱ Taken around the same time", "The uploader's photos taken shortly before or after this one") +
      tab("uploads", "⇅ Upload series", "Uploaded right before and after this one by the same uploader") +
      tab("series", "Aa Same file-name series", "Files whose name starts the same way");
    const chips = [];
    for (const d of ctx.depicts || []) {
      chips.push(`<button class="gchip${src && src.type === "depicts" && src.q === d.id ? " on" : ""}" data-type="depicts" data-q="${d.id}" data-label="${U.escapeHtml(d.label)}" title="Depicts ${U.escapeHtml(d.label)} (${d.id})">◉ ${U.escapeHtml(d.label)}</button>`);
    }
    for (const c of (ctx.details?.categories || []).filter((c) => !c.hidden)) {
      chips.push(`<button class="gchip${src && src.type === "category" && src.cat === c.title ? " on" : ""}" data-type="category" data-cat="${U.escapeHtml(c.title)}" title="Category">${U.escapeHtml(A().catShort(c.title))}</button>`);
    }
    if (chips.length) html += `<div class="gchips">${chips.join("")}</div>`;
    $tabs.innerHTML = html;
  }

  function renderTools() {
    const n = shown().length;
    const seg = (v, label) => `<button data-filter="${v}" class="${filter === v ? "on" : ""}">${label}</button>`;
    $tools.innerHTML =
      `<div class="gseg">${seg("all", "All")}${seg("nocam", "No camera")}${seg("noobj", "No subject")}${seg("noloc", "No location")}${seg("complete", "Complete")}</div>` +
      `<label class="gnn" title="Hide photos that probably don't need a location"><input type="checkbox" id="g-hidenn"${hideNN ? " checked" : ""}> hide “no location needed”</label>` +
      `<div class="gseg gsize" title="Photo size">${["s", "m", "l"].map((k) => `<button data-gsize="${k}" class="${(LOS.settings.galleryRow || "m") === k ? "on" : ""}">${k.toUpperCase()}</button>`).join("")}</div>` +
      `<span class="gcount">${n} shown${order.length !== n ? ` of ${order.length}` : ""} · ${selected.size} picked</span>` +
      `<span class="gacts">` +
        `<button id="g-selall" title="Pick every photo shown">Pick all shown</button>` +
        `<button id="g-clear"${selected.size ? "" : " disabled"}>Clear</button>` +
        `<button id="g-add" class="primary"${selected.size ? "" : " disabled"} title="Add the picked photos to the photo list">＋ Add ${selected.size || ""} to list</button>` +
      `</span>`;
  }

  // ---- Grid: justified rows, every photo at its own aspect ratio ----------------------
  // Each tile grows in proportion to its width/height ratio, so all tiles in a
  // row end up the same height (flex-grow ∝ ratio) and the row fills the width.
  const IMG_PARAMS = Object.freeze({ ...LOS.api.COORD_PARAMS, prop: "coordinates|imageinfo", iiprop: "size" });
  const ROW_H = { s: 130, m: 190, l: 280 };
  const THUMB_STEPS = [250, 330, 500, 960]; // Commons' standard thumbnail widths
  const rowH = () => ROW_H[LOS.settings.galleryRow] || ROW_H.m;
  function ratioOf(pg) {
    const ii = pg?.imageinfo?.[0];
    const r = ii && ii.width && ii.height ? ii.width / ii.height : 0;
    return r ? Math.min(3, Math.max(0.4, r)) : 0; // panoramas / slivers stay usable
  }
  // +4px: the 2px tile border isn't proportional, so it rides on the basis —
  // then every image in a row comes out exactly the same height.
  const tileStyle = (r) => `--r:${r.toFixed(4)};flex-grow:${r.toFixed(4)};flex-basis:${(r * rowH() + 4).toFixed(1)}px`;
  function thumbWidth(r) {
    const need = r * rowH() * 1.6 * Math.min(2, window.devicePixelRatio || 1); // tiles grow up to ~1.6×
    return THUMB_STEPS.find((w) => w >= need) || THUMB_STEPS[THUMB_STEPS.length - 1];
  }

  function tileHtml(t) {
    const pg = pages.get(t);
    const l = locOf(pg);
    const url = LOS.store.urlOf(t);
    const inList = LOS.tray.isPinned(url) && LOS.tray.isOpen();
    const known = ratioOf(pg);
    const r = known || 1.5; // unknown → assume landscape; corrected once the thumbnail loads
    const tw = thumbWidth(r);
    const thumb = LOS.images.thumbUrl(t, tw);
    const fallback = LOS.images.filePathUrl(t, tw);
    const isRef = ctx && t === ctx.title;
    const isCur = url === LOS.tray.getSelectedUrl();
    const sub = pg._sub ? `<div class="gs">${U.escapeHtml(pg._sub)}</div>` : "";
    return `<div class="gtile${selected.has(t) ? " sel" : ""}${inList ? " inlist" : ""}${isRef ? " ref" : ""}${isCur ? " cur" : ""}" data-t="${U.escapeHtml(t)}"${known ? "" : " data-guess"} style="${tileStyle(r)}">` +
      `<div class="gimg">` +
        `<img data-src="${U.escapeHtml(thumb)}" data-fallback="${U.escapeHtml(fallback)}" alt="" decoding="async">` +
        `<span class="gb gb-cam ${l.cam ? "has" : "miss"}" title="${l.cam ? "Has a camera location" : "No camera location"}">📷</span>` +
        `<span class="gb gb-obj ${l.obj ? "has" : "miss"}" title="${l.obj ? "Has a subject location" : "No subject location"}">◎</span>` +
        `<span class="gtags">${isRef ? '<span class="gref">this photo</span>' : ""}${inList ? '<span class="ginl">in list</span>' : ""}</span>` +
        `<button class="gopen" title="Open big (hover + Space)">⤢</button>` +
      `</div>` +
      `<div class="gcap">${U.escapeHtml(U.prettyTitle(t))}</div>${sub}` +
      `<div class="ggn">${!(l.cam && l.obj) ? LOS.geoneed.tagHtml(t) : ""}</div>` +
    `</div>`;
  }

  function renderGrid() {
    const list = shown();
    $grid.style.setProperty("--rowh", `${rowH()}px`);
    $grid.innerHTML = list.length
      ? list.map(tileHtml).join("")
      : `<div class="g-empty">${busy ? "Loading…" : (order.length ? "No photos match the filter." : (src && src.emptyText) || "Nothing found.")}</div>`;
    observe();
    renderTools();
  }

  let obs = null;
  function observe() {
    if (obs) obs.disconnect();
    obs = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        obs.unobserve(en.target);
        const img = en.target, url = img.getAttribute("data-src");
        LOS.images.loadImage(url).then((s) => { img.src = s; }).catch(() => { img.src = url; });
        // Size wasn't in the API answer → take the ratio from the thumbnail itself.
        const tile = img.closest(".gtile");
        if (tile && tile.hasAttribute("data-guess")) {
          img.addEventListener("load", () => {
            if (!img.naturalWidth || !img.naturalHeight) return;
            tile.removeAttribute("data-guess");
            tile.setAttribute("style", tileStyle(Math.min(3, Math.max(0.4, img.naturalWidth / img.naturalHeight))));
          }, { once: true });
        }
      }
    }, { root: $grid, rootMargin: "400px" });
    $grid.querySelectorAll("img[data-src]").forEach((im) => obs.observe(im));
  }

  const KEY_HINT = '<span class="ghint">Hover a photo: <b>Space</b> opens it big · <b>Q</b> / <b>E</b> place its camera / subject on the map</span>';
  function setFoot(html) { $foot.innerHTML = html + KEY_HINT; }

  /** Add fetched pages, keep the order, ask for location-need estimates. */
  function addPages(list, { sortKey } = {}) {
    for (const pg of list) {
      if (!pg || !pg.title || pg.missing !== undefined || pg.ns !== undefined && pg.ns !== 6) continue;
      if (!pages.has(pg.title)) order.push(pg.title);
      pages.set(pg.title, Object.assign(pages.get(pg.title) || {}, pg));
    }
    if (sortKey) order.sort((a, b) => sortKey(pages.get(a)) - sortKey(pages.get(b)));
    LOS.geoneed.request(order.filter((t) => { const l = locOf(pages.get(t)); return !(l.cam && l.obj); }), onGeoneed);
  }
  const onGeoneed = U.debounce(() => { if (isOpen()) renderGrid(); }, 200);

  // ---- Sources -----------------------------------------------------------------------
  function load(source) {
    const tk = ++token;
    src = source;
    pages = new Map(); order = []; selected = new Set(); lastClicked = null; more = null; tn = null;
    $sub.innerHTML = "";
    setFoot("");
    busy = true;
    renderTabs();
    renderGrid();
    const loader = { category: loadCategory, depicts: loadDepicts, uploads: loadUploads, timenear: loadTimeNear, series: loadSeries }[source.type];
    if (!loader) return;
    loader(source, tk).catch((err) => {
      if (tk !== token) return;
      console.warn("Gallery load failed:", err);
      busy = false;
      setFoot(`<span class="gerr">Couldn’t load: ${U.escapeHtml(err.message || String(err))}</span>`);
      renderGrid();
    });
  }

  /** Standard pager for generator sources. */
  function pager(params, tk, label) {
    let next = null, done = false;
    const step = async () => {
      busy = true;
      setFoot('<span class="gnote">Loading…</span>');
      const res = await A().apiBatch(params, next);
      if (tk !== token) return;
      addPages(res.pages);
      next = res.next;
      done = !next;
      busy = false;
      more = done ? null : step;
      renderGrid();
      setFoot(done
        ? `<span class="gnote">All ${U.plural(order.length, label)} loaded</span>`
        : `<button id="g-more">Load more</button> <span class="gnote">${U.plural(order.length, label)} so far</span>`);
    };
    return step();
  }

  async function loadCategory(s, tk) {
    $title.textContent = A().catShort(s.cat);
    await A().fetchCategoryInfo([s.cat]);
    if (tk !== token) return;
    $sub.innerHTML = `<span class="gnote">Category · ${U.escapeHtml(A().catCounts(s.cat))}</span> ` +
      `<a href="https://commons.wikimedia.org/wiki/${encodeURIComponent(s.cat)}" target="_blank" rel="noopener">open on Commons ↗</a>`;
    s.emptyText = "No files in this category.";
    return pager({ generator: "categorymembers", gcmtitle: s.cat, gcmtype: "file", gcmlimit: "100", ...IMG_PARAMS }, tk, "file");
  }

  async function loadDepicts(s, tk) {
    $title.textContent = `Depicts: ${s.label || s.q}`;
    $sub.innerHTML = `<span class="gnote">Files whose structured data says they depict <b>${U.escapeHtml(s.label || s.q)}</b></span> ` +
      `<a href="https://www.wikidata.org/wiki/${encodeURIComponent(s.q)}" target="_blank" rel="noopener">${U.escapeHtml(s.q)} ↗</a>`;
    s.key = s.q;
    s.emptyText = "No files found with this depicts statement.";
    return pager({ generator: "search", gsrsearch: `haswbstatement:P180=${s.q}`, gsrnamespace: "6", gsrlimit: "100", ...IMG_PARAMS }, tk, "file");
  }

  function seriesPrefix(title) {
    const name = title.replace(/^File:/, "").replace(/\.[a-z0-9]+$/i, "");
    // Drop a trailing counter ("… 012", "…_(3)", "…-0045", "…IMG_1234") …
    let p = name.replace(/[\s_\-–.,(]*\(?\d+\)?$/, "");
    // … or, with no counter, the last word.
    if (p === name) p = name.replace(/[\s_\-–]+[^\s_\-–]+$/, "");
    return p.length >= 4 ? p : null;
  }

  async function loadSeries(s, tk) {
    const prefix = seriesPrefix(s.title);
    $title.textContent = "Same file-name series";
    if (!prefix) {
      busy = false;
      s.emptyText = "This file name has no clear series pattern.";
      renderGrid();
      return;
    }
    $sub.innerHTML = `<span class="gnote">Files whose name starts with “<b>${U.escapeHtml(prefix)}</b>”</span>`;
    s.emptyText = "No other files with this name pattern.";
    return pager({ generator: "allpages", gapnamespace: "6", gapprefix: prefix, gaplimit: "100", ...IMG_PARAMS }, tk, "file");
  }

  // Uploader helpers.
  function uploaderHeader(d) {
    const own = d.ownWork
      ? '<span class="ok">own work ✓</span>'
      : '<span class="warn" title="The uploader may not be the photographer — results may mix several photographers">⚠ not marked as own work</span>';
    return `<span class="gnote">Uploader <a href="https://commons.wikimedia.org/wiki/Special:ListFiles/${encodeURIComponent(d.uploader)}" target="_blank" rel="noopener">${U.escapeHtml(d.uploader)}</a> · ${own}</span>`;
  }
  function uploadParams(d, dir, extraProps) {
    return {
      generator: "allimages", gaiuser: d.uploader, gaisort: "timestamp", gaidir: dir, gaistart: d.uploadTime,
      gailimit: "50", ...A().COORD_PARAMS,
      prop: "coordinates|imageinfo", iiprop: extraProps ? "timestamp|size|extmetadata" : "timestamp|size",
      ...(extraProps ? { iiextmetadatafilter: "DateTimeOriginal" } : {}),
    };
  }
  const upTime = (pg) => Date.parse(pg?.imageinfo?.[0]?.timestamp || "") || 0;

  async function loadUploads(s, tk) {
    $title.textContent = "Upload series";
    const d = ctx?.details || await A().fetchFileDetails(s.title);
    if (tk !== token) return;
    if (!d.uploader || !d.uploadTime) throw new Error("couldn't find the uploader");
    $sub.innerHTML = uploaderHeader(d) + ' <span class="gnote">· files uploaded right before and after this one</span>';
    s.emptyText = "No other uploads found.";
    let nextOlder = null, nextNewer = null, first = true;
    const step = async () => {
      busy = true;
      setFoot('<span class="gnote">Loading…</span>');
      const reqs = [];
      if (first || nextOlder) reqs.push(A().apiBatch(uploadParams(d, "older"), nextOlder).then((r) => { nextOlder = r.next; return r.pages; }));
      if (first || nextNewer) reqs.push(A().apiBatch(uploadParams(d, "newer"), nextNewer).then((r) => { nextNewer = r.next; return r.pages; }));
      first = false;
      const got = (await Promise.all(reqs)).flat();
      if (tk !== token) return;
      for (const pg of got) pg._sub = fmtStamp(upTime(pg), "uploaded ");
      addPages(got, { sortKey: upTime });
      busy = false;
      more = nextOlder || nextNewer ? step : null;
      renderGrid();
      scrollToRef();
      setFoot((more ? '<button id="g-more">Load more (both directions)</button> ' : "") +
        `<span class="gnote">${U.plural(order.length, "upload")} · in upload order</span>`);
    };
    return step();
  }

  function fmtStamp(t, prefix = "") {
    if (!t) return "";
    return prefix + new Date(t).toISOString().slice(0, 16).replace("T", " ");
  }
  function fmtDelta(ms) {
    const a = Math.abs(ms), sign = ms < 0 ? "−" : "+";
    if (a < 60e3) return `${sign}${Math.round(a / 1e3)} s`;
    if (a < 3600e3) return `${sign}${Math.round(a / 60e3)} min`;
    if (a < 86400e3) return `${sign}${(a / 3600e3).toFixed(1)} h`;
    return `${sign}${(a / 86400e3).toFixed(1)} days`;
  }

  async function loadTimeNear(s, tk) {
    $title.textContent = "Taken around the same time";
    const d = ctx?.details || await A().fetchFileDetails(s.title);
    if (tk !== token) return;
    if (!d.uploader || !d.uploadTime) throw new Error("couldn't find the uploader");
    if (!d.capture) {
      busy = false;
      $sub.innerHTML = uploaderHeader(d);
      s.emptyText = "This photo has no capture date (DateTimeOriginal), so “taken around the same time” can't be worked out — try the Upload series tab.";
      renderGrid();
      return;
    }
    tn = { d, ref: d.capture.t, scanned: new Map(), nextOlder: null, nextNewer: null, started: false, endOlder: false, endNewer: false, minUp: Infinity, maxUp: 0 };
    renderTimeNearHeader();
    return scanRounds(4, tk);
  }

  function renderTimeNearHeader() {
    const opts = WINDOWS.map((w, i) => `<option value="${i}"${i === winIdx ? " selected" : ""}>${w.label}</option>`).join("");
    $sub.innerHTML = uploaderHeader(tn.d) +
      ` <span class="gnote">· taken ${U.escapeHtml(tn.d.capture.text.slice(0, 16))} · within</span> <select id="g-win">${opts}</select>` +
      (tn.d.capture.hasTime ? "" : ' <span class="warn">(capture date has no time of day)</span>');
  }

  /** Scan `rounds` × (50 older + 50 newer) uploads; keep capture-time matches. */
  async function scanRounds(rounds, tk) {
    busy = true;
    for (let r = 0; r < rounds; r++) {
      if (tk !== token) return;
      if (tn.started && tn.endOlder && tn.endNewer) break;
      setFoot(`<span class="gnote">Scanning the uploader's uploads… ${tn.scanned.size} checked</span>`);
      const reqs = [];
      if (!tn.started || !tn.endOlder) reqs.push(A().apiBatch(uploadParams(tn.d, "older", true), tn.nextOlder).then((x) => { tn.nextOlder = x.next; tn.endOlder = !x.next; return x.pages; }));
      if (!tn.started || !tn.endNewer) reqs.push(A().apiBatch(uploadParams(tn.d, "newer", true), tn.nextNewer).then((x) => { tn.nextNewer = x.next; tn.endNewer = !x.next; return x.pages; }));
      tn.started = true;
      const got = (await Promise.all(reqs)).flat();
      if (tk !== token) return;
      for (const pg of got) {
        const cap = A().parseCaptureDate(pg.imageinfo?.[0]?.extmetadata?.DateTimeOriginal?.value);
        const ut = upTime(pg);
        if (ut) { tn.minUp = Math.min(tn.minUp, ut); tn.maxUp = Math.max(tn.maxUp, ut); }
        tn.scanned.set(pg.title, { pg, t: cap ? cap.t : null });
      }
      applyWindow();
    }
    busy = false;
    applyWindow();
    const range = tn.maxUp ? ` uploaded ${fmtStamp(tn.minUp).slice(0, 10)} → ${fmtStamp(tn.maxUp).slice(0, 10)}` : "";
    const end = tn.endOlder && tn.endNewer;
    setFoot((end ? "" : '<button id="g-more">Scan 400 more uploads</button> ') +
      `<span class="gnote">${end ? "All" : "Checked"} ${U.plural(tn.scanned.size, "upload")}${range}${end ? " — the uploader's whole upload history" : ""}</span>`);
    more = end ? null : () => scanRounds(4, token);
  }

  function applyWindow() {
    const w = WINDOWS[winIdx].ms;
    pages = new Map(); order = [];
    const list = [];
    for (const { pg, t } of tn.scanned.values()) {
      if (t == null || Math.abs(t - tn.ref) > w) continue;
      pg._sub = `${fmtDelta(t - tn.ref)} · ${fmtStamp(t)}`;
      pg._t = t;
      list.push(pg);
    }
    // The photo itself is always shown, as the anchor.
    addPages(list, { sortKey: (pg) => pg._t });
    selected = new Set([...selected].filter((t) => pages.has(t)));
    tn && (src.emptyText = `None of the ${tn.scanned.size} uploads checked were taken within ${WINDOWS[winIdx].label} — widen the window or scan further.`);
    renderGrid();
    scrollToRef();
  }

  function scrollToRef() {
    if (!ctx) return;
    const el = [...$grid.querySelectorAll(".gtile.ref")][0];
    if (el) el.scrollIntoView({ block: "center" });
  }

  // ---- Picking + adding ---------------------------------------------------------------
  function addPicked(titles) {
    const urls = [];
    let noLoc = 0;
    for (const t of titles) {
      const pg = pages.get(t);
      if (!pg) continue;
      const rec = LOS.store.addPhoto(pg);
      if (!rec) continue;
      urls.push(rec.url);
      if (!rec.cam && !rec.obj) noLoc++;
    }
    if (!urls.length) return;
    LOS.store.syncSources();
    const added = LOS.tray.addToTray(urls);
    selected = new Set();
    renderGrid();
    LOS.status.set(`Added ${U.plural(added, "photo")} to the list` +
      (noLoc ? ` · ${noLoc} without a location` : "") +
      (urls.length > added ? ` · ${urls.length - added} already listed` : ""), false);
  }

  function wire() {
    document.getElementById("g-close").addEventListener("click", close);
    $g.addEventListener("click", (e) => { if (e.target === $g) close(); });

    $tabs.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-type]");
      if (!b) return;
      const type = b.getAttribute("data-type");
      if (type === "category") load({ type, cat: b.getAttribute("data-cat") });
      else if (type === "depicts") load({ type, q: b.getAttribute("data-q"), label: b.getAttribute("data-label") });
      else load({ type, title: ctx.title });
    });

    $sub.addEventListener("change", (e) => {
      if (e.target.id !== "g-win" || !tn) return;
      winIdx = parseInt(e.target.value, 10);
      applyWindow();
    });

    $tools.addEventListener("click", (e) => {
      const gs = e.target.closest("button[data-gsize]");
      if (gs) {
        LOS.settings.galleryRow = gs.getAttribute("data-gsize");
        LOS.persist.saveDebounced();
        const top = $grid.scrollTop / Math.max(1, $grid.scrollHeight);
        renderGrid();
        $grid.scrollTop = top * $grid.scrollHeight; // stay at roughly the same place
        return;
      }
      const f = e.target.closest("button[data-filter]");
      if (f) { filter = f.getAttribute("data-filter"); renderGrid(); return; }
      if (e.target.id === "g-selall") { shown().forEach((t) => selected.add(t)); renderGrid(); return; }
      if (e.target.id === "g-clear") { selected.clear(); renderGrid(); return; }
      if (e.target.id === "g-add") addPicked([...selected]);
    });
    $tools.addEventListener("change", (e) => {
      if (e.target.id === "g-hidenn") { hideNN = e.target.checked; renderGrid(); }
    });

    $foot.addEventListener("click", (e) => {
      if (e.target.id === "g-more" && more && !busy) {
        e.target.disabled = true;
        more().catch((err) => setFoot(`<span class="gerr">${U.escapeHtml(err.message)}</span>`));
      }
    });

    $grid.addEventListener("mousemove", (e) => {
      const tile = e.target.closest(".gtile");
      hoverT = tile ? tile.getAttribute("data-t") : null;
    });
    $grid.addEventListener("mouseleave", () => { hoverT = null; });

    $grid.addEventListener("click", (e) => {
      const tile = e.target.closest(".gtile");
      if (!tile) return;
      const t = tile.getAttribute("data-t");
      if (e.target.closest(".gopen")) {
        const pg = pages.get(t);
        // Register it so the viewer (and C/O placing) can work with it.
        const rec = pg && LOS.store.addPhoto(pg);
        if (rec) { LOS.store.syncSources(); LOS.viewer.openModal({ url: rec.url, title: rec.title }); }
        return;
      }
      if (e.shiftKey && lastClicked) {
        const list = shown();
        const a = list.indexOf(lastClicked), b = list.indexOf(t);
        if (a !== -1 && b !== -1) {
          const [lo, hi] = a < b ? [a, b] : [b, a];
          for (let i = lo; i <= hi; i++) selected.add(list[i]);
        }
      } else if (selected.has(t)) selected.delete(t);
      else selected.add(t);
      lastClicked = t;
      tile.classList.toggle("sel", selected.has(t));
      if (e.shiftKey) renderGrid(); else renderTools();
    });
  }

  function init() { wire(); }

  LOS.gallery = {
    init, open, openFor, close, isOpen,
    hoverRec, placeKey, locateKey, onPlacingDone, markCurrent,
    refresh: () => { if (isOpen()) { const y = $grid.scrollTop; renderGrid(); $grid.scrollTop = y; } },
    isParked: () => parked,
  };
})();
