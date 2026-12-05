/* Check the features every design must have, with assertions and screenshots.

     node tools/test/features.js <outdir> <classic|modern|codex> [WxH]

   Saving is exercised with STUBS only: sign-in is faked and every request
   that carries an Authorization header is answered inside the page, so
   nothing is ever sent to Wikimedia (the harness's write guard would also
   block it). */
"use strict";
const T = require("./lib");

const out = process.argv[2] || "features";
const ui = process.argv[3] || "classic";
const [W, H] = (process.argv[4] || "1440x900").split("x").map(Number);
const HASH = "#map=16.50/36.32068/5.73598/-20.0/50";

let pass = 0, fail = 0;
const ok = (cond, what, extra) => {
  if (cond) { pass++; console.log(`  ok   ${what}`); }
  else { fail++; console.log(`  FAIL ${what}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ""}`); }
};

T.run(async ({ browser, base, live }) => {
  const root = process.env.LOS_LIVE ? live : base;
  const p = await T.page(browser, { width: W, height: H });
  const url = `${root}?ui=${ui}${HASH}`;
  console.log(`[open] ${url}`);
  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await T.waitForApp(p, { needPhotos: true });
  await T.sleep(3500);
  const ev = (fn, ...a) => p.evaluate(fn, ...a);
  const key = async (k, wait = 350) => { await p.keyboard.press(k); await T.sleep(wait); };
  const shot = (n) => T.shot(p, `${out}/${n}`);

  // ---- The design is mounted; the intro shows once -----------------------------------
  ok(await ev((u) => document.documentElement.getAttribute("data-ui") === u && LOS.ui.current() === u, ui), `design "${ui}" is mounted`);
  ok(await ev(() => document.getElementById("coach").classList.contains("show")), "first visit: the intro card shows");
  await shot("01-intro");
  await p.click('#coach [data-co="next"]'); await T.sleep(200);
  await p.click("#coach .co-skip"); await T.sleep(200);
  ok(await ev((u) => !document.getElementById("coach").classList.contains("show") && LOS.prefs.get("introSeen")[u] === true, ui), "intro dismissed and remembered");
  ok(await ev(() => document.querySelectorAll('[data-cmd="design.set"]').length >= 3), "a visible design switch exists");

  // ---- A photo list, a selected photo --------------------------------------------------
  await ev(() => {
    const all = [...LOS.store.index.keys()];
    const both = all.filter((u) => { const r = LOS.store.get(u); return r.cam && r.obj; }).slice(0, 6);
    const half = all.filter((u) => { const r = LOS.store.get(u); return !(r.cam && r.obj); }).slice(0, 4);
    LOS.tray.addToTray([...both.slice(0, 3), ...half, ...both.slice(3)]);
    LOS.tray.selectPhoto(both[0], { preview: true, scroll: true });
    window.__sel = both[0];
  });
  await T.sleep(1800);

  // ---- Clutter levels ----------------------------------------------------------------------
  const drawn = () => ev(() => {
    const m = LOS.mapView.map;
    const fs = m.queryRenderedFeatures({ layers: ["cameras", "objects", "lines", "cones"].filter((l) => m.getLayer(l)) });
    return new Set(fs.map((f) => f.properties.url)).size;
  });
  await key("3");
  const nExplore = await drawn();
  await shot("02-level-explore");
  await key("2", 900);
  ok(await ev(() => document.documentElement.getAttribute("data-clutter") === "quiet" && LOS.prefs.get("clutter") === "quiet"), "key 2 → quiet level");
  await shot("03-level-quiet");
  const qi0 = await ev(() => LOS.prefs.get("quietInteractive"));
  await key("i");
  ok(await ev((b) => LOS.prefs.get("quietInteractive") === !b, qi0), "key I toggles interaction of the other photos");
  ok(await ev(() => LOS.mapView.othersInert() === !LOS.prefs.get("quietInteractive")), "…and the map follows (others inert)");
  await shot("03b-level-quiet-inert");
  await key("i");
  await key("1", 900);
  const nFocus = await drawn();
  ok(await ev(() => document.documentElement.getAttribute("data-clutter") === "focus"), "key 1 → focus level");
  ok(nFocus === 1 && nExplore > 20, "focus draws only the selected photo", { nFocus, nExplore });
  await shot("04-level-focus");
  ok(await ev(() => !!document.querySelector('[data-cmd="clutter.set"][data-arg="focus"].active, [data-cmd="clutter.set"][data-arg="focus"][aria-pressed="true"], [data-cmd="clutter.set"][data-arg="focus"][aria-selected="true"]')), "the on-screen level control shows focus");
  await p.click('[data-cmd="clutter.set"][data-arg="explore"]'); await T.sleep(700);
  ok(await ev(() => LOS.prefs.get("clutter") === "explore"), "on-screen control → explore");

  // ---- Hover preview switch --------------------------------------------------------------
  const spot = await ev(() => {
    const m = LOS.mapView.map, box = m.getContainer().getBoundingClientRect();
    for (const u of LOS.store.index.keys()) {
      const r = LOS.store.get(u);
      if (!r.cam || u === window.__sel) continue;
      const q = m.project(r.cam), x = box.left + q.x, y = box.top + q.y;
      if (x < box.left + 40 || y < box.top + 40 || x > box.right - 40 || y > box.bottom - 40) continue;
      const el = document.elementFromPoint(x, y);
      if (!el || !el.closest(".mapboxgl-canvas-container, .mapboxgl-canvas")) continue;
      const f = LOS.mapView.topFeatureAt({ x: q.x, y: q.y });
      if (f) return { x, y, url: f.properties.url };
    }
    return null;
  });
  ok(!!spot, "found a photo on the map to hover");
  if (spot) {
    await p.mouse.move(spot.x - 60, spot.y - 60); await p.mouse.move(spot.x, spot.y, { steps: 4 }); await T.sleep(900);
    ok(await ev(() => !!LOS.mapView.getHoverUrl()), "hover preview on: hovering a photo previews it");
    await shot("05-hover-on");
    await p.mouse.move(spot.x - 200, spot.y - 200, { steps: 3 }); await T.sleep(300);
    await key("p");
    ok(await ev(() => LOS.prefs.get("hoverPreview") === false), "key P switches the hover preview off");
    await p.mouse.move(spot.x, spot.y, { steps: 4 }); await T.sleep(900);
    ok(await ev(() => !LOS.mapView.getHoverUrl()), "hover preview off: hovering shows nothing");
    await shot("06-hover-off");
    ok(await ev(() => { const el = document.querySelector('input[data-pref="hoverPreview"]'); return !el || el.checked === false; }), "the on-screen switch mirrors it");
    await key("p");

    // ---- A click on a photo: per design ----------------------------------------------------
    await p.mouse.click(spot.x, spot.y); await T.sleep(1500);
    if (ui === "classic") {
      ok(await ev(() => LOS.viewer.isModalOpen()), "Classic: a click on a photo opens it big");
      await key("Escape");
    } else {
      ok(await ev(() => !LOS.viewer.isModalOpen() && !!LOS.tray.getSelectedUrl()), `${ui}: a click on a photo selects it (does not open it big)`);
    }
    await ev(() => LOS.tray.selectPhoto(window.__sel, { preview: true, scroll: true }));
  }

  // ---- N / ⇧N, G, ?, Space ----------------------------------------------------------------
  const before = await ev(() => LOS.tray.getSelectedUrl());
  await key("n", 700);
  ok(await ev((b) => { const u = LOS.tray.getSelectedUrl(); const r = LOS.store.get(u); return u !== b && !(r.cam && r.obj); }, before), "key N goes to the next photo that needs a location");
  await key("?", 500);
  ok(await ev(() => LOS.help.isOpen()), "key ? opens the keys overview");
  await shot("07-help");
  await key("Escape");
  ok(await ev(() => !LOS.help.isOpen()), "Esc closes it");
  await key("g", 2500);
  ok(await ev(() => document.getElementById("gallery").classList.contains("show")), "key G opens the gallery of related photos");
  await key("Escape", 500);
  await ev(() => { if (document.getElementById("gallery").classList.contains("show")) LOS.gallery.close(); });
  await key("Space", 2500);
  ok(await ev(() => LOS.viewer.isModalOpen()), "Space opens the selected photo big");
  await key("Space", 600);
  ok(await ev(() => !LOS.viewer.isModalOpen()), "Space again goes back to the map");

  // ---- Placing: Q / E, the two confirmations, progress ------------------------------------
  const todo = await ev(() => LOS.tray.getSelectedUrl());
  const mapBox = await ev(() => { const r = LOS.mapView.map.getContainer().getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  const free = async (fx, fy) => {
    // a point on the map that no chrome covers, near the wanted fraction
    return ev((b, fx, fy) => {
      for (let i = 0; i < 40; i++) {
        const x = b.x + b.w * (fx + (i % 5) * 0.03), y = b.y + b.h * (fy + Math.floor(i / 5) * 0.03);
        const el = document.elementFromPoint(x, y);
        if (el && el.closest(".mapboxgl-canvas-container, .mapboxgl-canvas")) return { x, y };
      }
      return { x: b.x + b.w * fx, y: b.y + b.h * fy };
    }, mapBox, fx, fy);
  };
  const p1 = await free(0.38, 0.52), p2 = await free(0.5, 0.36);
  const prog0 = await ev(() => LOS.tray.progress());
  await key("q");
  ok(await ev(() => LOS.edit.isPlacing() && LOS.edit.placingKind() === "camera"), "key Q starts placing the camera");
  await shot("08-placing");
  await p.mouse.click(p1.x, p1.y); await T.sleep(140);
  ok(await ev(() => !!document.querySelector(".fx.fx-camera")), "placing a camera plays the camera confirmation");
  await T.sleep(900);
  await key("e");
  await p.mouse.click(p2.x, p2.y); await T.sleep(140);
  ok(await ev(() => !!document.querySelector(".fx.fx-subject")), "placing a subject plays a different confirmation");
  await T.sleep(1500);
  // The animations are over in a second; to LOOK at them, replay each one
  // frozen mid-way (camera left, subject right, the line between them).
  await ev((u) => {
    const r = LOS.store.get(u), keep = mapboxgl.Marker.prototype.remove;
    mapboxgl.Marker.prototype.remove = function () { if (!this.getElement().classList.contains("fx")) return keep.call(this); return this; };
    LOS.game.burst(r.cam, "camera"); LOS.game.burst(r.obj, "subject"); LOS.game.drawLine(r);
    document.getAnimations().forEach((a) => {
      const t = a.effect && a.effect.target;
      if (t && t.closest && t.closest(".fx, .fx-line")) { a.pause(); a.currentTime = (a.effect.getTiming().delay || 0) + 0.45 * a.effect.getTiming().duration; }
    });
    window.__fxKeep = keep;
  }, todo);
  await shot("09-fx-frozen");
  await ev(() => { mapboxgl.Marker.prototype.remove = window.__fxKeep; document.querySelectorAll(".fx, .fx-line").forEach((e) => e.remove()); });
  const prog1 = await ev(() => LOS.tray.progress());
  ok(prog1.complete === prog0.complete + 1, "the list's progress counts the completed photo", { prog0, prog1 });
  ok(await ev(() => { const c = document.getElementById("game-chip"); return c && !c.classList.contains("zero") && /2/.test(c.textContent); }), "the session chip counts the points");
  ok(await ev((u) => LOS.store.dirtyRecs().length === 1 && LOS.edit.editCount() >= 2 && LOS.store.get(u).cam && LOS.store.get(u).obj, todo), "two edits recorded on one photo");
  if (ui === "classic") ok(await ev(() => !LOS.edit.isListShown()), "Classic: the edit list does NOT open by itself");
  await shot("11-after-edits");

  // ---- Undo / redo ----------------------------------------------------------------------------
  const n0 = await ev(() => LOS.edit.appliedCount());
  await key("a");
  ok(await ev((n) => LOS.edit.appliedCount() === n - 1, n0), "key A undoes");
  await key("d");
  ok(await ev((n) => LOS.edit.appliedCount() === n, n0), "key D redoes");

  // ---- Animations off -----------------------------------------------------------------------
  await ev(() => LOS.prefs.set("game", false)); await T.sleep(200);
  ok(await ev(() => document.documentElement.classList.contains("game-off")), "animations & progress can be switched off");
  await ev(() => LOS.prefs.set("game", true));

  // ---- Save, with stubs -----------------------------------------------------------------------
  await ev(() => {
    window.__stubbed = [];
    const real = window.fetch;
    window.fetch = async (input, init = {}) => {
      const u = String(input && input.url ? input.url : input);
      const h = init.headers || {};
      const auth = h.Authorization || h.authorization;
      const method = (init.method || "GET").toUpperCase();
      if (!auth && method === "GET") return real(input, init);
      window.__stubbed.push(`${method} ${u.slice(0, 90)}`);
      let body = { success: 1 };
      if (/rest\.php|\/v1\/page\//.test(u) && method === "GET") body = { source: "== {{int:filedesc}} ==\n{{Information}}\n", latest: { id: 1 } };
      else if (/meta=tokens/.test(u)) body = { query: { tokens: { csrftoken: "stub-csrf" } } };
      else if (/wbgetentities/.test(u)) body = { entities: {} };
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    LOS.auth.hasSession = () => true;
    LOS.auth.getToken = async () => "STUB-NOT-A-TOKEN";
    LOS.edit.updateEditUI();
  });
  const st0 = await ev(() => LOS.prefs.get("savedTotal") || 0);
  await ev(() => LOS.ui.run("save")); await T.sleep(600);
  if (ui === "codex") {
    // Codex reviews before publishing.
    const reviewing = await ev(() => !!document.querySelector("#cx-review.show, .cx-dialog.show"));
    ok(reviewing, "Codex: Publish opens a review first");
    await shot("12-review");
    await ev(() => document.querySelector("#cx-review [data-cx='publish'], .cx-dialog [data-cx='publish']")?.click());
  }
  await p.waitForFunction(() => LOS.store.dirtyRecs().length === 0, { timeout: 15000 }).catch(() => {});
  await T.sleep(500);
  const stub = await ev(() => window.__stubbed);
  ok(await ev(() => LOS.store.dirtyRecs().length === 0), "save (stubbed): nothing is left unsaved", stub);
  ok(stub.some((s) => /^PUT /.test(s)), "save went through the stub (a PUT was answered locally)", stub.length);
  ok(await ev((n) => (LOS.prefs.get("savedTotal") || 0) === n + 1, st0), "the saved-photos counter went up");
  ok(p._blocked.length === 0, "no write reached the network guard", p._blocked);
  await shot("13-after-save");

  // ---- Menus / panels -----------------------------------------------------------------------------
  const pops = await ev(() => [...document.querySelectorAll("[data-pop]")].map((b) => b.getAttribute("data-pop")).filter((v, i, a) => a.indexOf(v) === i));
  let i = 0;
  for (const id of pops) {
    const vis = await ev((id) => { const b = document.querySelector(`[data-pop="${id}"]`); const r = b.getBoundingClientRect(); return r.width > 0 && r.height > 0; }, id);
    if (!vis) continue;
    await ev((id) => LOS.ui.togglePop(id), id); await T.sleep(350);
    const r = await ev((id) => { const e = document.getElementById(id); const b = e.getBoundingClientRect(); return { open: e.classList.contains("open"), in: b.left >= 0 && b.top >= 0 && b.right <= innerWidth + 1 && b.bottom <= innerHeight + 1, b: [b.left, b.top, b.right, b.bottom].map(Math.round) }; }, id);
    ok(r.open && r.in, `popover ${id} opens inside the window`, r);
    await shot(`14-pop-${++i}-${id}`);
    await ev(() => LOS.ui.closePops());
  }

  // ---- Map buttons are never covered by a panel -------------------------------------------------
  const cover = await ev(() => {
    const bad = [];
    document.querySelectorAll('[data-cmd="clutter.set"], .mapboxgl-ctrl-zoom-in, .mapboxgl-ctrl-compass, [data-pop="pop-layers"], [data-pop="pop-filters"]').forEach((el) => {
      const r = el.getBoundingClientRect();
      if (!r.width) return;
      const top = document.elementFromPoint(r.left + r.width / 2, r.top + r.height / 2);
      if (top !== el && !el.contains(top) && !(top && top.contains(el))) bad.push(`${el.className || el.getAttribute("data-pop")} under ${top && (top.id || top.className)}`);
    });
    return bad;
  });
  ok(cover.length === 0, "with the list open, no map button is covered", cover);

  // ---- What only this design does ---------------------------------------------------------------
  if (ui === "modern") {
    console.log("[part] Modern");
    const mapW = () => ev(() => Math.round(LOS.mapView.map.getContainer().getBoundingClientRect().width));
    const canvasW = () => ev(() => LOS.mapView.map.getCanvas().clientWidth);
    const w0 = await mapW();
    await key("l");
    const w1 = await mapW();
    ok(w1 > w0 + 200 && await ev(() => LOS.tray.isOpen()), "L closes the queue: the map gets the room, the photos stay", { w0, w1 });
    ok(Math.abs(await canvasW() - w1) < 3, "…and the map canvas is resized to its new cell");
    await key("l");
    await key("k");
    ok(await mapW() > w0 + 200, "K closes the inspector");
    await key("k");
    ok(await mapW() === w0, "L and K bring both docks back", { now: await mapW(), w0 });
    await key("m");
    ok(await ev(() => LOS.edit.isActive() && document.querySelector('[data-cmd="mo.move"]').classList.contains("active")), "M is the Move points tool (edit mode on)");
    await key("v");
    ok(await ev(() => !LOS.edit.isActive() && document.querySelector('[data-cmd="tool.browse"]').classList.contains("active")), "V goes back to Browse");
    await ev(() => LOS.tray.selectPhoto(LOS.tray.visibleUrls()[0], { preview: true, scroll: true }));
    await T.sleep(500);
    ok(await ev(() => { const i = document.getElementById("inspector"); const r = i.getBoundingClientRect(); return !i.classList.contains("empty") && r.width > 250 && i.querySelectorAll(".insp-loc").length === 2 && !!document.getElementById("insp-img").getAttribute("src"); }), "the inspector shows the selected photo with its two location buttons");
    ok(await ev(() => !document.getElementById("preview").classList.contains("show")), "the hover card is not pinned to the selection (the inspector has it)");
    await key("q");
    const pm = await free(0.45, 0.6);
    await p.mouse.click(pm.x, pm.y); await T.sleep(500);
    ok(await ev(() => !LOS.edit.isActive() && !LOS.edit.isPlacing() && LOS.edit.canUndo()), "after placing with Q the tool falls back to Browse (edit mode off)",
      await ev((pm) => ({ edit: LOS.edit.isActive(), placing: LOS.edit.isPlacing(), undo: LOS.edit.canUndo(), sel: !!LOS.tray.getSelectedUrl(), at: pm, el: document.elementFromPoint(pm.x, pm.y).className, status: document.getElementById("status-text").textContent }), pm));
    await key("a");
    await p.keyboard.down("Meta"); await p.keyboard.press("k"); await p.keyboard.up("Meta"); await T.sleep(400);
    ok(await ev(() => document.getElementById("mo-pal").classList.contains("show") && document.activeElement.tagName === "INPUT"), "⌘K opens the command palette");
    await p.keyboard.type("quiet", { delay: 20 }); await T.sleep(300);
    await shot("14a-palette");
    await key("Enter", 500);
    ok(await ev(() => !document.getElementById("mo-pal").classList.contains("show") && LOS.prefs.get("clutter") === "quiet"), "typing “quiet” + Enter runs the command");
    await key("3");
    await key("/", 300);
    ok(await ev(() => document.getElementById("mo-pal").classList.contains("show")), "/ opens the palette too");
    await key("Escape", 300);
    ok(await ev(() => !document.getElementById("mo-pal").classList.contains("show")), "Esc closes it");
    await key("Escape"); await key("Escape"); await key("Escape");
    ok(await ev(() => LOS.tray.isOpen() && LOS.tray.visibleUrls().length > 0), "Esc never empties the queue");
    // Nothing floats over the map: docks and map do not overlap.
    const lay = await ev(() => { const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right)]; }; return { q: r("mo-queue"), m: r("map"), i: r("mo-insp") }; });
    ok(lay.q[1] <= lay.m[0] && lay.m[1] <= lay.i[0], "the queue, the map and the inspector sit side by side, not on top of each other", lay);
    await ev(() => LOS.tray.selectPhoto(LOS.tray.visibleUrls()[0], { preview: true, scroll: true }));
    await T.sleep(400);
    await shot("14b-modern-workbench");
  }

  if (ui === "codex") {
    console.log("[part] Codex");
    const tab = () => ev(() => (document.querySelector('#cx-tabs [role="tab"][aria-selected="true"]') || {}).id);
    // The real Codex: its style sheets are loaded and its tokens are in use.
    const cx = await ev(() => {
      const cs = getComputedStyle(document.documentElement);
      const pub = getComputedStyle(document.getElementById("cx-publish"));
      const any = getComputedStyle(document.querySelector("#cx-tools .cdx-toggle-button"));
      return {
        sheets: [...document.querySelectorAll("link[data-codex]")].map((l) => !!l.sheet).join(","),
        progressive: cs.getPropertyValue("--color-progressive").trim(), base: cs.getPropertyValue("--color-base").trim(),
        radius: any.borderTopLeftRadius, minH: any.minHeight, weight: any.fontWeight,
        icons: document.querySelectorAll("#cx-tools .cdx-icon svg path").length,
        title: getComputedStyle(document.querySelector(".cx-title")).fontFamily, bg: getComputedStyle(document.getElementById("cx-side")).backgroundColor,
        pubCls: document.getElementById("cx-publish").className,
      };
    });
    ok(cx.sheets === "true,true" && cx.progressive === "#36c" && cx.base === "#202122", "Codex's token and component style sheets are loaded (progressive #36c, text #202122)", cx);
    ok(cx.radius === "2px" && cx.minH === "32px" && cx.weight === "700", "a Codex button here has Codex's shape: 2 px corners, 32 px minimum, bold label", cx);
    ok(cx.icons >= 6 && /Libertine|Georgia|serif/.test(cx.title) && cx.bg === "rgb(255, 255, 255)", "Codex icons in the toolbar, serif title, light surface", cx);
    ok(/cdx-button--action-progressive/.test(cx.pubCls) && /cdx-button--weight-primary/.test(cx.pubCls) && await ev(() => document.querySelectorAll("#cx-app .cdx-button--weight-primary").length === 1), "exactly one primary button on the page: Publish changes");
    // Tabs.
    await ev(() => document.getElementById("cx-tab-list").click()); await T.sleep(200);
    ok(await tab() === "cx-tab-list" && await ev(() => !document.getElementById("cx-panel-list").hidden && document.getElementById("cx-panel-photo").hidden), "the List tab shows the photo list");
    await key("t");
    ok(await tab() === "cx-tab-photo", "T goes to the next tab (Photo)");
    await key("t"); await key("t");
    ok(await tab() === "cx-tab-edits", "…Map, Edits");
    await shot("14a-codex-edits");
    await p.keyboard.down("Shift"); await p.keyboard.press("T"); await p.keyboard.up("Shift"); await T.sleep(300);
    ok(await tab() === "cx-tab-map", "⇧T goes back (Map)");
    const lvl = await ev(() => { const r = document.querySelector('input[type=radio][data-pref="clutter"]:checked'); return r && r.value; });
    ok(lvl === await ev(() => LOS.prefs.get("clutter")), "Map tab: the display level radio shows the current level", lvl);
    await ev(() => document.querySelector('input[type=radio][data-pref="clutter"][value="quiet"]').click()); await T.sleep(500);
    ok(await ev(() => LOS.prefs.get("clutter") === "quiet" && document.documentElement.getAttribute("data-clutter") === "quiet"), "…and choosing Quiet there changes the map");
    ok(await ev(() => { const b = document.querySelector('#cx-display [data-arg="quiet"]'); return b.classList.contains("cdx-toggle-button--toggled-on") && b.getAttribute("aria-pressed") === "true"; }), "the Display group on the map follows (Codex toggled-on state)");
    await shot("14b-codex-map");
    await key("3");
    // Master and detail: a click on a row opens the Photo tab.
    await ev(() => document.getElementById("cx-tab-list").click()); await T.sleep(200);
    await ev(() => { const rows = document.querySelectorAll("#tray-items .titem"); (rows[1].querySelector(".tt") || rows[1]).click(); }); await T.sleep(700);
    ok(await tab() === "cx-tab-photo" && await ev(() => { const i = document.getElementById("inspector"); return !i.classList.contains("empty") && i.getBoundingClientRect().width > 250 && i.querySelectorAll(".cx-loc").length === 2 && i.querySelectorAll(".cx-loc .cdx-info-chip").length === 2 && i.querySelectorAll(".insp-loc.cdx-button").length === 2; }), "a click on a photo in the list opens the Photo tab: two labelled location fields, each with a status chip and a Codex button");
    await shot("14c-codex-photo");
    await ev(() => document.querySelector('.cx-back [data-cx-tab="list"]').click()); await T.sleep(200);
    ok(await tab() === "cx-tab-list", "Back to list returns");
    // A tool shows its instruction as a message with Cancel.
    await key("q", 400);
    ok(await ev(() => { const m = document.querySelector("#cx-hint .cdx-message"); return !!m && /Camera location/.test(m.textContent) && !!m.querySelector('[data-cmd="tool.browse"]'); }), "placing shows a Codex message with the instruction and a Cancel button");
    await shot("14d-codex-hint");
    await ev(() => document.querySelector('#cx-hint [data-cmd="tool.browse"]').click()); await T.sleep(300);
    ok(await ev(() => !LOS.edit.isPlacing() && !document.querySelector("#cx-hint .cdx-message")), "Cancel stops the tool and the message goes");
    // Move points, chosen by the user, explains itself; edit mode that a placement switched on does not.
    await ev(() => document.querySelector('#cx-tools [data-cmd="edit.toggle"]').click()); await T.sleep(300);
    ok(await ev(() => LOS.edit.isActive() && /Move points/.test((document.querySelector("#cx-hint .cdx-message") || {}).textContent || "") && document.querySelector('#cx-tools [data-cmd="edit.toggle"]').classList.contains("cdx-toggle-button--toggled-on")), "Move points from the toolbar: toggled on, with its instruction as a message");
    await ev(() => document.querySelector('#cx-tools [data-cmd="edit.toggle"]').click()); await T.sleep(300);
    ok(await ev(() => !LOS.edit.isActive() && !document.querySelector("#cx-hint .cdx-message")), "switching Move points off removes the message");
    // Toasts are Codex toasts, bottom centre.
    await ev(() => LOS.ui.toast("A short note", { kind: "ok" })); await T.sleep(300);
    const tb = await ev(() => { const t = document.querySelector("#cx-toasts .cdx-toast"); if (!t) return null; const r = t.getBoundingClientRect(); return { mid: Math.round(r.left + r.width / 2), w: innerWidth, bottom: Math.round(innerHeight - r.bottom), msg: !!t.querySelector(".cdx-message--success") }; });
    ok(tb && Math.abs(tb.mid - tb.w / 2) < 4 && tb.bottom < 60 && tb.msg, "a toast is a Codex toast at the bottom centre", tb);
    await shot("14e-codex-toast");
    // The review can be switched off; then Publish saves at once (stubbed here).
    await key("e", 400);
    const pc = await free(0.42, 0.44);
    await p.mouse.click(pc.x, pc.y); await T.sleep(600);
    ok(await ev(() => LOS.store.dirtyRecs().length === 1 && /Publish 1 change/.test(document.getElementById("cx-publish").textContent) && !document.getElementById("cx-publish").disabled && document.getElementById("cx-edits-n").textContent === "1"), "an unpublished change: Publish says so and the Edits tab counts it");
    ok(await ev(() => !document.querySelector("#cx-hint .cdx-message")), "after a placement no instruction stays over the map");
    await ev(() => LOS.ui.run("save")); await T.sleep(400);
    const rv = await ev(() => { const d = document.getElementById("cx-review"); return { show: d.classList.contains("show"), items: d.querySelectorAll(".cx-ritem").length, text: (d.querySelector(".cx-ritem ul") || {}).textContent, dialog: !!d.querySelector('.cdx-dialog[role="dialog"]') }; });
    ok(rv.show && rv.items === 1 && /Subject location/.test(rv.text) && rv.dialog, "the review lists the photo and which location changed", rv);
    await shot("14f-codex-review");
    await key("Escape", 300);
    ok(await ev(() => !document.getElementById("cx-review").classList.contains("show") && LOS.store.dirtyRecs().length === 1), "Esc closes the review; nothing was published");
    await ev(() => LOS.ui.run("save")); await T.sleep(300);
    await ev(() => { document.getElementById("cx-review-skip").click(); document.querySelector("#cx-review [data-cx='publish']").click(); });
    await p.waitForFunction(() => LOS.store.dirtyRecs().length === 0, { timeout: 15000 }).catch(() => {});
    ok(await ev(() => LOS.store.dirtyRecs().length === 0 && LOS.prefs.get("reviewSkip") === true), "“Don't show this review again” + Publish: saved (stub) and remembered");
    ok(p._blocked.length === 0, "no write reached the network guard", p._blocked);
    await ev(() => LOS.prefs.set("reviewSkip", false));
    await key("Escape"); await key("Escape"); await key("Escape");
    ok(await ev(() => LOS.tray.isOpen() && LOS.tray.visibleUrls().length > 0), "Esc never empties the list");
    const lay = await ev(() => { const r = (id) => { const b = document.getElementById(id).getBoundingClientRect(); return [Math.round(b.left), Math.round(b.right), Math.round(b.top), Math.round(b.bottom)]; }; return { side: r("cx-side"), map: r("map"), tools: r("cx-tools"), head: r("cx-head") }; });
    ok(lay.side[1] <= lay.map[0] && lay.tools[3] <= lay.map[2] && lay.head[3] <= lay.tools[2], "header, toolbar, sidebar and map do not overlap", lay);
    await ev(() => { document.getElementById("cx-tab-list").click(); LOS.tray.selectPhoto(LOS.tray.visibleUrls()[0], { preview: true, scroll: true }); });
    await T.sleep(400);
    await shot("14g-codex");
  }

  // ---- Design switch ---------------------------------------------------------------------------
  const others = await ev(() => LOS.ui.DESIGNS.map((d) => ({ id: d.id, ok: LOS.ui.available(d.id) })));
  for (const d of others.filter((d) => d.id !== ui)) {
    const was = await ev(() => ({ ui: LOS.ui.current(), sel: LOS.tray.getSelectedUrl(), n: LOS.tray.visibleUrls().length }));
    await ev((id) => LOS.ui.run("design.set", id), d.id); await T.sleep(1500);
    if (d.ok) {
      ok(await ev((id) => LOS.ui.current() === id && new URLSearchParams(location.search).get("ui") === (id === "classic" ? null : id), d.id), `live switch to ${d.id} (URL follows)`);
      ok(await ev((w) => LOS.tray.isOpen() && LOS.tray.getSelectedUrl() === w.sel && LOS.tray.visibleUrls().length === w.n, was), "…the list and the selection survive the switch");
      ok(p._errors.filter((e) => !/favicon/.test(e)).length === 0, "…without errors", p._errors);
      await shot(`15-switched-to-${d.id}`);
    } else {
      ok(await ev((u) => LOS.ui.current() === u, was.ui), `${d.id} is not released yet: the switch says so and stays`);
    }
  }
  await ev((u) => LOS.ui.run("design.set", u), ui); await T.sleep(1200);
  ok(await ev((u) => LOS.ui.current() === u, ui), `back to ${ui}`);
  await shot("16-back");

  // ---- Remembered across a reload ---------------------------------------------------------------
  await ev(() => { LOS.prefs.set("clutter", "quiet"); for (let i = 0; i < 60 && LOS.store.dirtyRecs().length; i++) LOS.edit.undo(); });
  await T.sleep(700);
  await p.goto(`${root}${HASH}`, { waitUntil: "domcontentloaded" });
  await T.waitForApp(p);
  await T.sleep(1200);
  ok(await ev((u) => LOS.ui.current() === u && LOS.prefs.get("clutter") === "quiet", ui), "the design and the map level are remembered without a URL parameter");
  ok(await ev(() => !document.getElementById("coach").classList.contains("show")), "the intro does not come back");
  await shot("17-reloaded");

  console.log(`\n[result] ${ui}: ${pass} passed, ${fail} failed`);
  T.report(p, out);
}, { limitMs: 330000 });
