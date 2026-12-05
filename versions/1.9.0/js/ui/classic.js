/* Line of Sight tool — the Classic design.

   The design the tool has always had: a full-screen map with floating
   panels. What goes where:

     top left      title, version, design switch, help
     top centre    status, then (while editing) the edit bar; the edit list
                   and the failed-saves list drop down from that bar
     top right     place search; under it the MAP buttons in one column:
                   zoom / compass, map level, Layers (basemap + layers),
                   Filters. The column moves left of the photo list when the
                   list is open, so it is never covered.
     right         the photo list
     bottom left   the TOOLS (edit, select an area, photo list) and a row
                   with saved lists, wishes, keys and settings
     bottom right  the hover / selected-photo preview

   Dynamics are the 1.5.0 ones: a click on a photo on the map opens it big. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const $ = (id) => document.getElementById(id);

  const SELECT_LABEL = "Select photos in an area";

  function titleHtml() {
    return '<div id="cl-title" class="cl-card">' +
      '<div class="cl-t1"><span class="dot"></span><b>Line of Sight tool</b><span class="cl-ver"></span>' +
        '<button type="button" class="cl-q" data-cmd="help.keys" title="Keys &amp; help (?)">?</button></div>' +
      '<div class="cl-t2"><span>Design</span>' + LOS.ui.designSwitchHtml() + "</div>" +
    "</div>";
  }

  function toolsHtml() {
    const I = LOS.ui.icon;
    return '<div id="cl-tools">' +
      `<button type="button" class="pbtn" data-cmd="edit.toggle" title="Drag camera and subject points on the map (⇧E)">${I("edit")} Edit photo locations</button>` +
      `<button type="button" class="pbtn" id="cl-select" data-cmd="select.area" title="Draw an area: every photo in it goes into the photo list">${I("area")} <span class="cl-lbl">${SELECT_LABEL}</span></button>` +
      `<button type="button" class="pbtn" data-cmd="list.open" title="Open the photo list (add photos from a category there)">${I("list")} Photo list</button>` +
      '<div class="cl-row">' +
        `<button type="button" class="pbtn sm" data-cmd="lists.open" title="Saved photo lists">${I("star")} Lists</button>` +
        `<button type="button" class="pbtn sm" data-cmd="tickets.open" title="Wishes &amp; feedback">${I("wish")} Wishes</button>` +
        `<button type="button" class="pbtn sm" data-pop="pop-settings" title="Settings">${I("settings")} Settings</button>` +
      "</div>" +
      '<div id="pop-settings" class="pop">' +
        '<div class="lbl">Settings</div>' +
        '<label class="row"><input type="checkbox" data-pref="hoverPreview"><span class="name">Preview a photo on hover</span><kbd>P</kbd></label>' +
        '<label class="row"><input type="checkbox" data-pref="follow"><span class="name">Map follows the selected photo</span></label>' +
        '<label class="row"><input type="checkbox" data-pref="game"><span class="name">Animations, progress and rewards</span></label>' +
        '<label class="row"><input type="checkbox" data-pref="autoNext"><span class="name">Next photo once one is complete</span></label>' +
        '<div class="lbl" style="margin-top:8px">Design</div>' + LOS.ui.designSwitchHtml() +
        '<div class="cl-links"><button type="button" class="linkbtn" data-cmd="help.keys">Keys &amp; help</button>' +
        '<button type="button" class="linkbtn" data-cmd="help.intro">Show the intro</button>' +
        '<button type="button" class="linkbtn" data-cmd="versions.open">What\'s new</button></div>' +
      "</div>" +
    "</div>";
  }

  function mapCtlHtml() {
    const I = LOS.ui.icon;
    return '<div id="cl-mapctl">' +
      '<div class="cl-nav"></div>' +
      '<div class="cl-seg" role="group" aria-label="How much is shown on the map">' +
        `<button type="button" data-cmd="clutter.set" data-arg="focus" title="Focus: only the selected photo and unsaved edits (1)">${I("focus")}<span>Focus</span></button>` +
        `<button type="button" data-cmd="clutter.set" data-arg="quiet" title="Quiet: other photos small and faint (2)">${I("quiet")}<span>Quiet</span></button>` +
        `<button type="button" data-cmd="clutter.set" data-arg="explore" title="Explore: every photo, fully active (3)">${I("explore")}<span>Explore</span></button>` +
      "</div>" +
      '<button type="button" class="pbtn sm cl-qi" data-cmd="quiet.interactive" aria-pressed="false" title="In the quiet level: do the other photos react to the mouse? (I)">Others react to the mouse</button>' +
      `<button type="button" class="pbtn sm" data-pop="pop-layers" title="Basemap and map layers">${I("layers")} Layers</button>` +
      `<button type="button" class="pbtn sm" id="cl-filters-btn" data-pop="pop-filters" title="Filter the photos shown on the map">${I("filter")} Filters<i class="cl-dot"></i></button>` +
      '<div id="pop-layers" class="pop mapset"></div>' +
      '<div id="pop-filters" class="pop mapset"></div>' +
    "</div>";
  }

  /** On a phone: the shared phone layout (js/phone.js), the Classic way: the
      map fills the screen, the photo and the buttons float over it, and the
      crosshair with its two buttons is how you place. */
  function mountPhone(ctx) {
    LOS.phone.mount(ctx, {
      id: "classic",
      sheet: true, // the list slides up over the map
      defaults: { cross: true, hold: false, joy: false, zoombar: true },
    });
  }

  function mount(ctx) {
    if (LOS.ui.isPhone()) { mountPhone(ctx); return; }
    const body = document.body;
    const S = LOS.panel.sections;

    // ---- Top left: title -------------------------------------------------------
    const title = ctx.add(body, ctx.el(titleHtml()));
    ctx.move($("ver-badge"), title.querySelector(".cl-ver"));

    // ---- Top centre: status, version notice, edit dock --------------------------
    const top = ctx.add(body, ctx.el(
      '<div id="cl-top"><div class="cl-statusrow"></div><div id="cl-dock"></div></div>'));
    const srow = top.querySelector(".cl-statusrow");
    ctx.move($("status"), srow);
    ctx.move($("game-chip"), srow);
    ctx.move($("pop-game"), srow);
    ctx.move($("ver-notice"), top, top.querySelector("#cl-dock"));
    const dock = top.querySelector("#cl-dock");
    ctx.move($("editbar"), dock);
    ctx.move($("editlist"), dock);
    ctx.move($("savefail"), dock);
    // Rarely changed switches leave the bar for the edit list's options row.
    const opts = $("editlist-opts");
    ctx.move(document.querySelector("#editbar label.show-edits"), opts);
    ctx.move($("autosave"), opts);

    // ---- Top right: the map buttons ---------------------------------------------
    const mapctl = ctx.add(body, ctx.el(mapCtlHtml()));
    ctx.move(LOS.mapView.navEl, mapctl.querySelector(".cl-nav"));
    const popL = mapctl.querySelector("#pop-layers");
    ctx.move(S.basemap, popL);
    ctx.move(S.layers, popL);
    ctx.move(S.selection, popL);
    ctx.move(S.filters, mapctl.querySelector("#pop-filters"));
    const fbtn = mapctl.querySelector("#cl-filters-btn");
    const showFilterDot = (on) => fbtn.classList.toggle("on", !!on);
    showFilterDot(LOS.panel.filtersActive());
    ctx.bus("filters:changed", showFilterDot);

    // ---- Bottom left: tools -------------------------------------------------------
    const tools = ctx.add(body, ctx.el(toolsHtml()));
    const selLbl = tools.querySelector("#cl-select .cl-lbl");
    ctx.bus("select:mode", (m) => { selLbl.textContent = m.on ? "Selecting… (Esc to cancel)" : SELECT_LABEL; });

    // The edit bar grows and shrinks (notes, retry, sign-in). When it reaches
    // the map buttons' column, the column steps down under it: the buttons
    // are never covered, whatever the window width.
    const bar = $("editbar");
    function layout() {
      let topPx = "";
      if (bar.classList.contains("show")) {
        const c = mapctl.getBoundingClientRect();
        const hits = (r) => r.width > 0 && r.right > c.left - 10 && r.left < c.right + 10;
        const b = bar.getBoundingClientRect();
        let bottom = hits(b) ? b.bottom : 0;
        // An open drop-down (edit list, failed saves) too, when the column
        // still fits under it; otherwise the drop-down lies over the column
        // for as long as it is open.
        for (const id of ["editlist", "savefail"]) {
          const el = $(id);
          if (!el.classList.contains("show")) continue;
          const r = el.getBoundingClientRect();
          if (hits(r) && r.bottom + 8 + c.height < window.innerHeight - 16) bottom = Math.max(bottom, r.bottom);
        }
        if (bottom) topPx = `${Math.round(bottom + 8)}px`;
      }
      if (mapctl.style.top !== topPx) mapctl.style.top = topPx;
    }
    const later = () => requestAnimationFrame(() => { layout(); setTimeout(layout, 220); });
    ["edit:changed", "edit:mode", "edit:list", "tray:changed", "save:done", "ui:sync"].forEach((ev) => ctx.bus(ev, later));
    ctx.on(window, "resize", later);
    if (window.ResizeObserver) {
      const ro = new ResizeObserver(later);
      ro.observe(bar); ro.observe($("savefail")); ro.observe($("editlist"));
      ctx.cleanup(() => ro.disconnect());
    }
    later();

    // The edit list is a drop-down: a click anywhere else closes it.
    ctx.on(document, "mousedown", (e) => {
      if (!LOS.edit.isListShown()) return;
      if (e.target.closest("#editlist, #editbar, #edge-arrow")) return;
      LOS.edit.hideList();
    });
  }

  LOS.ui.register("classic", {
    // A narrow window with a mouse keeps the desktop layout (1.5.0 behaviour);
    // the phone layout is for touch devices.
    phoneNeedsTouch: true,
    summary: "A full-screen map with floating panels. Click a photo on the map to open it big; the photo list is on the right, tools bottom left, map buttons top right.",
    mount,
    insets() {
      return { top: 64, right: LOS.tray.isOpen() ? 344 : 64, bottom: 36, left: 16 };
    },
    keys: [],
    intro: [
      ["Photos on a map",
        "Every photo on Wikimedia Commons with a location is drawn here: a white dot where the <b>camera</b> stood, an orange dot at the <b>subject</b>, and a line of sight between them. Move the map to load photos; click one to open it."],
      ["Fix or add a location",
        "Put photos in the <b>photo list</b> (select an area, or add a category). Select one, press <kbd>Q</kbd> and click the map for the camera, <kbd>E</kbd> for the subject. <b>Save</b> writes it to Commons."],
      ["Keep the map calm",
        "Top right: <b>Focus</b> shows only the photo you work on, <b>Quiet</b> makes the others small, <b>Explore</b> shows everything (<kbd>1</kbd> <kbd>2</kbd> <kbd>3</kbd>). Layers and filters are right below."],
      ["Three designs",
        "This is <b>Classic</b>. The switch under the title offers other designs of the same tool. Press <kbd>?</kbd> any time for all keys."],
    ],
    introPhone: [
      ["One photo, one map",
        "The photo you work on is on top; the map below shows where its <b>camera</b> stood (white) and where its <b>subject</b> is (orange)."],
      ["Place with the cross",
        "Move the map until the cross is on the spot, then tap <b>Camera here</b> or <b>Subject here</b>. The bar on the right edge zooms. <b>Save</b> writes it to Commons."],
      ["Your photos",
        "<b>List</b> holds the photos you work on: add a category there, or select an area (More). Swipe the photo left or right for the next one."],
      ["More",
        "Map levels, layers, your edits, other ways to work the map (hold and swipe, a joystick) and the other two designs are under <b>More</b>."],
    ],
  });
})();
