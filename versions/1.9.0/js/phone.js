/* Line of Sight tool — phone: the layout every design uses on a phone.

   On a phone the job is smaller: fix a handful of photos with one thumb. So
   there are SCREENS instead of panels, with a tab bar in the thumb zone:

     Edit     the selected photo on top (you look at it), the map below (you
              touch it)
     Photo    the photo large (pinch to zoom) with its two locations
     List     the photos you work on, minimal; "needs work" only by default
     Gallery  related photos to add
     More     find a place, add photos, map settings, edits, touch controls,
              settings, design, help

   Four ways to work the map, all here in every design; each design switches
   on the ones that fit it (More → Touch controls changes that):

     cross    a cross stays in the middle of the map; "Camera here" and
              "Subject here" place the point under it
     hold     press and hold on the map, swipe left = camera, right = subject
     joy      a joystick: drag pans (with a maximum speed), tap zooms in steps
     zoombar  a zoom bar along the right edge

   A design mounts this with LOS.phone.mount(ctx, options) instead of its
   desktop layout when LOS.ui.isPhone(). Its style sheet gives the shell its
   look; css/phone.css holds the structure. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;
  const $ = (id) => document.getElementById(id);

  const WAYS = [
    ["cross", "Crosshair and buttons", "A cross in the middle of the map; two buttons place the camera or the subject under it."],
    ["hold", "Hold and swipe", "Press and hold on the map, then swipe left for the camera or right for the subject."],
    ["joy", "Joystick", "Drag it to pan the map; tap it to zoom in a step (the fourth tap zooms back out)."],
    ["zoombar", "Zoom bar", "Slide a thumb along the right edge to zoom."],
  ];
  const LEVELS = ["focus", "quiet", "explore"];
  const LEVEL_LABEL = { focus: "Focus", quiet: "Quiet", explore: "Explore" };

  let app = null, opts = null, screen = "edit", prevScreen = "edit", shownUrl = null, imgToken = 0;

  // ---- The four ways, per design ---------------------------------------------------------
  function ways() {
    if (!opts) return {};
    return Object.assign({}, opts.defaults, (LOS.prefs.get("phone") || {})[opts.id] || {});
  }
  function setWay(name, on) {
    const cur = (LOS.prefs.get("phone") || {})[opts.id] || {};
    LOS.prefs.merge("phone", { [opts.id]: Object.assign({}, cur, { [name]: !!on }) });
    applyWays();
  }
  function applyWays() {
    if (!app) return;
    const w = ways();
    WAYS.forEach(([k]) => app.classList.toggle(`w-${k}`, !!w[k]));
    layout();
    LOS.ui.sync();
  }

  // ---- Markup ------------------------------------------------------------------------------
  function defaultButton(label, o = {}) {
    return `<button type="button" class="ph-b ${o.cls || ""}"${o.cmd ? ` data-cmd="${o.cmd}"` : ""}${o.arg ? ` data-arg="${o.arg}"` : ""}` +
      `${o.title ? ` title="${o.title}"` : ""}${o.attrs ? ` ${o.attrs}` : ""}>` +
      `${o.icon ? LOS.ui.icon(o.icon) : ""}${label ? `<span class="ph-l">${label}</span>` : ""}</button>`;
  }

  function shellHtml(B) {
    const I = LOS.ui.icon;
    const tab = (id, icon, label) =>
      `<button type="button" class="ph-tab" data-cmd="ph.screen" data-arg="${id}" aria-label="${label}">${I(icon)}<span>${label}</span>` +
      `${id === "list" ? '<i class="ph-badge" id="ph-todo-n"></i>' : ""}</button>`;
    const sw = (attrs, label, desc) =>
      `<label class="ph-row"><span class="ph-rt"><b>${label}</b>${desc ? `<i>${desc}</i>` : ""}</span><input type="checkbox" class="ph-sw" ${attrs}></label>`;
    const P = opts.placeLabels || ["Camera here", "Subject here"];
    return `<div id="ph-app" class="ph ph-${opts.id}${opts.sheet ? " ph-sheet" : ""}${opts.tabLabels === false ? " ph-nolabels" : ""}" data-screen="edit">` +
      (opts.head ? `<header id="ph-head"><b>${opts.head}</b><span class="ph-headslot"></span></header>` : "") +
      '<div id="ph-edit">' +
        '<div id="ph-strip">' +
          '<button type="button" class="ph-photo" data-cmd="ph.screen" data-arg="photo" title="Open the photo"><img id="ph-img" alt="" decoding="async" draggable="false"></button>' +
          '<div class="ph-info"><b class="ph-title"></b><span class="ph-sub"><span class="ph-pos"></span><span class="ph-sts"></span></span></div>' +
          `<button type="button" class="ph-nav prev" data-cmd="nav.prev" aria-label="Previous photo">${I("prev")}</button>` +
          `<button type="button" class="ph-nav next" data-cmd="nav.next" aria-label="Next photo">${I("next")}</button>` +
          '<div class="ph-none"><b>No photo selected</b><span>Tap a photo on the map or in your list. In the Focus level the map shows only the photo you work on.</span>' +
            `<div class="ph-nb">${B("Add photos", { cmd: "ph.screen", arg: "list", icon: "plus" })}${B("Show photos", { cmd: "clutter.set", arg: "explore", icon: "explore" })}</div></div>` +
        "</div>" +
        '<div id="ph-map">' +
          '<div id="ph-cross" aria-hidden="true"><i></i></div>' +
          '<div id="ph-status"></div>' +
          `<button type="button" id="ph-level" data-cmd="ph.level" title="How much the map shows: Focus, Quiet, Explore"></button>` +
          `<button type="button" id="ph-fly" data-cmd="locate.fly" title="Show the selected photo on the map">${I("locate")}</button>` +
          '<div id="ph-navslot"></div>' +
          '<div id="ph-zoom" title="Slide to zoom"><b>+</b><i></i><b>−</b></div>' +
          '<div id="ph-joy" title="Drag to pan, tap to zoom"><i></i><em><u></u><u></u><u></u></em></div>' +
          '<div id="ph-tip">Hold on the map, then swipe: ‹ camera · subject ›</div>' +
          '<div id="ph-hold" aria-hidden="true"><span class="l">' + I("camera") + '<b>Camera</b></span><i class="pin"></i><span class="r">' + I("subject") + "<b>Subject</b></span></div>" +
        "</div>" +
        '<div id="ph-act">' +
          B(opts.actLabels ? "Undo" : "", { cmd: "edit.undo", icon: "undo", cls: "ph-undo", title: "Undo the last change" }) +
          B(P[0], { cmd: "ph.place", arg: "camera", icon: "camera", cls: "ph-place cam", title: "Place the camera of this photo under the cross" }) +
          B(P[1], { cmd: "ph.place", arg: "object", icon: "subject", cls: "ph-place obj", title: "Place the subject of this photo under the cross" }) +
          B(opts.saveLabel || "Save", { cmd: "save", icon: "save", cls: "ph-save", title: "Save your changes to Wikimedia Commons", attrs: 'id="ph-save"' }) +
        "</div>" +
        // A running tool: its instruction and buttons take the place of the action row, in the thumb zone.
        '<div id="ph-banner"></div>' +
      "</div>" +
      '<section id="ph-s-photo" class="ph-screen" aria-label="Photo"></section>' +
      '<section id="ph-s-list" class="ph-screen" aria-label="List"><div class="ph-grip" data-cmd="ph.screen" data-arg="edit"></div></section>' +
      '<section id="ph-s-more" class="ph-screen" aria-label="More">' +
        '<div class="ph-mhead"><b>Line of Sight tool</b><span class="ph-verslot"></span><span class="ph-chipslot"></span></div>' +
        '<div class="ph-noticeslot"></div>' +
        '<div class="ph-sec"><h3>Find a place</h3><div class="ph-search"></div></div>' +
        '<div class="ph-sec"><h3>Add photos</h3><div class="ph-btnrow">' +
          B("Select an area", { cmd: "select.area", icon: "area" }) + B("Saved lists", { cmd: "lists.open", icon: "star" }) +
          '</div><p class="ph-note">Or search a category at the top of the List screen.</p>' +
          `<div class="ph-btnrow ph-clear">${B("Empty the list", { cmd: "list.clear", icon: "close" })}</div></div>` +
        '<div class="ph-sec"><h3>Map</h3>' +
          '<div class="ph-seg" role="group" aria-label="How much the map shows">' +
            LEVELS.map((l) => `<button type="button" data-cmd="clutter.set" data-arg="${l}">${I(l)}<span>${LEVEL_LABEL[l]}</span></button>`).join("") + "</div>" +
          '<p class="ph-note">Focus: only the photo you work on. Quiet: the others small and faint. Explore: everything.</p>' +
          sw('data-pref="quietInteractive"', "Other photos react in Quiet", "") +
          '<details class="ph-det"><summary>Basemap and layers</summary><div id="ph-mapset"></div></details>' +
          '<details class="ph-det"><summary>Filters</summary><div id="ph-filters"></div></details>' +
        "</div>" +
        `<div class="ph-sec" id="ph-edits"><h3>${opts.editsTitle || "Edits"}</h3></div>` +
        '<div class="ph-sec"><h3>Touch controls</h3>' +
          WAYS.map(([k, label, desc]) => sw(`data-way="${k}"`, label, desc)).join("") + "</div>" +
        '<div class="ph-sec"><h3>Settings</h3>' +
          sw('data-pref="game"', "Animations, progress and rewards", "") +
          sw('data-pref="autoNext"', "Next photo once one is complete", "") +
          sw('data-pref="follow"', "Map follows the selected photo", "") +
          (opts.moreSettings || "") +
          '<div class="ph-row" id="ph-account"></div>' +
        "</div>" +
        '<div class="ph-sec"><h3>Design</h3>' + LOS.ui.designSwitchHtml() + "</div>" +
        '<div class="ph-sec ph-links">' +
          B("How it works", { cmd: "help.intro", icon: "help" }) + B("Keys", { cmd: "help.keys", icon: "keys" }) +
          B("What's new", { cmd: "versions.open", icon: "star" }) + B("Wishes", { cmd: "tickets.open", icon: "wish" }) +
        "</div>" +
      "</section>" +
      '<nav id="ph-tabs" aria-label="Screens">' +
        tab("edit", "edit", "Edit") + tab("photo", "eye", "Photo") + tab("list", "list", "List") +
        tab("gallery", "gallery", "Gallery") + tab("more", "more", "More") +
      "</nav>" +
    "</div>";
  }

  // ---- Screens -------------------------------------------------------------------------------
  function show(name) {
    if (!app) return;
    if (name === "gallery") {
      if (!LOS.tray.getSelectedUrl()) { LOS.ui.toast("Select a photo first: its related photos show here"); return; }
      if (!LOS.gallery.isOpen()) LOS.ui.run("gallery.related");
      if (!LOS.gallery.isOpen()) return;
    } else if (LOS.gallery.isOpen() && !LOS.gallery.isParked()) {
      LOS.gallery.close();
    }
    if (name !== screen && screen !== "gallery") prevScreen = screen;
    screen = name;
    markScreen();
    if (name === "photo") LOS.inspector.render();
    if (name === "more") renderAccount();
    if (name === "edit" || (opts.sheet && name === "list")) setTimeout(() => { layout(); LOS.mapView.map?.resize(); }, 0);
    LOS.ui.sync();
  }

  /** The screen in view, on the layout and on <html> (things outside the layout,
      such as the edge pill of the selected photo, follow it). */
  function markScreen() {
    app.setAttribute("data-screen", screen);
    document.documentElement.setAttribute("data-ph-screen", screen);
  }

  // ---- The Edit screen -----------------------------------------------------------------------
  /** Where the cross points, as a map position. */
  function crossPoint() {
    const c = app.querySelector("#ph-cross").getBoundingClientRect();
    const m = $("map").getBoundingClientRect();
    // The cross is not drawn (its control is off): where it would be.
    if (!c.width) return [m.width / 2, band.top + (m.height - band.top - band.cross) / 2];
    return [c.left + c.width / 2 - m.left, c.top + c.height / 2 - m.top];
  }
  const crossLngLat = () => LOS.mapView.map.unproject(crossPoint());

  function placeAtCross(kind) {
    if (!app) return;
    if (!LOS.tray.getSelectedUrl()) { LOS.ui.toast("Select a photo first: tap one on the map or in the list"); return; }
    placeNow(kind, crossLngLat());
  }

  /** Place in one go. Placing switches edit mode on (points can then be dragged
      with a mouse); on a phone that should not stay on behind your back, so it
      goes off again unless you had switched it on yourself. */
  function placeNow(kind, lngLat) {
    const was = LOS.edit.isActive();
    const ok = LOS.edit.placeSelectedAt(kind, lngLat);
    if (!was) quietEditOff();
    return ok;
  }
  function quietEditOff() {
    if (!LOS.edit.isActive() || LOS.edit.isPlacing()) return;
    const msg = $("status-text").textContent;
    LOS.edit.toggleEditMode();
    LOS.status.set(msg, false);
  }

  /** The map may lie under the photo and the buttons (Classic): the cross sits
      in the middle of what is left, and the map module gets the same insets. */
  let band = { top: 0, bottom: 0, cross: 0 };
  function layout() {
    if (!app) return;
    const m = app.querySelector("#ph-map").getBoundingClientRect();
    if (!m.height) return;
    const under = (el) => {
      if (!el) return null;
      const r = el.getBoundingClientRect();
      const over = Math.min(r.right, m.right) - Math.max(r.left, m.left);
      return r.height && r.bottom > m.top && r.top < m.bottom && over > m.width * 0.5 ? r : null;
    };
    const s = under(app.querySelector("#ph-strip")), a = under(app.querySelector("#ph-act")), b = under(app.querySelector("#ph-banner"));
    const actB = Math.max(0, a ? Math.round(m.bottom - a.top) : 0);
    band = {
      top: s ? Math.max(0, Math.round(s.bottom - m.top)) : 0,
      // The controls keep clear of the tool banner too; the cross does not move
      // when a tool starts or stops, so it only counts the action row.
      bottom: Math.max(actB, b ? Math.round(m.bottom - b.top) : 0),
      cross: actB,
    };
    app.style.setProperty("--ph-band-top", `${band.top}px`);
    app.style.setProperty("--ph-band-bottom", `${band.bottom}px`);
    app.style.setProperty("--ph-cross-bottom", `${band.cross}px`);
  }

  function renderStrip() {
    if (!app) return;
    const strip = app.querySelector("#ph-strip");
    const url = LOS.tray.getSelectedUrl();
    const rec = url && LOS.store.get(url);
    strip.classList.toggle("none", !rec);
    app.classList.toggle("ph-nosel", !rec);
    if (!rec) { shownUrl = null; return; }
    strip.querySelector(".ph-title").textContent = U.prettyTitle(rec.title);
    const list = LOS.tray.visibleUrls(), at = list.indexOf(url);
    strip.querySelector(".ph-pos").textContent = at >= 0 ? `${at + 1} / ${list.length}` : "";
    const st = (kind) => {
      const cam = kind === "camera";
      const pos = cam ? rec.cam : rec.obj;
      const edited = !!pos && LOS.store.posChanged(pos, cam ? rec.origCam : rec.origObj);
      const state = !pos ? "miss" : edited ? "edited" : "has";
      return `<span class="ph-st ${cam ? "cam" : "obj"} ${state}">${LOS.ui.icon(cam ? "camera" : "subject")}` +
        `<b>${!pos ? "missing" : edited ? "moved" : "set"}</b></span>`;
    };
    strip.querySelector(".ph-sts").innerHTML = st("camera") + st("object");
    if (shownUrl !== url) {
      shownUrl = url;
      const t = ++imgToken, img = strip.querySelector("#ph-img"), im = LOS.images;
      img.classList.remove("loaded");
      img.alt = U.prettyTitle(rec.title);
      img.onload = () => { if (t === imgToken) img.classList.add("loaded"); };
      const src = im.thumbUrl(rec.title, LOS.config.THUMB_W.preview);
      im.loadImage(src).then((s) => { if (t === imgToken) img.src = s; }).catch(() => { if (t === imgToken) img.src = src; });
    }
  }

  function renderLevel() {
    if (!app) return;
    const lvl = LOS.prefs.get("clutter") || "explore";
    app.querySelector("#ph-level").innerHTML = `${LOS.ui.icon(lvl)}<span>${LEVEL_LABEL[lvl] || lvl}</span>`;
  }

  function renderBanner(B) {
    if (!app) return;
    const el = app.querySelector("#ph-banner");
    const pk = LOS.edit.placingKind();
    let html = "";
    if (pk) {
      html = `<span class="ph-bt"><b>${pk === "camera" ? "Camera" : "Subject"} location.</b> Move the map until the cross is on the spot, or tap the spot.</span>` +
        `<span class="ph-bb">${B("Place here", { cmd: "ph.here", cls: "go", icon: "check" })}${B("Cancel", { cmd: "tool.browse" })}</span>`;
    } else if (LOS.select.isActive()) {
      const n = LOS.select.pointCount();
      html = `<span class="ph-bt"><b>Select an area.</b> Tap its corners on the map, or put the cross on a corner and add it. ${n ? `${n} so far.` : ""}</span>` +
        `<span class="ph-bb">${B("Add corner", { cmd: "ph.area.add", icon: "plus" })}${B("Finish", { cmd: "ph.area.done", cls: "go", icon: "check" })}${B("Cancel", { cmd: "tool.browse" })}</span>`;
    }
    el.innerHTML = html;
    app.classList.toggle("ph-tool", !!html);
    app.classList.toggle("ph-placing", !!pk);
    layout();
    if (html && screen !== "edit") show("edit");
    LOS.ui.sync();
  }

  /** Wikimedia account: who is signed in, with the way in or out. */
  let buttonFn = null, accountShown = null;
  function renderAccount() {
    if (!app) return;
    const el = app.querySelector("#ph-account");
    if (!el) return;
    const B = buttonFn;
    const inn = LOS.auth.hasSession();
    accountShown = inn;
    const name = LOS.auth.username();
    el.innerHTML = inn
      ? `<span class="ph-rt"><b>Signed in${name ? ` as ${U.escapeHtml(name)}` : ""}</b><i>Your edits are saved to Wikimedia Commons under this account.</i></span>${B("Sign out", { cmd: "auth.signout" })}`
      : `<span class="ph-rt"><b>Not signed in</b><i>Saving needs a Wikimedia account. You are also asked when you save.</i></span>${B("Sign in", { cmd: "ph.signin", icon: "user" })}`;
  }

  function renderCounts() {
    if (!app) return;
    const dirty = LOS.store.dirtyRecs().length;
    const save = app.querySelector("#ph-save");
    save.classList.toggle("has", dirty > 0);
    save.disabled = dirty === 0; // nothing to save: not a button to press
    save.setAttribute("data-n", dirty ? String(dirty) : "");
    const p = LOS.tray.progress();
    const todo = p ? p.todo : 0;
    const n = app.querySelector("#ph-todo-n");
    n.textContent = todo ? String(todo) : "";
    app.classList.toggle("ph-nolist", !(p && p.total));
  }

  // ---- Mount -----------------------------------------------------------------------------------
  function mount(ctx, o) {
    opts = Object.assign({ defaults: { cross: true, hold: false, joy: false, zoombar: true } }, o);
    const B = opts.button || defaultButton;
    buttonFn = B;
    const S = LOS.panel.sections, map = LOS.mapView.map;
    screen = "edit"; prevScreen = "edit"; shownUrl = null;
    app = ctx.add(document.body, ctx.el(shellHtml(B)));
    const q = (s) => app.querySelector(s);
    ctx.cleanup(() => { app = null; opts = null; });

    // Phones start in the Focus level, once: the map is small.
    const ph = LOS.prefs.get("phone") || {};
    if (!ph.init) {
      LOS.prefs.merge("phone", { init: true });
      if (LOS.prefs.get("clutter") !== "focus") LOS.ui.run("clutter.set", "focus");
    }

    // ---- Edit: the map with its controls ---------------------------------------------------
    const mapBox = q("#ph-map");
    ctx.move($("map"), mapBox, mapBox.firstChild);
    ctx.move($("status"), q("#ph-status"));
    ctx.move(LOS.mapView.navEl, q("#ph-navslot"));
    ctx.cleanup(LOS.touch.joystick(q("#ph-joy"), map));
    ctx.cleanup(LOS.touch.zoomBar(q("#ph-zoom"), map));

    const hold = q("#ph-hold");
    ctx.cleanup(LOS.touch.holdSwipe($("map"), map, {
      begin(p) {
        if (!ways().hold || LOS.select.isActive() || screen !== "edit") return false;
        if (!LOS.tray.getSelectedUrl()) { LOS.ui.toast("Select a photo first: tap one on the map or in the list"); return false; }
        hold.style.left = `${p.x}px`; hold.style.top = `${p.y}px`;
        hold.className = "show";
        return true;
      },
      move(side) { hold.className = `show${side ? ` ${side}` : ""}`; },
      end(side, p) {
        if (!side) { hold.className = ""; LOS.status.set("Released in the middle: nothing placed", false); return; }
        const kind = side === "left" ? "camera" : "object";
        placeNow(kind, map.unproject([p.x, p.y]));
        // The gesture confirms itself, whatever the animation setting.
        hold.className = `show done ${side}`;
        setTimeout(() => { if (hold.className.includes("done")) hold.className = ""; }, 700);
      },
      cancel() { hold.className = ""; },
    }));

    // The photo: swipe for the next or previous one.
    const img = q("#ph-img");
    ctx.cleanup(LOS.touch.swipe(q("#ph-strip"), {
      left: () => LOS.ui.run("nav.next"),
      right: () => LOS.ui.run("nav.prev"),
      drag(dx) { img.style.transform = dx ? `translateX(${Math.round(dx * 0.7)}px)` : ""; },
    }));

    // ---- Photo: the inspector, with pinch to zoom ------------------------------------------
    const insp = LOS.inspector.el();
    ctx.move(insp, q("#ph-s-photo"));
    const wrap = insp.querySelector(".insp-photo"), big = insp.querySelector("#insp-img");
    const pinch = LOS.touch.pinch(wrap, big);
    ctx.cleanup(pinch);
    ctx.bus("select:changed", () => pinch.reset());

    // ---- List: the photo list, minimal -----------------------------------------------------
    const tray = $("tray");
    ctx.move(tray, q("#ph-s-list"));
    ctx.add(tray, ctx.el(
      '<div class="ph-listbar">' +
        '<label class="ph-chip"><input type="checkbox" id="ph-todo"><span>Needs work only</span></label>' +
        B("Area", { cmd: "select.area", icon: "area", title: "Select photos in an area on the map" }) +
        B("Saved", { cmd: "lists.open", icon: "star", title: "Saved photo lists" }) +
        B("", { cmd: "ph.listopts", icon: "filter", cls: "ph-opts", title: "More for this list: filters, hide a photo, save the list, open it in the Locator Tool", attrs: 'aria-label="List options"' }) +
      "</div>"), $("tray-items"));
    const todo = q("#ph-todo");
    todo.checked = ph.todo !== false;
    LOS.tray.setTodoOnly(todo.checked);
    ctx.on(todo, "change", () => { LOS.prefs.merge("phone", { todo: todo.checked }); LOS.tray.setTodoOnly(todo.checked); });
    ctx.cleanup(() => LOS.tray.setTodoOnly(false));
    // A tap on a row picks the photo and goes back to the map (the two
    // location badges start placing, as everywhere).
    ctx.on($("tray-items"), "click", (e) => {
      const item = e.target.closest(".titem");
      if (!item || e.target.closest("button")) return;
      e.stopPropagation();
      const url = item.getAttribute("data-url");
      LOS.tray.selectPhoto(url, { preview: false });
      const rec = LOS.store.get(url), pos = rec && (rec.cam || rec.obj);
      if (pos && !LOS.settings.follow) LOS.mapView.map.easeTo({ center: pos, duration: 400 });
      show("edit");
    }, { capture: true });
    // A long press on a row is not "hide this photo" on a touch screen.
    let lastPointer = "mouse";
    ctx.on(document, "pointerdown", (e) => { lastPointer = e.pointerType || "mouse"; }, { capture: true });
    ctx.on($("tray-items"), "contextmenu", (e) => { if (lastPointer !== "mouse") { e.preventDefault(); e.stopPropagation(); } }, { capture: true });
    // The × of the list empties it on a desktop; here it only puts the list away.
    ctx.on($("tray-close"), "click", (e) => { e.stopPropagation(); e.preventDefault(); show("edit"); }, { capture: true });
    if (!LOS.tray.isOpen()) LOS.tray.addToTray([]);

    // ---- More ------------------------------------------------------------------------------
    ctx.move($("ver-badge"), q(".ph-verslot"));
    ctx.move($("game-chip"), q(".ph-chipslot"));
    ctx.move($("pop-game"), q(".ph-chipslot"));
    ctx.move($("ver-notice"), q(".ph-noticeslot"));
    ctx.move(LOS.mapView.geocoderEl, q(".ph-search"));
    ctx.move(S.basemap, q("#ph-mapset"));
    ctx.move(S.layers, q("#ph-mapset"));
    ctx.move(S.selection, q("#ph-mapset"));
    ctx.move(S.filters, q("#ph-filters"));
    const edits = q("#ph-edits");
    ctx.move($("editbar"), edits);
    ctx.move($("savefail"), edits);
    ctx.move($("editlist"), edits);
    const eopts = $("editlist-opts");
    ctx.move(document.querySelector("#editbar label.show-edits"), eopts);
    ctx.move($("autosave"), eopts);
    app.querySelectorAll("input[data-way]").forEach((el) => {
      ctx.on(el, "change", () => setWay(el.getAttribute("data-way"), el.checked));
    });
    // A place found: back to the map to see it.
    ctx.on(q(".ph-search"), "keydown", (e) => { if (e.key === "Enter") setTimeout(() => show("edit"), 300); });
    ctx.on(q(".ph-search"), "click", (e) => { if (e.target.closest(".suggestions li, .mapboxgl-ctrl-geocoder--suggestion")) setTimeout(() => show("edit"), 200); });

    // ---- What follows what ---------------------------------------------------------------------
    const sync = () => {
      if (!app) return;
      const w = ways();
      app.querySelectorAll("input[data-way]").forEach((el) => { el.checked = !!w[el.getAttribute("data-way")]; });
      renderCounts();
      if (screen === "more") {
        const inn = LOS.auth.hasSession();
        if (inn !== accountShown) { accountShown = inn; renderAccount(); }
      }
    };
    ["select:changed", "edit:changed", "tray:changed", "photos:loaded"].forEach((ev) => ctx.bus(ev, () => { renderStrip(); renderCounts(); }));
    ctx.bus("prefs:clutter", renderLevel);
    ctx.bus("ui:sync", sync);
    const banner = () => renderBanner(B);
    ["placing", "select:mode", "select:points"].forEach((ev) => ctx.bus(ev, banner));
    // The same for a placement that takes two steps (a location button, then
    // "Place here" or a tap): edit mode it switched on goes off when it is done.
    let autoEdit = false, ownEdit = false;
    ctx.bus("edit:mode", (on) => {
      if (!on) { autoEdit = ownEdit = false; return; }
      Promise.resolve().then(() => {
        if (!LOS.edit.isActive()) return;
        if (LOS.edit.isPlacing() && !ownEdit) autoEdit = true; else ownEdit = true;
      });
    });
    ctx.bus("placing", (p) => {
      if (p.on || !autoEdit) return;
      setTimeout(() => {
        if (LOS.edit.isPlacing()) return;
        if (autoEdit && !ownEdit) quietEditOff();
        autoEdit = false;
      }, 30);
    });
    ctx.bus("tray:filled", (r) => { if (r && r.count) show("list"); });
    ctx.bus("save:done", (r) => { if (r && r.failed) show("more"); });
    ctx.bus("edit:list", (on) => { if (on) show("more"); });
    // The gallery is a screen here: closing it returns to where you were.
    const gal = $("gallery");
    const mo = new MutationObserver(() => {
      const open = gal.classList.contains("show");
      if (open && screen !== "gallery") { if (screen !== "gallery") prevScreen = screen; screen = "gallery"; markScreen(); LOS.ui.sync(); }
      else if (!open && screen === "gallery") show(prevScreen === "gallery" ? "edit" : prevScreen);
    });
    mo.observe(gal, { attributes: true, attributeFilter: ["class"] });
    ctx.cleanup(() => mo.disconnect());
    // The big photo and the dialogs cover everything; nothing to do for them.

    ctx.on(window, "resize", U.debounce(() => { layout(); LOS.mapView.map?.resize(); }, 150));
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(() => layout());
      ro.observe(q("#ph-strip")); ro.observe(q("#ph-act"));
      ctx.cleanup(() => ro.disconnect());
      // The map's box changes when the action row comes or goes (a touch
      // control switched, a design with floating buttons): the map must follow.
      let mw = 0, mh = 0;
      const rm = new ResizeObserver((es) => {
        const r = es[0].contentRect;
        if (Math.abs(r.width - mw) < 1 && Math.abs(r.height - mh) < 1) return;
        mw = r.width; mh = r.height;
        layout();
        LOS.mapView.map?.resize();
      });
      rm.observe(q("#ph-map"));
      ctx.cleanup(() => rm.disconnect());
    }

    markScreen();
    ctx.cleanup(() => document.documentElement.removeAttribute("data-ph-screen"));
    renderAccount();
    ctx.bus("save:done", renderAccount);
    applyWays();
    renderStrip();
    renderLevel();
    renderCounts();
    banner();
    setTimeout(() => { layout(); LOS.mapView.map?.resize(); }, 60);
    return app;
  }

  // ---- Commands (they do nothing while the phone layout is not mounted) ---------------------
  function registerCommands() {
    const C = LOS.ui.cmd;
    C("ph.screen", { label: "Phone: open a screen", group: "Phone", run: (name) => show(name || "edit"), active: (name) => !!app && screen === name });
    C("ph.place", { label: "Phone: place under the cross", group: "Phone", run: (kind) => placeAtCross(kind === "camera" ? "camera" : "object") });
    C("ph.here", { label: "Phone: place the pending point under the cross", group: "Phone", run: () => { if (app && LOS.edit.isPlacing()) LOS.edit.placeAt(crossLngLat()); } });
    C("ph.level", {
      label: "Phone: next map level", group: "Phone",
      run: () => { const i = LEVELS.indexOf(LOS.prefs.get("clutter")); LOS.ui.run("clutter.set", LEVELS[(i + 1) % LEVELS.length]); },
    });
    C("ph.listopts", { label: "Phone: more for the list (filters, hide, save the list)", group: "Phone", run: () => { if (app) { app.classList.toggle("ph-listopts"); LOS.ui.sync(); } }, active: () => !!app && app.classList.contains("ph-listopts") });
    C("ph.signin", { label: "Phone: sign in to Wikimedia", group: "Phone", run: () => { const p = LOS.auth.login(); if (p && p.then) p.then(renderAccount, renderAccount); } });
    C("ph.area.add", { label: "Phone: add a corner under the cross", group: "Phone", run: () => { if (app && LOS.select.isActive()) LOS.select.addPoint(crossLngLat()); } });
    C("ph.area.done", { label: "Phone: finish the area", group: "Phone", run: () => { if (LOS.select.isActive()) LOS.select.finish(); } });
  }

  LOS.phone = {
    mount, show, ways, setWay, crossLngLat, crossPoint, registerCommands,
    active: () => !!app,
    screen: () => screen,
    /** What the map module should keep clear (fly-to padding, edge arrows). */
    insets() { return { top: band.top + 44, right: 56, bottom: band.bottom + 16, left: 16 }; },
    /** The dynamics on a phone, whatever the design. */
    policy: {
      photoClick(p) { LOS.tray.selectPhoto(p.url, { preview: false, scroll: true }); if (screen !== "edit") show("edit"); },
      escList() { return true; },
      key(e) { return !!(opts && opts.key && opts.key(e)); },
      keyMeta() { return false; },
    },
  };
})();
