/* Regression: the things that worked in 1.5.0 must still work, in any design.

     node tools/test/regress.js <outdir> <classic|modern|codex> [WxH]

   Covers the paths the feature test does not: dragging points, double-click
   to add a subject, selecting an area, the right-click menus, placing from
   the gallery, a basemap switch under each map level, a save that FAILS
   (stubbed), every key of the 1.5.0 README, typing in a text field, and
   coming from 1.5.0's stored state. Nothing is sent to Wikimedia. */
"use strict";
const T = require("./lib");

const out = process.argv[2] || "regress";
const ui = process.argv[3] || "classic";
const [W, H] = (process.argv[4] || "1440x900").split("x").map(Number);
const HASH = "#map=16.50/36.32068/5.73598/-20.0/50";

let pass = 0, fail = 0;
const ok = (cond, what, extra) => {
  if (cond) { pass++; console.log(`  ok   ${what}`); }
  else { fail++; console.log(`  FAIL ${what}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ""}`); }
};

T.run(async ({ browser, base }) => {
  const p = await T.page(browser, { width: W, height: H });
  const ev = (fn, ...a) => p.evaluate(fn, ...a);
  const key = async (k, wait = 350) => {
    if (k.startsWith("Shift+")) { await p.keyboard.down("Shift"); await p.keyboard.press(k.slice(6)); await p.keyboard.up("Shift"); }
    else await p.keyboard.press(k);
    await T.sleep(wait);
  };
  const shot = (n) => T.shot(p, `${out}/${n}`);
  p.on("dialog", (d) => d.accept().catch(() => {})); // "remove all entries?" etc.

  // ================= 1. Coming from 1.5.0 ==================================================
  console.log("[part] upgrade from 1.5.0 state");
  await p.goto(`${base}versions/1.5.0/${HASH}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await T.waitForApp(p, { needPhotos: true });
  await T.sleep(2500);
  const old = await ev(() => {
    const urls = [...LOS.store.index.keys()].slice(0, 9);
    LOS.tray.addToTray(urls);
    LOS.tray.hidePhoto(urls[8]);
    LOS.tray.selectPhoto(urls[2], { preview: true, scroll: true });
    document.querySelector('#los-seg [data-los="los"]').click();
    const sel = document.getElementById("basemap-sel");
    sel.value = "outdoors-v12"; sel.dispatchEvent(new Event("change", { bubbles: true }));
    LOS.settings.layers.cones.pxSize = 33;
    LOS.persist.save ? LOS.persist.save() : LOS.persist.saveDebounced();
    return { n: urls.length, sel: urls[2], hidden: urls[8] };
  });
  await T.sleep(2500);
  const stored15 = await ev(() => localStorage.getItem("los-state-v1"));
  ok(!!stored15 && /outdoors/.test(stored15), "1.5.0 stored its state");
  await p.goto(`${base}?ui=${ui}${HASH}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await T.waitForApp(p, { needPhotos: true });
  await T.sleep(3000);
  ok(p._errors.filter((e) => !/favicon/.test(e)).length === 0, "the new version boots on 1.5.0's state without errors", p._errors);
  ok(await ev(() => LOS.settings.basemap === "outdoors-v12" && LOS.settings.filters.los === "los" && LOS.settings.layers.cones.pxSize === 33), "basemap, filter and layer settings carried over");
  ok(await ev((o) => LOS.tray.isHidden(o.hidden), old), "hidden photos carried over");
  ok(await ev(() => document.querySelector('#los-seg [data-los="los"]').classList.contains("on") && document.querySelector('[data-basemap="outdoors-v12"]').classList.contains("on")), "the settings controls show the carried-over values");
  ok(await ev(() => LOS.panel.filtersActive()), "an active filter is flagged");
  await shot("01-upgraded");
  // back to defaults for the rest
  await ev(() => { document.getElementById("f-reset").click(); document.querySelector('[data-basemap="satellite-streets-v12"]').click(); LOS.tray.restoreAllHidden?.(); });
  await T.sleep(3500);
  await ev(() => { const c = document.querySelector("#coach .co-x"); if (c) c.click(); });

  // ================= 2. Editing by hand ====================================================
  console.log("[part] drag, double-click, undo keys");
  const mapBox = await ev(() => { const r = LOS.mapView.map.getContainer().getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
  /** A photo whose dot is on screen, not under chrome, and on top. */
  const findDot = (want) => ev((want) => {
    const m = LOS.mapView.map, box = m.getContainer().getBoundingClientRect();
    for (const u of LOS.store.index.keys()) {
      const r = LOS.store.get(u);
      if (want === "camOnly" ? !(r.cam && !r.obj) : !(r.cam && r.obj)) continue;
      const q = m.project(r.cam), x = box.left + q.x, y = box.top + q.y;
      if (x < box.left + 60 || y < box.top + 110 || x > box.right - 60 || y > box.bottom - 60) continue;
      const el = document.elementFromPoint(x, y);
      if (!el || !el.closest(".mapboxgl-canvas-container, .mapboxgl-canvas")) continue;
      const f = LOS.mapView.topFeatureAt({ x: q.x, y: q.y }, 1);
      if (f && f.properties.url === u && f.layer.id === "cameras") return { x, y, url: u, cam: r.cam };
    }
    return null;
  }, want);

  const dot = await findDot("both");
  ok(!!dot, "found a camera dot to drag");
  if (dot) {
    await key("Shift+E");
    ok(await ev(() => LOS.edit.isActive()), "⇧E switches edit mode on");
    await p.mouse.move(dot.x, dot.y); await T.sleep(250);
    await p.mouse.down(); await T.sleep(120);
    await p.mouse.move(dot.x + 30, dot.y + 12, { steps: 6 }); await T.sleep(120);
    await p.mouse.move(dot.x + 70, dot.y + 30, { steps: 6 }); await T.sleep(150);
    await p.mouse.up(); await T.sleep(700);
    ok(await ev((d) => { const r = LOS.store.get(d.url); return LOS.edit.editCount() === 1 && (r.cam[0] !== d.cam[0] || r.cam[1] !== d.cam[1]); }, dot), "dragging a camera dot moves it and records one edit");
    await shot("02-dragged");
    await p.keyboard.down("Meta"); await p.keyboard.press("z"); await p.keyboard.up("Meta"); await T.sleep(400);
    ok(await ev((d) => { const r = LOS.store.get(d.url); return r.cam[0] === d.cam[0] && r.cam[1] === d.cam[1]; }, dot), "⌘Z undoes the drag");
    await p.keyboard.down("Meta"); await p.keyboard.down("Shift"); await p.keyboard.press("z"); await p.keyboard.up("Shift"); await p.keyboard.up("Meta"); await T.sleep(400);
    ok(await ev((d) => { const r = LOS.store.get(d.url); return r.cam[0] !== d.cam[0]; }, dot), "⇧⌘Z redoes it");
    await key("a");
    ok(await ev(() => LOS.store.dirtyRecs().length === 0), "A undoes again: nothing unsaved");
    await key("Shift+E");
    ok(await ev(() => !LOS.edit.isActive()), "⇧E switches edit mode off");
  }

  const lone = await findDot("camOnly");
  if (lone) {
    await key("Shift+E");
    await p.mouse.click(lone.x, lone.y, { clickCount: 2, delay: 40 }); await T.sleep(900);
    const st = await ev((d) => ({ placing: LOS.edit.isPlacing(), kind: LOS.edit.placingKind(), obj: !!LOS.store.get(d.url).obj }), lone);
    ok(st.placing ? st.kind === "object" : st.obj, "double-click on a camera-only dot starts adding its subject", st);
    if (st.placing) { await key("Escape"); }
    await ev(() => { for (let i = 0; i < 60 && LOS.edit.canUndo(); i++) LOS.edit.undo(); if (LOS.edit.isActive()) LOS.edit.toggleEditMode(); });
  } else console.log("  note no camera-only dot in view: double-click path not exercised");

  // ================= 3. Select an area ======================================================
  console.log("[part] select an area");
  await ev(() => { LOS.tray.closeTray(); LOS.ui.run("select.area"); });
  await T.sleep(400);
  ok(await ev(() => LOS.select.isActive()), "the select tool starts");
  const pts = [[0.34, 0.3], [0.62, 0.3], [0.62, 0.62], [0.34, 0.62]].map(([fx, fy]) => ({ x: mapBox.x + mapBox.w * fx, y: mapBox.y + mapBox.h * fy }));
  for (const q of pts.slice(0, 3)) {
    const under = await ev((q) => { const e = document.elementFromPoint(q.x, q.y); return e ? (e.id || e.className || e.tagName) : null; }, q);
    await p.mouse.click(q.x, q.y); await T.sleep(600);
    console.log(`  note click at ${Math.round(q.x)},${Math.round(q.y)} on "${under}" → ${await ev(() => LOS.select.pointCount())} points, list open: ${await ev(() => LOS.tray.isOpen())}`);
  }
  await shot("03-selecting");
  await p.mouse.click(pts[3].x, pts[3].y, { clickCount: 2, delay: 40 }); await T.sleep(1500);
  const selN = await ev(() => ({ open: LOS.tray.isOpen(), n: LOS.tray.visibleUrls().length, active: LOS.select.isActive() }));
  ok(selN.open && selN.n > 3 && !selN.active, "three clicks and a double-click put the photos of the area in the list", selN);
  await shot("04-selected-area");

  // ================= 4. Keys of the 1.5.0 README ==============================================
  console.log("[part] keys");
  const list = await ev(() => LOS.tray.visibleUrls());
  await ev((u) => LOS.tray.selectPhoto(u, { preview: true, scroll: true }), list[0]);
  await key("ArrowDown"); ok(await ev((l) => LOS.tray.getSelectedUrl() === l[1], list), "↓ walks the list");
  await key("s"); ok(await ev((l) => LOS.tray.getSelectedUrl() === l[2], list), "S walks the list");
  await key("ArrowUp"); await key("w"); ok(await ev((l) => LOS.tray.getSelectedUrl() === l[0], list), "↑ and W walk back");
  const c0 = await ev(() => { const c = LOS.mapView.map.getCenter(); return [c.lng, c.lat]; });
  await ev((l) => { const u = l.find((x) => { const r = LOS.store.get(x); return r.cam && r.obj; }) || l[0]; LOS.tray.selectPhoto(u, { preview: true, scroll: true }); }, list);
  await key("f", 1800);
  ok(await ev((c) => { const n = LOS.mapView.map.getCenter(); return Math.abs(n.lng - c[0]) + Math.abs(n.lat - c[1]) > 1e-6; }, c0), "F flies to the selected photo");
  await key("c"); ok(await ev(() => LOS.edit.placingKind() === "camera"), "C starts placing the camera");
  await key("Escape"); ok(await ev(() => !LOS.edit.isPlacing()), "Esc cancels placing");
  await key("o"); ok(await ev(() => LOS.edit.placingKind() === "object"), "O starts placing the subject");
  await key("Escape");
  await ev(() => { if (LOS.edit.isActive()) LOS.edit.toggleEditMode(); });
  await key("Space", 2200);
  ok(await ev(() => LOS.viewer.isModalOpen()), "Space opens the photo big");
  await p.keyboard.down("h"); await T.sleep(500);
  ok(await ev(() => document.getElementById("modal").classList.contains("peek")), "holding H peeks at the map behind the photo");
  await p.keyboard.up("h"); await T.sleep(400);
  ok(await ev(() => LOS.viewer.isModalOpen() && !document.getElementById("modal").classList.contains("peek")), "releasing H returns to the photo");
  const selBefore = await ev(() => LOS.tray.getSelectedUrl());
  await key("ArrowDown", 1500);
  ok(await ev((b) => LOS.viewer.isModalOpen() && LOS.tray.getSelectedUrl() !== b, selBefore), "↓ with the photo open big: the big photo follows");
  // The Esc order: viewer → deselect → list
  await key("Escape", 500); ok(await ev(() => !LOS.viewer.isModalOpen() && !!LOS.tray.getSelectedUrl()), "Esc 1: closes the viewer, keeps the selection");
  await key("Escape", 500); ok(await ev(() => !LOS.tray.getSelectedUrl() && LOS.tray.isOpen()), "Esc 2: deselects, keeps the list");
  await key("ArrowDown", 500); ok(await ev(() => !!LOS.tray.getSelectedUrl()), "↓ after deselecting resumes in the list");
  await key("Escape", 400);
  const afterEsc = await ev(() => LOS.tray.isOpen());
  await key("Escape", 500);
  console.log(`  note Esc with nothing selected: list ${await ev(() => LOS.tray.isOpen()) ? "stays" : "closes"} (design policy)`);
  if (ui === "classic") ok(afterEsc && await ev(() => !LOS.tray.isOpen()), "Classic: Esc 3 closes the list (as in 1.5.0)");
  await ev((l) => { if (!LOS.tray.isOpen()) LOS.tray.addToTray(l); }, list);
  await T.sleep(600);

  // Typing in a text field must not trigger keys.
  const lvl = await ev(() => LOS.prefs.get("clutter"));
  const typeIn = async (sel, label) => {
    const has = await ev((s) => { const e = document.querySelector(s); if (!e) return false; const r = e.getBoundingClientRect(); return r.width > 0; }, sel);
    if (!has) { console.log(`  note ${label}: not visible in this design, skipped`); return; }
    await ev((s) => document.querySelector(s).focus(), sel);
    await p.keyboard.type("ng1p?qe", { delay: 30 }); await T.sleep(500);
    ok(await ev((l) => LOS.prefs.get("clutter") === l && LOS.prefs.get("hoverPreview") === true && !LOS.help.isOpen() && !LOS.edit.isPlacing() && !document.getElementById("gallery").classList.contains("show"), lvl), `typing in the ${label} triggers no shortcut`);
    await ev((s) => { const e = document.querySelector(s); e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); e.blur(); }, sel);
  };
  await typeIn("#cat-search", "category search");
  await typeIn(".mapboxgl-ctrl-geocoder input", "place search");
  await ev(() => document.activeElement && document.activeElement.blur());

  // ================= 5. Right-click =============================================================
  console.log("[part] right-click menus");
  const empty = await ev((b) => {
    for (let i = 0; i < 60; i++) {
      const x = b.x + b.w * (0.22 + (i % 8) * 0.03), y = b.y + b.h * (0.2 + Math.floor(i / 8) * 0.05);
      const el = document.elementFromPoint(x, y);
      if (el && el.closest(".mapboxgl-canvas-container, .mapboxgl-canvas") && !LOS.mapView.topFeatureAt({ x: x - b.x, y: y - b.y }, 8)) return { x, y };
    }
    return { x: b.x + b.w * 0.28, y: b.y + b.h * 0.75 };
  }, mapBox);
  await p.mouse.click(empty.x, empty.y, { button: "right" }); await T.sleep(500);
  const m1 = await ev(() => { const e = document.getElementById("ctxmenu"); const r = e.getBoundingClientRect(); return { shown: getComputedStyle(e).display !== "none", links: e.querySelectorAll("a").length, in: r.right <= innerWidth && r.bottom <= innerHeight && r.left >= 0 && r.top >= 0 }; });
  ok(m1.shown && m1.links >= 8 && m1.in, "right-click on the map: the services menu, inside the window", m1);
  await key("Escape");
  const dot2 = await findDot("both");
  if (dot2) {
    await p.mouse.click(dot2.x, dot2.y, { button: "right" }); await T.sleep(600);
    const acts = await ev(() => [...document.querySelectorAll("#ctxmenu button.cm-item")].map((b) => b.getAttribute("data-act")));
    ok(["open", "related", "camera", "object"].every((a) => acts.includes(a)), "right-click on a photo: the photo menu", acts);
    await shot("05-photo-menu");
    await ev(() => document.querySelector('#ctxmenu button[data-act="camera"]').click()); await T.sleep(500);
    ok(await ev((d) => LOS.edit.placingKind() === "camera" && LOS.tray.getSelectedUrl() === d.url, dot2), "…its “camera location” item starts placing for that photo");
    await key("Escape");
    await ev(() => { if (LOS.edit.isActive()) LOS.edit.toggleEditMode(); });
  }

  // ================= 6. Placing from the gallery ================================================
  console.log("[part] gallery");
  await ev((l) => { const u = l.find((x) => { const r = LOS.store.get(x); return r.cam && r.obj; }) || l[0]; LOS.tray.selectPhoto(u, { preview: true }); LOS.gallery.openFor(LOS.store.get(u).title); }, list);
  await p.waitForFunction(() => document.querySelectorAll("#g-grid .gtile").length > 0, { timeout: 25000 }).catch(() => {});
  await T.sleep(1500);
  const tile = await ev(() => { const t = document.querySelector("#g-grid .gtile"); if (!t) return null; const r = t.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2, n: document.querySelectorAll("#g-grid .gtile").length }; });
  ok(!!tile, "the gallery lists related photos", tile);
  await shot("06-gallery");
  if (tile) {
    await p.mouse.move(tile.x, tile.y, { steps: 3 }); await T.sleep(400);
    await key("q", 900);
    const g1 = await ev(() => ({ parked: LOS.gallery.isParked(), placing: LOS.edit.placingKind(), shown: document.getElementById("gallery").classList.contains("show") }));
    ok(g1.parked && g1.placing === "camera" && !g1.shown, "Q on a hovered gallery photo: the gallery steps aside for placing", g1);
    const q = await ev((b) => { for (let i = 0; i < 30; i++) { const x = b.x + b.w * (0.4 + (i % 6) * 0.03), y = b.y + b.h * (0.5 + Math.floor(i / 6) * 0.03); const el = document.elementFromPoint(x, y); if (el && el.closest(".mapboxgl-canvas-container, .mapboxgl-canvas")) return { x, y }; } return null; }, mapBox);
    await p.mouse.click(q.x, q.y); await T.sleep(1500);
    const g2 = await ev(() => ({ shown: document.getElementById("gallery").classList.contains("show"), edits: LOS.edit.editCount() }));
    ok(g2.shown && g2.edits >= 1, "after the map click the gallery comes back, with the edit recorded", g2);
    await ev(() => LOS.gallery.close());
  }

  // ================= 7. A save that fails (stubbed) ===========================================
  console.log("[part] failing save (stub)");
  await ev(() => {
    window.__stubbed = [];
    const real = window.fetch;
    window.fetch = async (input, init = {}) => {
      const u = String(input && input.url ? input.url : input);
      const h = init.headers || {};
      const method = (init.method || "GET").toUpperCase();
      if (!(h.Authorization || h.authorization) && method === "GET") return real(input, init);
      window.__stubbed.push(`${method} ${u.slice(0, 80)}`);
      if (method === "PUT") return new Response(JSON.stringify({ httpCode: 403, messageTranslations: { en: "stub: not allowed" } }), { status: 403, headers: { "Content-Type": "application/json" } });
      const body = /meta=tokens/.test(u) ? { query: { tokens: { csrftoken: "stub" } } } : /wbgetentities/.test(u) ? { entities: {} } : { source: "{{Information}}\n", latest: { id: 1 } };
      return new Response(JSON.stringify(body), { status: 200, headers: { "Content-Type": "application/json" } });
    };
    LOS.auth.hasSession = () => true;
    LOS.auth.getToken = async () => "STUB-NOT-A-TOKEN";
    LOS.save.saveEdits();
  });
  await T.sleep(2500);
  const f1 = await ev(() => ({ dirty: LOS.store.dirtyRecs().length, failBtn: getComputedStyle(document.getElementById("fail-btn")).display !== "none", n: document.getElementById("fail-btn").textContent }));
  ok(f1.dirty >= 1 && f1.failBtn, "a failed save keeps the edit and shows the “failed” button", f1);
  await ev(() => { if (!document.getElementById("savefail").classList.contains("show")) document.getElementById("fail-btn").click(); }); await T.sleep(500);
  const f2 = await ev(() => { const e = document.getElementById("savefail"); const r = e.getBoundingClientRect(); return { shown: e.classList.contains("show"), items: e.querySelectorAll(".sf").length, in: r.left >= 0 && r.right <= innerWidth + 1 && r.bottom <= innerHeight + 1 && r.width > 200 }; });
  ok(f2.shown && f2.items >= 1 && f2.in, "the failed-saves list opens, inside the window, with the entry", f2);
  await shot("07-failed-save");
  ok(p._blocked.length === 0, "no write reached the network guard", p._blocked);
  await ev(() => { document.getElementById("savefail-clear").click(); document.getElementById("savefail-close").click(); for (let i = 0; i < 60 && LOS.edit.canUndo(); i++) LOS.edit.undo(); if (LOS.edit.isActive()) LOS.edit.toggleEditMode(); });

  // ================= 8. Basemap switch under each map level ====================================
  console.log("[part] basemap × map level");
  const drawn = () => ev(() => { const m = LOS.mapView.map; return new Set(m.queryRenderedFeatures({ layers: ["cameras", "objects", "lines", "cones"].filter((l) => m.getLayer(l)) }).map((f) => f.properties.url)).size; });
  await ev((l) => { const u = l.find((x) => { const r = LOS.store.get(x); return r.cam && r.obj; }) || l[0]; LOS.tray.selectPhoto(u, { preview: true }); LOS.locate.flyTo(); }, list);
  await T.sleep(1800);
  await key("1", 900);
  const nf0 = await drawn();
  await ev(() => document.querySelector('[data-basemap="dark-v11"]').click());
  await p.waitForFunction(() => LOS.mapView.map.isStyleLoaded() && LOS.mapView.map.getLayer("cameras"), { timeout: 30000 }).catch(() => {});
  await T.sleep(3500);
  const nf1 = await drawn();
  ok(nf0 === 1 && nf1 === 1, "focus survives a basemap switch (still only the selected photo)", { nf0, nf1 });
  await shot("08-focus-dark");
  await key("2", 900);
  await ev(() => document.querySelector('[data-basemap="satellite-streets-v12"]').click());
  await p.waitForFunction(() => LOS.mapView.map.isStyleLoaded() && LOS.mapView.map.getLayer("cameras"), { timeout: 30000 }).catch(() => {});
  await T.sleep(3500);
  const quietOk = await ev(() => { const m = LOS.mapView.map; const v = m.getPaintProperty("cameras", "circle-radius"); return JSON.stringify(v).includes("feature-state") || JSON.stringify(v).includes("0.42") || Array.isArray(v); });
  ok(quietOk && await ev(() => LOS.mapView.clutter() === "quiet"), "quiet survives a basemap switch (reduced styling re-applied)");
  await shot("09-quiet-after-switch");
  await key("3", 600);

  // ================= 9. 1.5.0 still runs on the new state =======================================
  console.log("[part] back to 1.5.0");
  const before = p._errors.length;
  await ev(() => { LOS.tray.closeTray(); });
  await p.goto(`${base}versions/1.5.0/${HASH}`, { waitUntil: "domcontentloaded", timeout: 60000 });
  await T.waitForApp(p, { needPhotos: true });
  await T.sleep(2000);
  ok(p._errors.slice(before).filter((e) => !/favicon/.test(e)).length === 0 && await ev(() => LOS.version.VERSION === "1.5.0" && !!document.getElementById("panel")), "the archived 1.5.0 still boots after the new version wrote its state", p._errors.slice(before));
  ok(await ev(() => !!localStorage.getItem("los-prefs-v3")), "…and the new settings survive under their own key");

  console.log(`\n[result] ${ui}: ${pass} passed, ${fail} failed`);
  T.report(p, out);
}, { limitMs: 420000 });
