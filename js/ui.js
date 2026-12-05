/* Line of Sight tool — ui: the contract between the shared core and the
   three design layers (js/ui/classic.js, modern.js, codex.js).

   A design is a layout and an interaction model. It registers itself here
   with a mount(ctx) function that builds its own chrome and MOVES the shared
   components (the list, the viewer, the edit bar … — defined once in
   index.html, under stable ids) into its slots. Everything it does goes
   through `ctx`, so switching designs live can undo it exactly.

   What the core asks the active design, instead of hard-coding layout:
     LOS.ui.insets()        pixels of the map covered on each side
     LOS.ui.policy(name,…)  the dynamics a design may change (what a click on
                            a photo does, what Esc does to the list, …)
     LOS.ui.icon(name)      the design's icon for a concept
   What a design uses instead of button ids:
     data-cmd="name" [data-arg]   runs a command; `.active` is kept in sync
     data-pref="key"              a checkbox bound to a LOS.prefs setting
     data-pop="id"                toggles the popover #id (class "open")   */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});

  const DESIGNS = [
    { id: "classic", label: "Classic", blurb: "Floating panels on a full-screen map" },
    { id: "modern", label: "Modern", blurb: "A workbench: tools, queue, photo next to the map" },
    { id: "codex", label: "Codex", blurb: "Wikimedia's design system: labelled and explicit" },
  ];
  const designs = {}; // id -> definition
  const cmds = {};    // name -> {run, active, label, key, group}
  let active = null, activeId = null, ctx = null;
  let started = false;

  // ---- Mount context: everything a design does is recorded and undone ---------------
  function makeCtx() {
    const undo = [];
    const ac = new AbortController();
    return {
      signal: ac.signal,
      /** HTML string → element. */
      el(html) {
        const t = document.createElement("template");
        t.innerHTML = html.trim();
        return t.content.firstElementChild;
      },
      /** Insert a node the design created (removed again on unmount). */
      add(parent, node, before) {
        parent.insertBefore(node, before || null);
        undo.push(() => node.remove());
        return node;
      },
      /** Move a shared component into a slot (put back on unmount). */
      move(node, parent, before) {
        if (!node || !parent) return node;
        const p = node.parentNode, nx = node.nextSibling;
        parent.insertBefore(node, before || null);
        undo.push(() => { if (p) p.insertBefore(node, nx && nx.parentNode === p ? nx : null); });
        return node;
      },
      on(target, ev, fn, opts) {
        if (target) target.addEventListener(ev, fn, Object.assign({ signal: ac.signal }, opts || {}));
      },
      bus(ev, fn) { undo.push(LOS.bus.on(ev, fn)); },
      cls(node, name) {
        if (!node) return;
        node.classList.add(name);
        undo.push(() => node.classList.remove(name));
      },
      attr(node, name, value) {
        if (!node) return;
        const old = node.getAttribute(name);
        node.setAttribute(name, value);
        undo.push(() => (old === null ? node.removeAttribute(name) : node.setAttribute(name, old)));
      },
      cleanup(fn) { undo.push(fn); },
      _teardown() {
        ac.abort();
        while (undo.length) {
          try { undo.pop()(); } catch (err) { console.warn("unmount step failed:", err); }
        }
      },
    };
  }

  // ---- Registry + switching ----------------------------------------------------------
  function register(id, def) { designs[id] = def; }
  const available = (id) => !!designs[id];

  function mount(id) {
    if (!designs[id]) id = "classic";
    document.documentElement.setAttribute("data-ui", id);
    phone = phoneFor(id);
    document.documentElement.setAttribute("data-form", phone ? "phone" : "desktop");
    ctx = makeCtx();
    active = designs[id];
    activeId = id;
    try { active.mount(ctx); }
    catch (err) { console.error(`Design "${id}" failed to mount:`, err); }
    closePops();
    LOS.mapView.map?.resize();
    LOS.tray.renderTray();        // icons and row markup follow the design
    LOS.edit.updateEditUI();
    sync();
    LOS.bus.emit("ui:mounted", id);
  }

  function unmount() {
    if (!ctx) return;
    closePops();
    try { active.unmount?.(); } catch (err) { console.warn(err); }
    ctx._teardown();
    ctx = null;
  }

  /** Switch design live: the photo list, the selection and unsaved edits stay. */
  function switchTo(id) {
    if (id === activeId) return;
    if (!designs[id]) {
      toast(`${(DESIGNS.find((d) => d.id === id) || {}).label || id} is not available in this version yet`);
      return;
    }
    unmount();
    mount(id);
    LOS.prefs.set("design", id);
    writeUrl(id);
    setTimeout(() => LOS.mapView.map?.resize(), 60);
    toast(`${DESIGNS.find((d) => d.id === id).label} design`);
  }

  /** ?ui= in the address bar follows the choice (classic = no parameter). */
  function writeUrl(id) {
    try {
      const u = new URL(location.href);
      if (id === "classic") u.searchParams.delete("ui");
      else u.searchParams.set("ui", id);
      history.replaceState(history.state, "", u.pathname + u.search + u.hash);
    } catch { /* file:// quirks — the stored choice still works */ }
  }

  // ---- Phone or desktop -----------------------------------------------------------------
  /** Would this design get its phone layout now? A small screen: narrow, or
      a short side under 560 px (a phone held sideways). ?form=phone forces it,
      ?form=desktop refuses it. A design can ask for a touch device as well
      (`phoneNeedsTouch`): Classic does, because its desktop layout in a narrow
      window is what 1.5.0 users know, and a mouse user must keep it. */
  function phoneFor(id) {
    let forced = null;
    try { forced = new URLSearchParams(location.search).get("form"); } catch { /* ignore */ }
    if (forced === "phone") return true;
    if (forced === "desktop") return false;
    const small = Math.min(window.innerWidth, window.innerHeight) < 560 || window.innerWidth < 760;
    if (!small) return false;
    const d = designs[id];
    return d && d.phoneNeedsTouch ? touchDevice() : true;
  }
  function touchDevice() {
    try {
      return (navigator.maxTouchPoints || 0) > 0 || !!(window.matchMedia && window.matchMedia("(pointer: coarse)").matches);
    } catch { return false; }
  }
  /** Is the phone layout the one in use (decided when the design was mounted). */
  let phone = false;
  function isPhone() { return phone; }

  // ---- Commands ---------------------------------------------------------------------------
  /** Register a command: {run(arg, el), active?(arg), label, key, group}. */
  function cmd(name, def) { cmds[name] = def; }
  function run(name, arg, el) {
    const c = cmds[name];
    if (!c) { console.warn("unknown command:", name); return; }
    c.run(arg, el);
    sync();
  }

  let syncQueued = false;
  /** Reflect state into every [data-cmd] / [data-pref] element (batched). */
  function sync() {
    if (syncQueued) return;
    syncQueued = true;
    requestAnimationFrame(() => {
      syncQueued = false;
      document.querySelectorAll("[data-cmd]").forEach((el) => {
        const c = cmds[el.getAttribute("data-cmd")];
        if (!c) return;
        if (c.active) {
          const on = !!c.active(el.getAttribute("data-arg"));
          el.classList.toggle("active", on);
          if (el.hasAttribute("aria-pressed")) el.setAttribute("aria-pressed", on ? "true" : "false");
        }
        if (c.enabled && "disabled" in el) el.disabled = !c.enabled(el.getAttribute("data-arg"));
      });
      document.querySelectorAll("input[data-pref]").forEach((el) => {
        const v = prefValue(el.getAttribute("data-pref"));
        if (el.type === "checkbox") el.checked = !!v;
        else if (el.type === "radio") el.checked = el.value === String(v);
      });
      document.documentElement.setAttribute("data-clutter", LOS.mapView?.clutter ? LOS.mapView.clutter() : LOS.prefs.get("clutter"));
      document.documentElement.classList.toggle("game-off", !LOS.prefs.get("game"));
      LOS.bus.emit("ui:sync");
    });
  }

  // "follow" lives in the older LOS.settings; everything else in LOS.prefs.
  function prefValue(k) { return k === "follow" ? LOS.settings.follow : LOS.prefs.get(k); }
  function setPref(k, v) {
    if (k === "follow") LOS.locate.setFollow(!!v);
    else LOS.prefs.set(k, v);
  }

  // ---- Popovers ---------------------------------------------------------------------------
  function closePops(except) {
    let any = false;
    document.querySelectorAll(".pop.open").forEach((p) => {
      if (p === except) return;
      p.classList.remove("open");
      any = true;
    });
    document.querySelectorAll("[data-pop].open").forEach((b) => {
      if (!except || b.getAttribute("data-pop") !== except.id) b.classList.remove("open");
    });
    return any;
  }
  function togglePop(id, btn) {
    const p = document.getElementById(id);
    if (!p) return;
    const open = !p.classList.contains("open");
    closePops();
    p.classList.toggle("open", open);
    document.querySelectorAll(`[data-pop="${id}"]`).forEach((b) => b.classList.toggle("open", open));
    if (open) LOS.bus.emit("ui:pop", { id, btn });
  }

  // ---- Toasts ------------------------------------------------------------------------------
  function toast(text, { kind = "info", ms = 3200 } = {}) {
    // A design may show toasts as its own component (Codex does).
    if (active && active.toast) { active.toast(text, { kind, ms }); return; }
    const box = document.getElementById("toasts");
    if (!box) return;
    while (box.children.length >= 3) box.firstChild.remove();
    const el = document.createElement("div");
    el.className = `toast toast-${kind}`;
    el.setAttribute("role", "status");
    el.textContent = text;
    box.appendChild(el);
    setTimeout(() => el.classList.add("out"), ms);
    setTimeout(() => el.remove(), ms + 350);
  }

  // ---- Icons -------------------------------------------------------------------------------
  // Fallback glyphs (what 1.5.0 used); a design may supply its own set.
  const GLYPHS = {
    camera: "📷", subject: "◎", edit: "✎", area: "▱", list: "☰", gallery: "▦", star: "★",
    wish: "💡", locate: "⌖", eye: "👁", close: "×", undo: "↶", redo: "↷", check: "✓", plus: "＋",
    layers: "◫", filter: "⧩", more: "⋯", help: "?", keys: "⌨", user: "👤", search: "⌕",
    hide: "✕", restore: "↩", warn: "⚠", next: "›", prev: "‹", open: "⤢", cursor: "➤", move: "✥",
    settings: "⚙", focus: "◉", quiet: "◌", explore: "✺", external: "↗", save: "⤓", panel: "▥",
  };
  function icon(name) {
    const set = active && active.icons;
    if (set && set[name]) return set[name];
    return `<span class="gl" aria-hidden="true">${GLYPHS[name] || ""}</span>`;
  }

  // ---- Policies (the dynamics a design may change) ----------------------------------------
  const DEFAULT_POLICY = {
    /** A click on a photo on the map. */
    photoClick(p) { LOS.viewer.openModal(p); },
    /** Esc with a list open and nothing selected. */
    escList() { LOS.tray.closeTray(); return true; },
    /** The first edit of a batch was recorded. */
    editFirst() {},
    /** A place / area tool started or ended ({tool, on, text}). */
    toolHint() {},
    /** Design-specific keys. Return true when the key was used. */
    key() { return false; },
    keyMeta() { return false; },
    /** Save button pressed (Codex reviews first). */
    save() { LOS.save.saveEdits(); },
  };
  function policy(name, ...args) {
    // On a phone the dynamics are the phone layout's, whatever the design.
    const ph = LOS.phone && LOS.phone.active() && LOS.phone.policy[name];
    const f = ph || (active && active.policy && active.policy[name]) || DEFAULT_POLICY[name];
    return f ? f(...args) : undefined;
  }

  function insets() {
    const z = { top: 0, right: 0, bottom: 0, left: 0 };
    if (LOS.phone && LOS.phone.active()) return Object.assign(z, LOS.phone.insets());
    return Object.assign(z, (active && active.insets && active.insets()) || {});
  }

  /** The three-way design switch, as markup any design can place. */
  function designSwitchHtml() {
    return '<div class="dswitch" role="group" aria-label="Design">' + DESIGNS.map((d) =>
      `<button type="button" data-cmd="design.set" data-arg="${d.id}" class="${available(d.id) ? "" : "soon"}" ` +
      `title="${d.blurb}${available(d.id) ? "" : " — coming in a next release"}">${d.label}</button>`).join("") + "</div>";
  }

  // ---- Core commands ------------------------------------------------------------------------
  function registerCoreCommands() {
    const P = LOS.prefs;
    const sel = () => LOS.tray.getSelectedUrl();
    cmd("edit.toggle", { label: "Move points (edit mode)", key: "⇧E", group: "Tools", run: () => LOS.edit.toggleEditMode(), active: () => LOS.edit.isActive() });
    cmd("select.area", { label: "Select photos in an area", group: "Tools", run: () => LOS.select.enter(), active: () => LOS.select.isActive() });
    cmd("place.camera", { label: "Place the camera of the selected photo", key: "Q", group: "Tools", run: () => LOS.edit.placeSelected("camera"), active: () => LOS.edit.placingKind() === "camera" });
    cmd("place.object", { label: "Place the subject of the selected photo", key: "E", group: "Tools", run: () => LOS.edit.placeSelected("object"), active: () => LOS.edit.placingKind() === "object" });
    cmd("tool.browse", { label: "Browse (no tool)", group: "Tools", run: () => { if (LOS.edit.isPlacing()) LOS.edit.cancelPlacing(); if (LOS.select.isActive()) LOS.select.exit(); if (LOS.edit.isActive()) LOS.edit.toggleEditMode(); }, active: () => !LOS.edit.isActive() && !LOS.select.isActive() && !LOS.edit.isPlacing() });
    cmd("edit.undo", { label: "Undo", key: "A", group: "Edits", run: () => LOS.edit.undo(), enabled: () => LOS.edit.canUndo() });
    cmd("edit.redo", { label: "Redo", key: "D", group: "Edits", run: () => LOS.edit.redo(), enabled: () => LOS.edit.canRedo() });
    cmd("save", { label: "Save to Commons", group: "Edits", run: () => policy("save") });
    cmd("editlist.toggle", { label: "Show the list of edits", group: "Edits", run: () => LOS.edit.toggleList(), active: () => LOS.edit.isListShown() });
    cmd("list.open", { label: "Open the photo list", group: "Photos", run: () => { if (!LOS.tray.isOpen()) LOS.tray.addToTray([]); }, active: () => LOS.tray.isOpen() });
    cmd("list.clear", { label: "Empty the photo list", group: "Photos", run: () => LOS.tray.closeTray() });
    cmd("next.todo", { label: "Next photo that needs a location", key: "N", group: "Photos", run: () => LOS.tray.todoNav(1) });
    cmd("prev.todo", { label: "Previous photo that needs a location", key: "⇧N", group: "Photos", run: () => LOS.tray.todoNav(-1) });
    cmd("nav.next", { label: "Next photo in the list", key: "↓", group: "Photos", run: () => LOS.tray.trayNav(1) });
    cmd("nav.prev", { label: "Previous photo in the list", key: "↑", group: "Photos", run: () => LOS.tray.trayNav(-1) });
    cmd("viewer.toggle", { label: "Open the photo big / back to the map", key: "Space", group: "Photos", run: () => LOS.viewer.toggleModalView() });
    cmd("viewer.open", { label: "Open the selected photo big", group: "Photos", run: () => { const r = sel() && LOS.store.get(sel()); if (r) LOS.viewer.openModal({ url: r.url, title: r.title }); } });
    cmd("gallery.related", {
      label: "Related photos (gallery)", key: "G", group: "Photos",
      run: () => {
        const rec = sel() && LOS.store.get(sel());
        if (rec && LOS.viewer.isModalOpen()) LOS.viewer.closeModal();
        if (rec) LOS.gallery.openFor(rec.title);
        else LOS.status.set("Select a photo first — the gallery suggests photos related to it", false);
      },
    });
    cmd("locate.fly", { label: "Fly to the selected photo", key: "F", group: "Map", run: () => LOS.locate.flyTo() });
    cmd("lists.open", { label: "Saved photo lists", group: "Photos", run: () => LOS.lists.open() });
    cmd("tickets.open", { label: "Wishes & feedback", group: "About", run: () => LOS.tickets.open() });
    cmd("versions.open", { label: "Versions · what's new", group: "About", run: () => LOS.versionUI.open() });
    cmd("help.keys", { label: "Keys & help", key: "?", group: "About", run: () => LOS.help.open() });
    cmd("help.intro", { label: "Show the intro of this design", group: "About", run: () => LOS.help.intro(true) });
    cmd("clutter.set", { label: "Map level", group: "Map", run: (a) => P.set("clutter", a), active: (a) => P.get("clutter") === a });
    cmd("clutter.focus", { label: "Map level: focus (only the current photo)", key: "1", group: "Map", run: () => P.set("clutter", "focus") });
    cmd("clutter.quiet", { label: "Map level: quiet (others small)", key: "2", group: "Map", run: () => P.set("clutter", "quiet") });
    cmd("clutter.explore", { label: "Map level: explore (everything)", key: "3", group: "Map", run: () => P.set("clutter", "explore") });
    cmd("quiet.interactive", { label: "Quiet level: other photos react to the mouse", key: "I", group: "Map", run: () => P.toggle("quietInteractive"), active: () => P.get("quietInteractive") });
    cmd("hover.toggle", { label: "Preview on hover", key: "P", group: "Settings", run: () => P.toggle("hoverPreview"), active: () => P.get("hoverPreview") });
    cmd("game.toggle", { label: "Animations & progress", group: "Settings", run: () => P.toggle("game"), active: () => P.get("game") });
    cmd("follow.toggle", { label: "Map follows the selected photo", group: "Settings", run: () => LOS.locate.setFollow(!LOS.settings.follow), active: () => LOS.settings.follow });
    cmd("autonext.toggle", { label: "Go to the next photo once one is complete", group: "Settings", run: () => P.toggle("autoNext"), active: () => P.get("autoNext") });
    cmd("design.set", { label: "Design", group: "Settings", run: (a) => switchTo(a), active: (a) => a === activeId });
    cmd("auth.signout", { label: "Sign out", group: "Settings", run: () => { document.getElementById("auth-btn")?.click(); setTimeout(() => LOS.bus.emit("ui:sync"), 50); } });
  }

  function init() {
    if (started) return;
    started = true;
    registerCoreCommands();
    LOS.phone?.registerCommands();

    // One delegated listener runs every command / popover / pref control.
    document.addEventListener("click", (e) => {
      const popBtn = e.target.closest("[data-pop]");
      if (popBtn) { e.preventDefault(); togglePop(popBtn.getAttribute("data-pop"), popBtn); return; }
      const c = e.target.closest("[data-cmd]");
      if (c && !c.disabled) {
        if (c.tagName === "A") e.preventDefault();
        const keep = c.hasAttribute("data-keep"); // stay open (settings rows)
        run(c.getAttribute("data-cmd"), c.getAttribute("data-arg"), c);
        if (!keep && c.closest(".pop.menu")) closePops();
        return;
      }
      if (!e.target.closest(".pop")) closePops();
    });
    document.addEventListener("change", (e) => {
      const el = e.target;
      if (!el.matches || !el.matches("input[data-pref]")) return;
      const k = el.getAttribute("data-pref");
      setPref(k, el.type === "checkbox" ? el.checked : el.value);
      sync();
    });

    // State that buttons mirror.
    ["prefs", "edit:changed", "edit:mode", "select:mode", "select:changed", "tray:changed", "placing"]
      .forEach((ev) => LOS.bus.on(ev, sync));

    // Phone ⇄ desktop when the window crosses the line (rotation, resize).
    window.addEventListener("resize", LOS.util.debounce(() => {
      if (phoneFor(activeId) === phone) return;
      const id = activeId;
      unmount();
      mount(id);
    }, 200));

    const want = document.documentElement.getAttribute("data-ui") || LOS.prefs.get("design");
    mount(available(want) ? want : "classic");
  }

  LOS.ui = {
    DESIGNS, register, available, init, switchTo,
    current: () => activeId,
    def: () => active,
    isPhone,
    cmd, run, sync, commands: () => cmds,
    closePops, togglePop,
    toast, icon, policy, insets, designSwitchHtml,
    prefValue, setPref,
  };
})();
