/* Line of Sight tool — the Modern design.

   A workbench built around the loop of an experienced user: next photo,
   look, place, place, next. Panels DOCK beside the map and resize it, so
   nothing ever floats over the map or its buttons.

     rail (left edge)   tools: Browse V · Move points M · Camera Q ·
                        Subject E · Area R; panels: Queue L · Inspector K ·
                        Gallery G; bottom: Help ?, menu
     queue (left dock)  the photo list as a work queue: progress, filters,
                        rows, "add photos" at the bottom
     top bar            place search · status · session chip · undo / redo /
                        edit list / Save, always in the same spot
     map                the work surface; bottom right: zoom, map level,
                        fly-to, Layers; bottom left: the hover card
     inspector (right)  the selected photo with its two location buttons

   Dynamics that differ from Classic:
     - a click SELECTS a photo (map stays); Space or a double-click opens it
     - tools are modes: Camera / Subject place one point and fall back to
       the tool you were in, so Browse can never move a point by accident
     - Esc never empties the queue
     - ⌘K or / opens a command palette (every command, with its key)        */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;
  const $ = (id) => document.getElementById(id);

  // ---- Icons: one line-icon set, drawn for this design ---------------------------------
  const svg = (d) => `<svg class="ic" viewBox="0 0 24 24" aria-hidden="true">${d}</svg>`;
  const X = '<path d="M6 6l12 12M18 6L6 18"/>';
  const ICONS = {
    cursor: '<path d="M5 3l14 8-6 2-2 6z"/>',
    move: '<path d="M12 3v18M3 12h18M12 3l-3 3M12 3l3 3M12 21l-3-3M12 21l3-3M3 12l3-3M3 12l3 3M21 12l-3-3M21 12l-3 3"/>',
    camera: '<path d="M4 8h3l2-2.5h6L17 8h3v11H4z"/><circle cx="12" cy="13" r="3.5"/>',
    subject: '<circle cx="12" cy="12" r="7.5"/><circle cx="12" cy="12" r="2.6"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3"/>',
    area: '<path d="M5 6l12-2 3 10-9 6-7-5z" stroke-dasharray="3 2.6"/>',
    list: '<path d="M8 6h12M8 12h12M8 18h12M4 6h.01M4 12h.01M4 18h.01"/>',
    panel: '<rect x="3" y="4" width="18" height="16" rx="2"/><path d="M15 4v16"/>',
    gallery: '<rect x="3" y="3" width="7" height="7" rx="1"/><rect x="14" y="3" width="7" height="7" rx="1"/><rect x="3" y="14" width="7" height="7" rx="1"/><rect x="14" y="14" width="7" height="7" rx="1"/>',
    star: '<path d="M12 3l2.7 5.6 6.1.8-4.5 4.3 1.1 6.1L12 16.9 6.6 19.8l1.1-6.1L3.2 9.4l6.1-.8z"/>',
    wish: '<path d="M9 18h6M10 21h4M12 3a6 6 0 0 0-4 10.5c.7.7 1 1.5 1 2.5h6c0-1 .3-1.8 1-2.5A6 6 0 0 0 12 3z"/>',
    locate: '<circle cx="12" cy="12" r="6.5"/><path d="M12 2v4M12 18v4M2 12h4M18 12h4"/>',
    eye: '<path d="M2 12s3.6-7 10-7 10 7 10 7-3.6 7-10 7S2 12 2 12z"/><circle cx="12" cy="12" r="3"/>',
    close: X, hide: X,
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10a6 6 0 0 1 0 12h-3"/>',
    redo: '<path d="M15 14l5-5-5-5"/><path d="M20 9H10a6 6 0 0 0 0 12h3"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    layers: '<path d="M12 3l9 5-9 5-9-5z"/><path d="M3 13l9 5 9-5"/>',
    filter: '<path d="M4 5h16l-6 7.5V19l-4-2v-4.5z"/>',
    more: '<circle cx="5" cy="12" r="1.2"/><circle cx="12" cy="12" r="1.2"/><circle cx="19" cy="12" r="1.2"/>',
    menu: '<path d="M4 6h16M4 12h16M4 18h16"/>',
    help: '<circle cx="12" cy="12" r="9"/><path d="M9.5 9.5a2.5 2.5 0 1 1 3.5 2.3c-.7.4-1 1-1 1.7M12 17h.01"/>',
    keys: '<rect x="2" y="6" width="20" height="12" rx="2"/><path d="M6 10h.01M10 10h.01M14 10h.01M18 10h.01M7 14h10"/>',
    user: '<circle cx="12" cy="8" r="4"/><path d="M4 21c1-4 4.5-6 8-6s7 2 8 6"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l5 5"/>',
    restore: '<path d="M4 12a8 8 0 1 0 2.5-5.8M4 4v5h5"/>',
    warn: '<path d="M12 3l10 18H2z"/><path d="M12 10v5M12 18h.01"/>',
    next: '<path d="M9 5l7 7-7 7"/>',
    prev: '<path d="M15 5l-7 7 7 7"/>',
    open: '<path d="M14 4h6v6M20 4l-7 7M10 20H4v-6M4 20l7-7"/>',
    settings: '<circle cx="12" cy="12" r="3"/><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9l2.1 2.1M17 17l2.1 2.1M4.9 19.1L7 17M17 7l2.1-2.1"/>',
    focus: '<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="12" cy="12" r="8"/>',
    quiet: '<circle cx="12" cy="12" r="3" fill="currentColor"/><circle cx="5" cy="7" r=".9"/><circle cx="19" cy="8" r=".9"/><circle cx="7" cy="18" r=".9"/><circle cx="18" cy="17" r=".9"/>',
    explore: '<circle cx="12" cy="12" r="2.4" fill="currentColor"/><circle cx="5" cy="7" r="2.2"/><circle cx="19" cy="8" r="2.2"/><circle cx="7" cy="18" r="2.2"/><circle cx="18" cy="17" r="2.2"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9M18 14v6H4V6h6"/>',
    save: '<path d="M12 4v11M7 10l5 5 5-5M5 20h14"/>',
    edit: '<path d="M4 20l4-1 11-11-3-3L5 16z"/>',
    command: '<path d="M9 6a3 3 0 1 0-3 3h12a3 3 0 1 0-3-3v12a3 3 0 1 0 3-3H6a3 3 0 1 0 3 3z"/>',
    trash: '<path d="M4 7h16M9 7V4h6v3M6 7l1 13h10l1-13M10 11v6M14 11v6"/>',
    collapse: '<path d="M14 6l-6 6 6 6"/><path d="M19 5v14"/>',
    collapseR: '<path d="M10 6l6 6-6 6"/><path d="M5 5v14"/>',
  };
  const icons = {};
  for (const k of Object.keys(ICONS)) icons[k] = svg(ICONS[k]);
  const I = (n) => icons[n] || "";

  // ---- State of this design (panels, the tool you chose) ---------------------------------
  let app = null, moveTool = false, autoEdit = false;
  const st = () => LOS.prefs.get("modern") || {};
  const setSt = (o) => LOS.prefs.merge("modern", o);

  function applyDocks() {
    if (!app) return;
    const s = st();
    app.classList.toggle("q-off", s.queue === false);
    app.classList.toggle("i-off", s.insp === false);
    const left = app.querySelector("#mo-queue").getBoundingClientRect().right || 48;
    document.documentElement.style.setProperty("--mo-left", `${Math.round(s.queue === false ? 48 : left)}px`);
    // The top bar adapts to the width the map column is left with.
    const w = app.querySelector("#mo-main").getBoundingClientRect().width;
    app.classList.toggle("tight", w < 640);
    app.classList.toggle("tighter", w < 500);
    LOS.mapView.map?.resize();
    LOS.ui.sync();
  }
  function toggleQueue(on) { setSt({ queue: on === undefined ? st().queue === false : on }); applyDocks(); }
  function toggleInsp(on, byUser) {
    const next = on === undefined ? st().insp === false : on;
    setSt(byUser ? { insp: next, inspUser: next } : { insp: next });
    applyDocks();
  }

  // ---- Markup --------------------------------------------------------------------------------
  const tool = (cmd, icon, label, key, extra = "") =>
    `<button type="button" class="mo-tool" data-cmd="${cmd}" ${extra} data-tip="${label}${key ? `  ${key}` : ""}" aria-label="${label}">${I(icon)}${key ? `<kbd>${key}</kbd>` : ""}</button>`;

  function appHtml() {
    return '<div id="mo-app">' +
      '<nav id="mo-rail" aria-label="Tools">' +
        tool("tool.browse", "cursor", "Browse: look around, nothing moves", "V") +
        tool("mo.move", "move", "Move points: drag camera and subject dots", "M") +
        tool("place.camera", "camera", "Camera: place the camera of the selected photo", "Q") +
        tool("place.object", "subject", "Subject: place the subject of the selected photo", "E") +
        tool("select.area", "area", "Area: select photos by drawing an area", "R") +
        '<i class="mo-sep"></i>' +
        tool("mo.queue", "list", "Queue: your photo list", "L") +
        tool("mo.insp", "panel", "Inspector: the selected photo", "K") +
        tool("gallery.related", "gallery", "Gallery: photos related to the selected one", "G") +
        '<i class="mo-grow"></i>' +
        tool("mo.palette", "command", "Command palette: type to run anything", "⌘K") +
        tool("help.keys", "help", "Keys & help", "?") +
        `<button type="button" class="mo-tool" data-pop="pop-menu" data-tip="Menu: lists, settings, design" aria-label="Menu">${I("menu")}</button>` +
        '<div id="pop-menu" class="pop menu">' +
          '<div class="mo-mhead"><b>Line of Sight tool</b><span class="mo-ver"></span></div>' +
          `<button type="button" class="mi" data-cmd="lists.open">${I("star")}<span>Saved photo lists</span></button>` +
          `<button type="button" class="mi" data-cmd="tickets.open">${I("wish")}<span>Wishes &amp; feedback</span></button>` +
          `<button type="button" class="mi" data-cmd="versions.open">${I("restore")}<span>Versions · what's new</span></button>` +
          `<button type="button" class="mi" data-cmd="help.intro">${I("help")}<span>Show the intro again</span></button>` +
          `<button type="button" class="mi mo-signout" data-cmd="auth.signout">${I("user")}<span>Sign out</span></button>` +
          '<div class="lbl">Settings</div>' +
          '<label class="row"><input type="checkbox" data-pref="hoverPreview"><span class="name">Preview a photo on hover</span><kbd>P</kbd></label>' +
          '<label class="row"><input type="checkbox" data-pref="follow"><span class="name">Map follows the selected photo</span></label>' +
          '<label class="row"><input type="checkbox" data-pref="autoNext"><span class="name">Next photo once one is complete</span></label>' +
          '<label class="row"><input type="checkbox" data-pref="game"><span class="name">Animations, progress and rewards</span></label>' +
          '<div class="lbl">Design</div>' + LOS.ui.designSwitchHtml() +
        "</div>" +
      "</nav>" +
      '<aside id="mo-queue" class="mo-dock" aria-label="Queue"></aside>' +
      '<main id="mo-main">' +
        '<header id="mo-top"><div class="mo-search"></div><div class="mo-status"></div><div class="mo-right"></div></header>' +
        '<div id="mo-stage">' +
          '<div class="mo-notes"><div id="mo-hint"></div></div>' +
          '<div id="mo-mapctl">' +
            '<div class="mo-nav"></div>' +
            '<div class="mo-mrow">' +
              `<button type="button" class="mo-mbtn mo-qi" data-cmd="quiet.interactive" data-tip="Quiet level: other photos react to the mouse  I">${I("cursor")}</button>` +
              '<div class="mo-seg" role="group" aria-label="How much is shown on the map">' +
                `<button type="button" data-cmd="clutter.set" data-arg="focus" data-tip="Focus: only the selected photo  1">${I("focus")}</button>` +
                `<button type="button" data-cmd="clutter.set" data-arg="quiet" data-tip="Quiet: other photos small  2">${I("quiet")}</button>` +
                `<button type="button" data-cmd="clutter.set" data-arg="explore" data-tip="Explore: everything  3">${I("explore")}</button>` +
              "</div>" +
              `<button type="button" class="mo-mbtn" data-cmd="locate.fly" data-tip="Fly to the selected photo  F">${I("locate")}</button>` +
              `<button type="button" class="mo-mbtn" id="mo-layers-btn" data-pop="pop-layers" data-tip="Layers, basemap, filters">${I("layers")}<i class="mo-dot"></i></button>` +
            "</div>" +
            '<div id="pop-layers" class="pop mapset"></div>' +
          "</div>" +
        "</div>" +
      "</main>" +
      '<aside id="mo-insp" class="mo-dock" aria-label="Inspector">' +
        `<div class="mo-dhead"><b>Photo</b><i class="mo-grow"></i><button type="button" class="mo-hbtn" data-cmd="mo.insp" title="Close the inspector (K)">${I("collapseR")}</button></div>` +
      "</aside>" +
    "</div>";
  }

  // ---- Command palette ---------------------------------------------------------------------------
  let pal = null, palItems = [], palAt = 0;
  function palEntries() {
    const out = [];
    const cmds = LOS.ui.commands();
    for (const name of Object.keys(cmds)) {
      const c = cmds[name];
      if (!c.label || name === "clutter.set" || name === "design.set" || name === "mo.palette") continue;
      out.push({ name, label: c.label, key: c.key || "", group: c.group || "" });
    }
    for (const d of LOS.ui.DESIGNS) out.push({ name: "design.set", arg: d.id, label: `Design: ${d.label}`, key: "", group: "Settings" });
    return out;
  }
  function palRender() {
    const q = pal.querySelector("input").value.trim().toLowerCase().split(/\s+/).filter(Boolean);
    palItems = palEntries().filter((e) => q.every((w) => (`${e.label} ${e.group} ${e.key}`).toLowerCase().includes(w)));
    palAt = U.clamp(palAt, 0, Math.max(0, palItems.length - 1));
    pal.querySelector(".mo-plist").innerHTML = palItems.length
      ? palItems.map((e, i) => `<button type="button" class="mo-pi${i === palAt ? " at" : ""}" data-i="${i}"><i>${U.escapeHtml(e.group)}</i><span>${U.escapeHtml(e.label)}</span>${e.key ? `<kbd>${U.escapeHtml(e.key)}</kbd>` : ""}</button>`).join("")
      : '<div class="mo-pnone">Nothing matches</div>';
    const at = pal.querySelector(".mo-pi.at");
    if (at) at.scrollIntoView({ block: "nearest" });
  }
  function palOpen() {
    if (!pal) return;
    LOS.ui.closePops();
    pal.classList.add("show");
    const inp = pal.querySelector("input");
    inp.value = "";
    palAt = 0;
    palRender();
    inp.focus();
  }
  function palClose() { if (pal && pal.classList.contains("show")) { pal.classList.remove("show"); pal.querySelector("input").blur(); return true; } return false; }
  function palRun(i) {
    const e = palItems[i];
    palClose();
    if (e) LOS.ui.run(e.name, e.arg);
  }

  // ---- Mount ----------------------------------------------------------------------------------------
  /** On a phone: the shared phone layout (js/phone.js), the Modern way:
      gestures first. Hold on the map and swipe to place, a joystick and a
      zoom bar under the thumbs, and as few buttons as possible. */
  function mountPhone(ctx) {
    LOS.phone.mount(ctx, {
      id: "modern",
      tabLabels: false,
      defaults: { cross: false, hold: true, joy: true, zoombar: true },
    });
  }

  function mount(ctx) {
    if (LOS.ui.isPhone()) { mountPhone(ctx); return; }
    const body = document.body;
    const S = LOS.panel.sections;
    const map = LOS.mapView.map;
    moveTool = LOS.edit.isActive();
    autoEdit = false;

    // Commands of this design (they stay registered; harmless elsewhere).
    LOS.ui.cmd("mo.move", { label: "Tool: move points (drag camera and subject dots)", key: "M", group: "Tools", run: () => LOS.edit.toggleEditMode(), active: () => LOS.edit.isActive() && !LOS.edit.isPlacing() });
    LOS.ui.cmd("mo.queue", { label: "Panel: queue (photo list)", key: "L", group: "Panels", run: () => toggleQueue(), active: () => st().queue !== false });
    LOS.ui.cmd("mo.insp", { label: "Panel: inspector (selected photo)", key: "K", group: "Panels", run: () => toggleInsp(undefined, true), active: () => st().insp !== false });
    LOS.ui.cmd("mo.palette", { label: "Command palette", key: "⌘K", group: "About", run: palOpen });

    app = ctx.add(body, ctx.el(appHtml()), body.firstChild);
    ctx.cleanup(() => { app = null; document.documentElement.style.removeProperty("--mo-left"); });

    // The map becomes one cell of the workbench.
    const stage = app.querySelector("#mo-stage");
    ctx.move($("map"), stage, stage.firstChild);

    // ---- Queue: the photo list, re-ordered through CSS, plus an empty state --------------
    const queue = app.querySelector("#mo-queue");
    const tray = $("tray");
    ctx.move(tray, queue);
    const thb = tray.querySelector(".thbtns");
    ctx.add(thb, ctx.el(`<button type="button" class="mo-hbtn" data-cmd="list.clear" title="Empty the queue">${I("trash")}</button>`));
    ctx.add(thb, ctx.el(`<button type="button" class="mo-hbtn" data-cmd="mo.queue" title="Close the queue; the photos stay (L)">${I("collapse")}</button>`));
    ctx.add(tray, ctx.el(
      '<div class="mo-empty"><b>The queue is empty</b>' +
        "<span>Put the photos you want to work on here. Then <kbd>Q</kbd> and <kbd>E</kbd> place camera and subject, <kbd>N</kbd> goes to the next one that needs work.</span>" +
        `<button type="button" class="mo-big" data-cmd="select.area">${I("area")} Select an area on the map <kbd>R</kbd></button>` +
        `<button type="button" class="mo-big" data-cmd="lists.open">${I("star")} Open a saved list</button>` +
        "<span>…or search a category below.</span></div>"), $("tray-cats"));
    ctx.attr($("cat-search"), "placeholder", "Add photos from a category…");
    // This design's icons on the shared buttons (put back on unmount).
    const glyph = (el, name) => {
      if (!el) return;
      const old = el.innerHTML;
      el.innerHTML = I(name);
      ctx.cleanup(() => { el.innerHTML = old; });
    };
    glyph($("tray-locate"), "locate"); glyph($("tray-gallery"), "gallery"); glyph($("tray-hidden-btn"), "eye");
    glyph($("edit-undo"), "undo"); glyph($("edit-redo"), "redo"); glyph($("edit-list-btn"), "list");
    glyph($("auth-btn"), "user"); glyph($("modal-close"), "close");

    // ---- Top bar ------------------------------------------------------------------------------------
    const topRight = app.querySelector(".mo-right");
    ctx.move(LOS.mapView.geocoderEl, app.querySelector(".mo-search"));
    ctx.move($("status"), app.querySelector(".mo-status"));
    ctx.move($("game-chip"), topRight);
    ctx.move($("editbar"), topRight);
    ctx.move($("pop-game"), topRight);
    ctx.move($("editlist"), topRight);
    ctx.move($("savefail"), topRight);
    const opts = $("editlist-opts");
    ctx.move(document.querySelector("#editbar label.show-edits"), opts);
    ctx.move($("autosave"), opts);
    ctx.move($("ver-notice"), app.querySelector(".mo-notes"));
    ctx.move($("ver-badge"), app.querySelector(".mo-ver"));

    // ---- Map controls ---------------------------------------------------------------------------------
    const mapctl = app.querySelector("#mo-mapctl");
    ctx.move(LOS.mapView.navEl, mapctl.querySelector(".mo-nav"));
    const popL = mapctl.querySelector("#pop-layers");
    ctx.move(S.basemap, popL);
    ctx.move(S.layers, popL);
    ctx.move(S.filters, popL);
    ctx.move(S.selection, popL);
    const lbtn = mapctl.querySelector("#mo-layers-btn");
    const dot = (on) => lbtn.classList.toggle("on", !!on);
    dot(LOS.panel.filtersActive());
    ctx.bus("filters:changed", dot);
    ctx.move($("preview"), stage);

    // ---- Inspector ---------------------------------------------------------------------------------------
    ctx.move(LOS.inspector.el(), app.querySelector("#mo-insp"));

    // ---- Tools are modes -----------------------------------------------------------------------------------
    const hint = app.querySelector("#mo-hint");
    function showHint() {
      let html = "";
      const pk = LOS.edit.placingKind();
      if (pk) html = `<span class="mo-hi ${pk === "camera" ? "cam" : "obj"}">${I(pk === "camera" ? "camera" : "subject")}</span><b>${pk === "camera" ? "Camera" : "Subject"}</b> click the map to place it`;
      else if (LOS.select.isActive()) html = `<span class="mo-hi">${I("area")}</span><b>Area</b> click to add points · double-click to finish`;
      else if (LOS.edit.isActive()) html = `<span class="mo-hi edit">${I("move")}</span><b>Move points</b> drag a camera or subject dot`;
      hint.innerHTML = html ? `${html}<button type="button" data-cmd="tool.browse" title="Back to Browse (Esc or V)">Esc</button>` : "";
      hint.classList.toggle("show", !!html);
    }
    ctx.bus("edit:mode", (on) => {
      // Edit mode switched on by a placement is not the Move tool: decide
      // once the call that caused it has finished.
      if (!on) { moveTool = false; autoEdit = false; showHint(); return; }
      Promise.resolve().then(() => {
        if (LOS.edit.isPlacing() && !moveTool) autoEdit = true; else moveTool = true;
        showHint();
      });
    });
    ctx.bus("placing", (p) => {
      showHint();
      if (p.on || !autoEdit) return;
      // Fall back to the tool before (Browse): the placement is done.
      setTimeout(() => {
        if (LOS.edit.isPlacing()) return; // Q then E: still placing
        if (autoEdit && !moveTool && LOS.edit.isActive()) {
          const msg = $("status-text").textContent;
          LOS.edit.toggleEditMode();
          LOS.status.set(msg, false);
        }
        autoEdit = false;
        showHint();
      }, 30);
    });
    ctx.bus("select:mode", showHint);
    showHint();

    // A click selects; a double-click opens the photo big.
    const onDbl = (e) => {
      if (LOS.select.isActive() || LOS.edit.isPlacing()) return;
      const f = LOS.mapView.topFeatureAt(e.point);
      const rec = f && LOS.store.get(f.properties.url);
      if (!rec || !rec.cam || !rec.obj) return; // a single dot: double-click adds the missing one
      e.preventDefault();
      LOS.viewer.openModal({ url: rec.url, title: rec.title });
    };
    map.on("dblclick", onDbl);
    ctx.cleanup(() => map.off("dblclick", onDbl));

    // Selecting a photo opens the inspector, unless you closed it yourself.
    ctx.bus("select:changed", (url) => { if (url && st().insp === false && st().inspUser !== false) toggleInsp(true); });
    // A filled queue shows itself.
    ctx.bus("tray:filled", () => { if (st().queue === false) toggleQueue(true); });

    const refresh = () => {
      if (!app) return;
      app.classList.toggle("q-empty", !LOS.tray.isOpen() || !LOS.tray.progress().total && !LOS.tray.visibleUrls().length);
      const so = app.querySelector(".mo-signout");
      if (so) so.style.display = LOS.save.hasToken() && !LOS.auth.isOverride() ? "" : "none";
    };
    ctx.bus("ui:sync", refresh);

    // ---- Command palette ---------------------------------------------------------------------------------
    pal = ctx.add(body, ctx.el(
      '<div id="mo-pal"><div class="mo-pbox"><div class="mo-pin">' + I("search") +
      '<input type="text" placeholder="Type a command…  (↑ ↓ Enter)" autocomplete="off" spellcheck="false" aria-label="Command"></div>' +
      '<div class="mo-plist"></div></div></div>'));
    ctx.cleanup(() => { pal = null; });
    ctx.on(pal, "mousedown", (e) => { if (e.target === pal) palClose(); });
    ctx.on(pal, "click", (e) => { const b = e.target.closest(".mo-pi"); if (b) palRun(+b.getAttribute("data-i")); });
    ctx.on(pal.querySelector("input"), "input", () => { palAt = 0; palRender(); });
    ctx.on(pal.querySelector("input"), "keydown", (e) => {
      if (e.key === "Escape") { e.preventDefault(); e.stopPropagation(); palClose(); }
      else if (e.key === "ArrowDown") { e.preventDefault(); palAt = Math.min(palItems.length - 1, palAt + 1); palRender(); }
      else if (e.key === "ArrowUp") { e.preventDefault(); palAt = Math.max(0, palAt - 1); palRender(); }
      else if (e.key === "Enter") { e.preventDefault(); palRun(palAt); }
    });

    ctx.on(window, "resize", U.debounce(applyDocks, 150));
    applyDocks();
    refresh();
  }

  LOS.ui.register("modern", {
    summary: "A workbench: tools on the left rail, the queue beside it, the selected photo on the right; the map in the middle is never covered. A click selects a photo, Space or a double-click opens it big.",
    mount,
    icons,
    noPinnedPreview: true,
    insets() { return { top: 52, right: 60, bottom: 40, left: 16 }; },
    policy: {
      photoClick(p) { LOS.tray.selectPhoto(p.url, { preview: true, scroll: true }); },
      escList() { return false; }, // the queue stays
      key(e) {
        const k = e.key;
        if (k === "Escape") return palClose();
        if (k === "v" || k === "V") { LOS.ui.run("tool.browse"); return true; }
        if (k === "m" || k === "M") { LOS.ui.run("mo.move"); return true; }
        if (k === "r" || k === "R") { LOS.ui.run("select.area"); return true; }
        if (k === "l" || k === "L") { LOS.ui.run("mo.queue"); return true; }
        if (k === "k" || k === "K") { LOS.ui.run("mo.insp"); return true; }
        if (k === "/") { palOpen(); return true; }
        return false;
      },
      keyMeta(e) {
        if (e.key === "k" || e.key === "K") { palOpen(); return true; }
        return false;
      },
    },
    keys: [
      ["Tools", [
        ["V", "Browse: look around; no point can be moved by accident."],
        ["M", "Move points: drag camera and subject dots (same as ⇧E)."],
        ["R", "Area: select photos by drawing an area."],
      ]],
      ["Panels", [
        ["L", "Queue (the photo list) open / closed. The photos stay."],
        ["K", "Inspector (the selected photo) open / closed."],
        ["⌘K", "Command palette: type to run anything; it shows the key too. Also the / key."],
      ]],
    ],
    introPhone: [
      ["Modern, on a phone",
        "The photo you work on is on top, the map below. This design works with gestures: few buttons, fast once you know them."],
      ["Hold, then swipe",
        "Press and hold the spot on the map. A pin appears: swipe <b>left</b> and it becomes the <b>camera</b>, <b>right</b> and it becomes the <b>subject</b>. Let go in the middle to cancel."],
      ["Joystick and zoom bar",
        "Drag the round pad to move the map; tap it to zoom in a step (the fourth tap zooms back out). Slide the bar on the right edge to zoom freely."],
      ["Photos and the rest",
        "Swipe the photo for the next one. The tabs: map, photo, list, gallery, more. Under <b>More</b> you can switch on a crosshair with two buttons instead."],
    ],
    intro: [
      ["A workbench",
        "Tools on the <b>left rail</b>, your photo <b>queue</b> next to it, the selected photo in the <b>inspector</b> on the right. Panels sit beside the map, never on it."],
      ["A click selects",
        "Click a photo on the map or in the queue: it shows in the inspector and the map stays where it is. <kbd>Space</kbd> or a double-click opens it big."],
      ["Place, place, next",
        "<kbd>Q</kbd> then a click on the map places the <b>camera</b>, <kbd>E</kbd> the <b>subject</b>. <kbd>N</kbd> jumps to the next photo that still needs work; the bar on top of the queue shows how far you are."],
      ["Everything has a key",
        "<kbd>⌘K</kbd> or <kbd>/</kbd> opens the command palette: type what you want, it shows the key as well. <kbd>?</kbd> lists every key. The menu at the bottom of the rail has settings and the other designs."],
    ],
  });
})();
