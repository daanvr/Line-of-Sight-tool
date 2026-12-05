/* Line of Sight tool — tray: the photo list on the right.

   Filled by polygon selection (replaces), ?files= links, category adds, and
   the photo context menu (append). Owns the photo selection (clicked row /
   ↑↓ navigation / last opened photo) and the persisted set of hidden photos
   (hiding is list-only — the map markers stay).

   Bunched / coincident photos are impossible to tell apart (or drag) on the
   map — the tray lists them as thumbnails, with per-photo buttons that set or
   move a location by clicking the map. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  const $tray = document.getElementById("tray");
  const $trayCount = document.getElementById("tray-count");
  const $trayItems = document.getElementById("tray-items");
  const $hiddenBtn = document.getElementById("tray-hidden-btn");
  const $filterBar = document.getElementById("tray-filter");

  let trayUrls = [];
  const traySet = new Set();   // protects tray photos from FIFO eviction
  const hiddenSet = new Set(); // photo urls hidden from the list (persisted)
  let showHidden = false;      // tray shows its hidden items instead
  let todoOnly = false; // phones: only photos that still need a location

  let selectedUrl = null;      // the photo C/O/Q/E place locations for
  let lastSelectedUrl = null;  // remembered on deselect — ↑/↓ resume here

  const isOpen = () => $tray.classList.contains("show");

  // ---- Opening / filling ---------------------------------------------------------
  /** Polygon selection REPLACES the list (sorted by title). */
  function openTray(urls) {
    trayUrls = urls.slice().sort((a, b) => {
      const ra = LOS.store.get(a), rb = LOS.store.get(b);
      return (ra ? ra.title : a).localeCompare(rb ? rb.title : b);
    });
    traySet.clear();
    trayUrls.forEach((u) => traySet.add(u));
    document.body.classList.add("tray-open");
    $tray.classList.add("show");
    renderTray();
    LOS.status.set(`${U.plural(trayUrls.length, "photo")} selected — set locations from the list`, false);
    LOS.bus.emit("tray:filled", { count: trayUrls.length, replaced: true });
  }

  /** URL preloads, category adds, and the context menu APPEND.
      Returns how many were new. */
  function addToTray(urls) {
    let added = 0;
    for (const u of urls) {
      if (traySet.has(u)) continue;
      traySet.add(u);
      trayUrls.push(u);
      added++;
    }
    document.body.classList.add("tray-open");
    $tray.classList.add("show");
    renderTray();
    if (added) LOS.bus.emit("tray:filled", { count: added, replaced: false });
    return added;
  }

  function closeTray() {
    $tray.classList.remove("show");
    document.body.classList.remove("tray-open");
    trayUrls = [];
    traySet.clear();
    LOS.categories.closeResults();
    renderTray();
  }

  // ---- Selection -------------------------------------------------------------------
  function markSelectedTrayItem() {
    document.querySelectorAll("#tray-items .titem").forEach((item) => {
      item.classList.toggle("selected", item.getAttribute("data-url") === selectedUrl);
    });
  }

  /** Light selection setter used by the modal: highlight only, no preview/prefetch. */
  function setSelected(url) {
    selectedUrl = url;
    markSelectedTrayItem();
    LOS.history.push(url);
    LOS.locate.onSelect(url);
    LOS.gallery?.markCurrent();
    LOS.bus.emit("select:changed", url);
  }

  /** Select a photo (tray click, ↑/↓/W/S navigation, opening it big): the row
      highlights and the preview pins to it. Deliberately NO map hover/dim —
      lowering the other photos' opacity is a hover-only effect. */
  function selectPhoto(url, opts = {}) {
    selectedUrl = url;
    markSelectedTrayItem();
    const rec = LOS.store.get(url);
    if (!rec) return;
    LOS.history.push(url);
    LOS.locate.onSelect(url);
    LOS.gallery?.markCurrent();
    LOS.images.prefetch(LOS.images.thumbUrl(rec.title, LOS.config.THUMB_W.modal)); // open-big is one key away
    // Designs with a photo inspector show the selected photo there; the
    // preview box is then for hovering only.
    if (opts.preview && !LOS.ui.def()?.noPinnedPreview) LOS.viewer.showPreview({ url: rec.url, title: rec.title });
    LOS.bus.emit("select:changed", url);
    if (opts.scroll) {
      $trayItems.querySelectorAll(".titem").forEach((item) => {
        if (item.getAttribute("data-url") === url) item.scrollIntoView({ block: "nearest" });
      });
    }
  }

  /** Esc → neutral state: nothing selected in the list, no pinned preview.
      The spot is remembered so ↑/↓ resume the selection right where it was. */
  function deselectPhoto() {
    lastSelectedUrl = selectedUrl;
    selectedUrl = null;
    markSelectedTrayItem();
    LOS.viewer.hidePreview();
    LOS.locate.update();
    LOS.bus.emit("select:changed", null);
  }

  /** N / ⇧N: the next (previous) photo in the list, as shown, that still
      misses a camera or a subject location. */
  function todoNav(dir) {
    if (!isOpen()) { LOS.status.set("Open a photo list first", false); return false; }
    const vis = [...$trayItems.querySelectorAll(".titem")].map((el) => el.getAttribute("data-url"));
    if (!vis.length) return false;
    const needs = (u) => { const r = LOS.store.get(u); return r && (!r.cam || !r.obj); };
    let i = vis.indexOf(selectedUrl);
    if (i === -1 && lastSelectedUrl) i = vis.indexOf(lastSelectedUrl);
    for (let k = 1; k <= vis.length; k++) {
      const j = i + dir * k;
      if (j < 0 || j >= vis.length) break;
      if (needs(vis[j])) { selectPhoto(vis[j], { scroll: true, preview: true }); return true; }
    }
    // Wrap around once.
    const order = dir > 0 ? vis : vis.slice().reverse();
    const first = order.find(needs);
    if (first && first !== selectedUrl) { selectPhoto(first, { scroll: true, preview: true }); return true; }
    LOS.status.set(first ? "This is the only photo left that needs a location" : "Every photo in the list has a camera and a subject ✓", false);
    return false;
  }

  /** How far the list is: photos with both locations out of all (hidden ones
      and the hidden view don't count). */
  function progress() {
    let total = 0, complete = 0, half = 0;
    for (const u of trayUrls) {
      if (hiddenSet.has(u)) continue;
      const r = LOS.store.get(u);
      if (!r) continue;
      total++;
      if (r.cam && r.obj) complete++;
      else if (r.cam || r.obj) half++;
    }
    return { total, complete, half, todo: total - complete };
  }

  /** The list rows currently shown: hidden photos are filtered out (or, in
      the "show hidden" view, they are the only ones shown). */
  function visibleTrayUrls() {
    return trayUrls.filter((u) => (showHidden ? hiddenSet.has(u) : !hiddenSet.has(u)) && passesTrayFilter(u));
  }

  /** The list filters (camera / subject has-missing, hide "no location
      needed"). The hidden-photos view ignores them. */
  function passesTrayFilter(u) {
    if (showHidden) return true;
    const F = LOS.settings.trayFilter;
    const rec = LOS.store.get(u);
    if (!rec) return false;
    if (F.cam === "has" && !rec.cam) return false;
    if (F.cam === "missing" && rec.cam) return false;
    if (F.obj === "has" && !rec.obj) return false;
    if (F.obj === "missing" && rec.obj) return false;
    if (F.hideNotNeeded && LOS.geoneed.isNotNeeded(rec.title)) return false;
    if (todoOnly && rec.cam && rec.obj && u !== selectedUrl) return false;
    return true;
  }
  const filterActive = () => {
    const F = LOS.settings.trayFilter;
    return F.cam !== "any" || F.obj !== "any" || F.hideNotNeeded || todoOnly;
  };
  /** Phones: show only the photos that still need a location (the selected
      one stays). Not stored with the other filters: it belongs to the layout. */
  function setTodoOnly(on) {
    if (todoOnly === !!on) return;
    todoOnly = !!on;
    renderTray();
  }

  /** ↑/↓ (and W/S) walk the list rows AS SHOWN. Rows stay put after a
      placement until the list re-renders (a photo that stops matching the
      filter doesn't vanish from under the cursor), so walk the DOM order.
      Returns false when the tray is closed or empty so the key falls through
      (arrows pan the map; W/S step through the selection history). */
  function trayNav(dir) {
    if (!isOpen()) return false;
    const vis = [...$trayItems.querySelectorAll(".titem")].map((el) => el.getAttribute("data-url"));
    if (!vis.length) return false;
    let i = vis.indexOf(selectedUrl);
    if (i === -1) {
      // No selection: resume at the remembered spot, else enter from the edge.
      const j = lastSelectedUrl ? vis.indexOf(lastSelectedUrl) : -1;
      i = j !== -1 ? j : (dir > 0 ? 0 : vis.length - 1);
    } else {
      i = U.clamp(i + dir, 0, vis.length - 1);
    }
    selectPhoto(vis[i], { scroll: true, preview: true });
    return true;
  }

  // ---- Hidden photos (list only — the map markers stay) ------------------------------
  function hidePhoto(url) {
    hiddenSet.add(url);
    if (selectedUrl === url) { selectedUrl = null; LOS.viewer.hidePreview(); LOS.locate.update(); LOS.bus.emit("select:changed", null); }
    renderTray();
    LOS.persist.saveDebounced();
  }
  function unhidePhoto(url) {
    hiddenSet.delete(url);
    renderTray();
    LOS.persist.saveDebounced();
  }
  function restoreAllHidden() {
    trayUrls.forEach((u) => hiddenSet.delete(u));
    showHidden = false;
    renderTray();
    LOS.persist.saveDebounced();
  }

  // ---- Rendering ----------------------------------------------------------------------
  /** The two location badges — big, unmistakable, and they ARE the buttons:
      click one to place (missing) or move (present) that location. */
  function badgesHtml(rec) {
    const dirty = (a, b) => LOS.store.posChanged(a, b);
    const one = (kind, pos, orig) => {
      const has = !!pos;
      const cls = `lb lb-${kind} ${has ? "has" : "miss"}${has && dirty(pos, orig) ? " edited" : ""}`;
      const name = kind === "camera" ? "Camera" : "Subject";
      const key = kind === "camera" ? "Q" : "E";
      const tip = has
        ? `${name} location set${dirty(pos, orig) ? " (unsaved)" : ""} — click to move it (${key})`
        : `No ${name.toLowerCase()} location — click, then click the map to place it (${key})`;
      return `<button class="${cls}" data-act="${kind}" title="${tip}">` +
        `<span class="lb-ico">${LOS.ui.icon(kind === "camera" ? "camera" : "subject")}</span>` +
        `<span class="lb-txt">${name}</span><span class="lb-st">${LOS.ui.icon(has ? "check" : "plus")}</span></button>`;
    };
    return one("camera", rec.cam, rec.origCam) + one("object", rec.obj, rec.origObj);
  }
  function extraHtml(rec) {
    const d = rec.cam && rec.obj
      ? `<span class="tdist">↔ ${U.fmtDist(U.distance(rec.cam[0], rec.cam[1], rec.obj[0], rec.obj[1]))}</span>`
      : "";
    const gn = !rec.cam || !rec.obj ? LOS.geoneed.tagHtml(rec.title) : "";
    return d + gn;
  }

  function filterBarHtml() {
    const F = LOS.settings.trayFilter;
    const seg = (key, v, label, tip) =>
      `<button data-f="${key}" data-v="${v}" class="${F[key] === v ? "on" : ""}" title="${tip}">${label}</button>`;
    const counts = { camMiss: 0, objMiss: 0, nn: 0 };
    for (const u of trayUrls) {
      if (hiddenSet.has(u)) continue;
      const r = LOS.store.get(u);
      if (!r) continue;
      if (!r.cam) counts.camMiss++;
      if (!r.obj) counts.objMiss++;
      if ((!r.cam || !r.obj) && LOS.geoneed.isNotNeeded(r.title)) counts.nn++;
    }
    return `<div class="fl-row"><span class="fl-k">${LOS.ui.icon("camera")}</span>` +
        seg("cam", "any", "All", "Any camera location") +
        seg("cam", "has", "✓ Has", "Only photos WITH a camera location") +
        seg("cam", "missing", `✗ Missing <i>${counts.camMiss}</i>`, "Only photos WITHOUT a camera location") +
      `</div><div class="fl-row"><span class="fl-k">${LOS.ui.icon("subject")}</span>` +
        seg("obj", "any", "All", "Any subject location") +
        seg("obj", "has", "✓ Has", "Only photos WITH a subject location") +
        seg("obj", "missing", `✗ Missing <i>${counts.objMiss}</i>`, "Only photos WITHOUT a subject location") +
      `</div><label class="fl-nn" title="Hide photos that probably don't need a location (diagrams, logos, scans, studio shots, files tagged “Location not applicable” or “Location withheld” …)">` +
        `<input type="checkbox" data-f="hideNotNeeded"${F.hideNotNeeded ? " checked" : ""}> Hide “no location needed” <i>${counts.nn}</i></label>`;
  }

  function renderTray() {
    const hiddenCount = trayUrls.filter((u) => hiddenSet.has(u)).length;
    const visCount = trayUrls.length - hiddenCount;
    const vis = visibleTrayUrls();
    $trayCount.textContent = showHidden
      ? `${U.plural(hiddenCount, "hidden photo")}`
      : (filterActive() ? `${vis.length} of ${U.plural(visCount, "photo")}` : U.plural(visCount, "photo")) +
        (hiddenCount ? ` · ${hiddenCount} hidden` : "");
    $hiddenBtn.style.display = hiddenCount || showHidden ? "" : "none";
    $hiddenBtn.classList.toggle("active", showHidden);
    $hiddenBtn.title = showHidden ? "Back to the photo list" : "Show hidden photos";
    $filterBar.innerHTML = filterBarHtml();
    $filterBar.style.display = showHidden || !trayUrls.length ? "none" : "";

    // Estimate "does it need a location?" for photos missing one.
    LOS.geoneed.request(trayUrls
      .map((u) => LOS.store.get(u))
      .filter((r) => r && (!r.cam || !r.obj))
      .map((r) => r.title), onGeoneedBatch);

    let html = "";
    if (showHidden && hiddenCount) {
      html += `<div class="trestoreall"><button id="tray-restore-all">↩ Restore all ${hiddenCount}</button></div>`;
    }
    for (const u of vis) {
      const rec = LOS.store.get(u);
      if (!rec) continue;
      const act = showHidden
        ? `<button class="thide" data-act="unhide" title="Restore to the list">${LOS.ui.icon("restore")}</button>`
        : `<button class="thide" data-act="hide" title="Hide from the list (right-click a row does too)">${LOS.ui.icon("hide")}</button>`;
      const thumb = LOS.images.thumbUrl(rec.title, LOS.config.THUMB_W.tray);
      const fallback = LOS.images.filePathUrl(rec.title, LOS.config.THUMB_W.tray);
      const state = rec.cam && rec.obj ? "full" : (rec.cam || rec.obj ? "half" : "none");
      html += `<div class="titem st-${state}${u === selectedUrl ? " selected" : ""}" data-url="${U.escapeHtml(u)}">${act}` +
        `<img data-src="${U.escapeHtml(thumb)}" data-fallback="${U.escapeHtml(fallback)}" decoding="async" alt="" title="Open big (Space)">` +
        `<div class="tmeta">` +
          `<div class="tt">${U.escapeHtml(U.prettyTitle(rec.title))}</div>` +
          `<div class="tbadges">${badgesHtml(rec)}</div>` +
          `<div class="tx">${extraHtml(rec)}</div>` +
        `</div></div>`;
    }
    $trayItems.innerHTML = html || `<div class="empty">${showHidden
      ? "No hidden photos."
      : (trayUrls.length && filterActive()
        ? "No photos match the filter."
        : "No photos in the list — select an area on the map or add a category above.")}</div>`;
    observeTrayImages();
    LOS.bus.emit("tray:changed");
  }

  /** Estimates arrive in batches: refresh the tags + counts in place; only
      re-render the rows when the "hide not needed" filter depends on them. */
  const onGeoneedBatch = U.debounce(() => {
    if (!isOpen()) return;
    if (LOS.settings.trayFilter.hideNotNeeded && !showHidden) renderTray();
    else { refreshMeta(); $filterBar.innerHTML = filterBarHtml(); }
  }, 150);

  // Lazy-load tray thumbnails through the session cache: each image is
  // fetched when it scrolls near view and reused from memory on every later
  // display (reopened tray, re-render after edits).
  let trayObserver = null;
  function observeTrayImages() {
    if (trayObserver) trayObserver.disconnect();
    trayObserver = new IntersectionObserver((entries) => {
      for (const en of entries) {
        if (!en.isIntersecting) continue;
        trayObserver.unobserve(en.target);
        const img = en.target;
        const url = img.getAttribute("data-src");
        if (!url) continue;
        LOS.images.loadImage(url)
          .then((src) => { img.src = src; })
          .catch(() => { img.src = url; }); // native load → data-fallback chain
      }
    }, { root: $trayItems, rootMargin: "300px" });
    $trayItems.querySelectorAll("img[data-src]").forEach((img) => trayObserver.observe(img));
  }

  /** Keep the badges/buttons current after placements, undo/redo, and saves —
      WITHOUT rebuilding the items (that would reload every thumbnail). */
  function refreshMeta() {
    if (!isOpen()) return;
    $trayItems.querySelectorAll(".titem").forEach((item) => {
      const rec = LOS.store.get(item.getAttribute("data-url"));
      if (!rec) return;
      const tb = item.querySelector(".tbadges");
      if (tb) tb.innerHTML = badgesHtml(rec);
      const tx = item.querySelector(".tx");
      if (tx) tx.innerHTML = extraHtml(rec);
      item.classList.remove("st-full", "st-half", "st-none");
      item.classList.add(`st-${rec.cam && rec.obj ? "full" : (rec.cam || rec.obj ? "half" : "none")}`);
    });
    LOS.bus.emit("tray:changed");
  }

  // ---- Events ------------------------------------------------------------------------
  function wireEvents() {
    document.getElementById("tray-close").addEventListener("click", closeTray);
    document.getElementById("tray-locate").addEventListener("click", () => LOS.locate.flyTo());
    document.getElementById("tray-gallery").addEventListener("click", () => {
      const url = selectedUrl || lastSelectedUrl;
      const rec = url && LOS.store.get(url);
      if (rec) LOS.gallery.openFor(rec.title);
      else LOS.status.set("Select a photo first — the gallery suggests photos related to it", false);
    });

    // List filters.
    $filterBar.addEventListener("click", (e) => {
      const b = e.target.closest("button[data-f]");
      if (!b) return;
      LOS.settings.trayFilter[b.getAttribute("data-f")] = b.getAttribute("data-v");
      renderTray();
      LOS.persist.saveDebounced();
    });
    $filterBar.addEventListener("change", (e) => {
      if (e.target.getAttribute("data-f") !== "hideNotNeeded") return;
      LOS.settings.trayFilter.hideNotNeeded = e.target.checked;
      renderTray();
      LOS.persist.saveDebounced();
    });
    $hiddenBtn.addEventListener("click", () => {
      showHidden = !showHidden;
      renderTray();
    });

    document.getElementById("tray-locator").addEventListener("click", () => {
      const titles = trayUrls
        .filter((u) => !hiddenSet.has(u))
        .map((u) => LOS.store.get(u)?.title)
        .filter(Boolean);
      if (!titles.length) return;
      if (titles.length > 50 && !window.confirm(`${titles.length} photos. Open them all in the Locator Tool?`)) return;
      // Locator Tool takes pipe-separated file titles after #/geolocate?files=
      const url = LOS.config.LOCATOR + titles.map((t) => encodeURIComponent(t.replace(/^File:/, ""))).join("|");
      window.open(url, "_blank", "noopener");
      LOS.status.set(`${U.plural(titles.length, "photo")} sent to the Locator Tool`, false);
    });

    // Thumbnail → full photo; 📷/⭕ button → click-to-place; ✕/↩ → hide/restore;
    // anywhere else → select the photo and pan to it.
    $trayItems.addEventListener("click", (e) => {
      if (e.target.id === "tray-restore-all") { restoreAllHidden(); return; }
      const item = e.target.closest(".titem");
      if (!item) return;
      const url = item.getAttribute("data-url");
      const rec = LOS.store.get(url);
      if (!rec) return;
      const hbtn = e.target.closest("button.thide");
      if (hbtn) {
        if (hbtn.getAttribute("data-act") === "hide") hidePhoto(url);
        else unhidePhoto(url);
        return;
      }
      const btn = e.target.closest("button[data-act]");
      if (btn) {
        selectPhoto(url);
        LOS.edit.startPlacing(url, btn.getAttribute("data-act"));
        return;
      }
      selectPhoto(url, { preview: true });
      if (e.target.tagName === "IMG") {
        LOS.viewer.openModal({ url, title: rec.title });
        return;
      }
      const pos = rec.cam || rec.obj;
      if (pos && !LOS.settings.follow) LOS.mapView.map.easeTo({ center: pos, duration: 500 });
    });

    // Right-clicking a row hides it (restores it in the hidden view).
    $trayItems.addEventListener("contextmenu", (e) => {
      const item = e.target.closest(".titem");
      if (!item) return;
      e.preventDefault();
      const url = item.getAttribute("data-url");
      if (showHidden) unhidePhoto(url);
      else hidePhoto(url);
    });

    // Hovering a tray item highlights its dots/cone on the map (same
    // feature-state + dim mechanics as hovering the map itself) AND shows the
    // big preview thumbnail, exactly like hovering the dot on the map.
    $trayItems.addEventListener("mouseover", (e) => {
      const item = e.target.closest(".titem");
      if (!item) return;
      const rec = LOS.store.get(item.getAttribute("data-url"));
      if (!rec) return;
      if (!LOS.prefs.get("hoverPreview")) return; // hover preview switched off
      LOS.mapView.hoverFromList(rec);
      LOS.viewer.showPreview({ url: rec.url, title: rec.title });
    });
    $trayItems.addEventListener("mouseout", (e) => {
      const item = e.target.closest(".titem");
      if (item && !item.contains(e.relatedTarget)) {
        if (!LOS.prefs.get("hoverPreview")) return;
        LOS.mapView.endListHover(); // dimming is hover-only — always ends with the hover
        LOS.viewer.hidePreview();
        LOS.viewer.restoreSelectedPreview();
      }
    });
  }

  function init(hidden) {
    hidden.forEach((u) => hiddenSet.add(u));
    wireEvents();
  }

  LOS.tray = {
    init,
    openTray, addToTray, closeTray, isOpen,
    isPinned: (url) => traySet.has(url),
    isHidden: (url) => hiddenSet.has(url),
    hiddenList: () => [...hiddenSet],
    hidePhoto, unhidePhoto,
    selectPhoto, setSelected, deselectPhoto, trayNav, todoNav, progress,
    restoreAllHidden,
    visibleUrls: () => visibleTrayUrls(),
    lastSelected: () => lastSelectedUrl,
    getSelectedUrl: () => selectedUrl,
    refreshMeta, renderTray, setTodoOnly,
    listUrls: () => trayUrls.slice(),
  };
})();
