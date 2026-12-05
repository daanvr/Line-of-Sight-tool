/* Check the phone layout of a design with TOUCH EMULATION (a phone-sized
   viewport that reports touch; taps, drags and holds are sent as touch
   events). This is not a real phone: no real fingers, no browser bars, no
   notch.

     node tools/test/phone.js <outdir> <classic|modern|codex> [WxH]

   Saving is exercised with STUBS only (see features.js). */
"use strict";
const T = require("./lib");

const out = process.argv[2] || "phone";
const ui = process.argv[3] || "classic";
const [W, H] = (process.argv[4] || "390x844").split("x").map(Number);
const HASH = "#map=16.50/36.32068/5.73598/-20.0/50";
const DEFAULTS = {
  classic: { cross: true, hold: false, joy: false, zoombar: true },
  modern: { cross: false, hold: true, joy: true, zoombar: true },
  codex: { cross: true, hold: false, joy: false, zoombar: true },
};

let pass = 0, fail = 0;
const ok = (cond, what, extra) => {
  if (cond) { pass++; console.log(`  ok   ${what}`); }
  else { fail++; console.log(`  FAIL ${what}${extra !== undefined ? ` — ${JSON.stringify(extra)}` : ""}`); }
};

T.run(async ({ browser, base, live }) => {
  const root = process.env.LOS_LIVE ? live : base;
  const p = await T.page(browser, { width: W, height: H, mobile: true, dpr: 2 });
  const url = `${root}?ui=${ui}${HASH}`;
  console.log(`[open] ${url}`);
  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await T.waitForApp(p, { needPhotos: false });
  await T.sleep(3000);
  const ev = (fn, ...a) => p.evaluate(fn, ...a);
  const shot = (n) => T.shot(p, `${out}/${n}`);
  const ts = p.touchscreen;
  const tap = async (x, y, wait = 350) => { await ts.tap(x, y); await T.sleep(wait); };
  /** Tap the middle of an element (by selector); false when it is not visible. */
  const tapEl = async (sel, wait = 400) => {
    const r = await ev((s) => {
      const el = document.querySelector(s);
      if (!el) return null;
      const b = el.getBoundingClientRect();
      if (!b.width || !b.height) return null;
      const x = b.left + b.width / 2, y = b.top + b.height / 2;
      const top = document.elementFromPoint(x, y);
      return { x, y, hit: !!top && (top === el || el.contains(top) || top.contains(el)), top: top ? `${top.tagName}#${top.id}.${String(top.className).slice(0, 40)}` : null };
    }, sel);
    if (!r) return false;
    if (!r.hit) console.log(`  note ${sel} is covered by ${r.top}`);
    await tap(r.x, r.y, wait);
    return r.hit;
  };
  /** A touch drag with real time between the steps. */
  const drag = async (x0, y0, x1, y1, { holdMs = 0, steps = 8, stepMs = 30, endMs = 60 } = {}) => {
    await ts.touchStart(x0, y0);
    if (holdMs) await T.sleep(holdMs);
    for (let i = 1; i <= steps; i++) {
      await ts.touchMove(x0 + ((x1 - x0) * i) / steps, y0 + ((y1 - y0) * i) / steps);
      await T.sleep(stepMs);
    }
    await T.sleep(endMs);
    await ts.touchEnd();
  };
  const rect = (sel) => ev((s) => {
    const el = document.querySelector(s);
    if (!el) return null;
    const b = el.getBoundingClientRect();
    return { x: b.left, y: b.top, w: b.width, h: b.height, r: b.right, b: b.bottom, cx: b.left + b.width / 2, cy: b.top + b.height / 2, shown: b.width > 0 && b.height > 0 && getComputedStyle(el).display !== "none" };
  }, sel);
  const screen = () => ev(() => LOS.phone.screen());
  const way = async (name, on) => { await ev((n, v) => LOS.phone.setWay(n, v), name, on); await T.sleep(250); };
  /** A point of the map that nothing covers, near the wanted fraction of the visible band. */
  const free = (fx, fy) => ev((fx, fy) => {
    const m = document.getElementById("map").getBoundingClientRect();
    const cs = getComputedStyle(document.getElementById("ph-app"));
    const top = m.top + parseFloat(cs.getPropertyValue("--ph-band-top")) + 64, bot = m.bottom - parseFloat(cs.getPropertyValue("--ph-band-bottom")) - 40;
    for (let i = 0; i < 90; i++) {
      const x = m.left + m.width * (fx + ((i % 6) - 2) * 0.04), y = top + (bot - top) * (((fy + Math.floor(i / 6) * 0.07) % 1 + 1) % 1);
      const el = document.elementFromPoint(x, y);
      if (el && el.classList.contains("mapboxgl-canvas")) return { x, y };
    }
    return null;
  }, fx, fy);

  // ---- The phone layout is mounted ---------------------------------------------------------
  const boot = await ev(() => ({
    form: document.documentElement.getAttribute("data-form"), ui: document.documentElement.getAttribute("data-ui"),
    app: !!document.getElementById("ph-app"), cls: (document.getElementById("ph-app") || {}).className,
    desk: !!document.querySelector("#cl-title, #mo-app, #cx-app"), phone: LOS.ui.isPhone(), active: LOS.phone.active(),
  }));
  ok(boot.form === "phone" && boot.ui === ui && boot.app && boot.active && !boot.desk && boot.cls.includes(`ph-${ui}`), `${ui}: the phone layout is mounted, not the desktop one`, boot);
  ok(await ev(() => document.getElementById("coach").classList.contains("show") && /\d \/ \d/.test(document.getElementById("coach").textContent)), "first visit: the phone intro shows");
  await shot("01-intro");
  for (let i = 0; i < 3; i++) await tapEl('#coach [data-co="next"]', 200);
  await tapEl('#coach [data-co="done"]', 300);
  ok(await ev((u) => !document.getElementById("coach").classList.contains("show") && LOS.prefs.get("introSeen")[`${u}-phone`] === true, ui), "intro walked through with taps and remembered (as the phone intro)");
  ok(await ev(() => LOS.prefs.get("clutter") === "focus"), "a phone starts in the Focus level");

  // ---- Layout: photo on top, map below, tabs in the thumb zone -------------------------------
  const strip = await rect("#ph-strip"), tabs = await rect("#ph-tabs"), mapR = await rect("#map");
  const cross0 = await ev(() => LOS.phone.crossPoint());
  ok(strip.shown && strip.y < 80 && strip.b <= mapR.y + cross0[1] - 40, "the photo is on top, the map (and its cross position) below it", { strip, cross: cross0 });
  const tabBtns = await ev(() => [...document.querySelectorAll("#ph-tabs .ph-tab")].map((b) => { const r = b.getBoundingClientRect(); return { w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), arg: b.getAttribute("data-arg") }; }));
  ok(tabBtns.length === 5 && tabBtns.every((b) => b.w >= 44 && b.h >= 44 && b.b <= H) && tabs.b <= H + 1 && tabs.y > H - 90, "five screens in a tab bar at the bottom, each at least 44 px", tabBtns);
  ok(await ev(() => document.getElementById("ph-strip").classList.contains("none") && !!document.querySelector('#ph-strip .ph-none [data-cmd="clutter.set"]')), "nothing selected: the photo area says so and offers to show photos");
  await tapEl('#ph-strip .ph-none [data-cmd="clutter.set"]', 1200);
  ok(await ev(() => LOS.prefs.get("clutter") === "explore"), "“Show photos” switches to the Explore level");
  await p.waitForFunction(() => LOS.store.index.size > 20, { timeout: 60000 }).catch(() => {});
  await T.sleep(1500);
  const w0 = await ev(() => LOS.phone.ways());
  ok(JSON.stringify(w0) === JSON.stringify(DEFAULTS[ui]), `${ui}: its own set of touch controls is on by default`, w0);

  // ---- A tap on a photo selects it (it never opens big) ----------------------------------------
  const dot = await ev(() => {
    const m = LOS.mapView.map, box = document.getElementById("map").getBoundingClientRect();
    for (const [u, r] of LOS.store.index) {
      if (!r.cam) continue;
      const pt = m.project(r.cam), x = box.left + pt.x, y = box.top + pt.y;
      const el = document.elementFromPoint(x, y);
      if (el && el.classList.contains("mapboxgl-canvas")) return { x, y, u };
    }
    return null;
  });
  if (dot) await tap(dot.x, dot.y, 900);
  ok(dot && await ev(() => !!LOS.tray.getSelectedUrl() && !document.getElementById("modal").classList.contains("show") && LOS.phone.screen() === "edit"), "a tap on a photo on the map selects it; the big view stays closed");
  ok(await ev(() => !document.getElementById("ph-strip").classList.contains("none") && document.querySelector("#ph-strip .ph-title").textContent.length > 2 && document.querySelectorAll("#ph-strip .ph-st").length === 2), "the selected photo shows on top with its title and the state of both locations");

  // ---- A list to work on --------------------------------------------------------------------------
  await ev(() => {
    const all = [...LOS.store.index.keys()];
    const both = all.filter((u) => { const r = LOS.store.get(u); return r.cam && r.obj; }).slice(0, 5);
    const half = all.filter((u) => { const r = LOS.store.get(u); return !(r.cam && r.obj); }).slice(0, 4);
    LOS.tray.addToTray([...both, ...half]);
    LOS.tray.selectPhoto(half[0], { scroll: true });
    window.__half = half; window.__both = both;
  });
  await T.sleep(900);
  await ev(() => LOS.phone.show("edit")); await T.sleep(500);
  await shot("02-edit");

  // ---- The crosshair and its two buttons -----------------------------------------------------------
  await way("cross", true);
  const near = (kind) => ev((k) => {
    const rec = LOS.store.get(LOS.tray.getSelectedUrl());
    const pos = k === "camera" ? rec.cam : rec.obj;
    if (!pos) return null;
    const pt = LOS.mapView.map.project(pos), c = LOS.phone.crossPoint();
    return { dx: Math.round(pt.x - c[0]), dy: Math.round(pt.y - c[1]) };
  }, kind);
  const crossShown = await ev(() => { const c = document.getElementById("ph-cross"); const r = c.getBoundingClientRect(); const m = document.getElementById("map").getBoundingClientRect(); return getComputedStyle(c).display !== "none" && Math.abs(r.left + r.width / 2 - (m.left + m.width / 2)) < 2; });
  ok(crossShown, "the cross is shown in the middle of the map");
  const placeBtns = await ev(() => [...document.querySelectorAll("#ph-act .ph-place")].map((b) => { const r = b.getBoundingClientRect(); const l = b.querySelector(".ph-l") || b; return { w: Math.round(r.width), h: Math.round(r.height), b: Math.round(r.bottom), t: b.textContent.trim(), cut: l.scrollWidth > l.clientWidth + 1 }; }));
  ok(placeBtns.length === 2 && placeBtns.every((b) => b.h >= 44 && b.w >= 88 && !b.cut && b.b <= tabs.y + 1) && /Camera/.test(placeBtns[0].t) && /Subject/.test(placeBtns[1].t), "two clear buttons, Camera here and Subject here, above the tab bar", placeBtns);
  await tapEl('#ph-act [data-arg="camera"]', 160);
  const fxCam = await ev(() => !!document.querySelector(".fx.fx-camera"));
  await T.sleep(500);
  const nc = await near("camera");
  ok(nc && Math.abs(nc.dx) <= 3 && Math.abs(nc.dy) <= 3, "Camera here: the camera lands under the cross", nc);
  ok(fxCam, "…with the camera confirmation");
  // Move the map (a touch pan), then the subject.
  const f0 = await free(0.5, 0.5);
  const c0 = await ev(() => LOS.mapView.map.getCenter().toArray());
  await drag(f0.x, f0.y, f0.x - 70, f0.y - 40, { steps: 10, stepMs: 35 });
  await T.sleep(900);
  const c1 = await ev(() => LOS.mapView.map.getCenter().toArray());
  ok(Math.abs(c1[0] - c0[0]) + Math.abs(c1[1] - c0[1]) > 1e-5, "a one-finger drag pans the map", { c0, c1 });
  await tapEl('#ph-act [data-arg="object"]', 160);
  const fxObj = await ev(() => !!document.querySelector(".fx.fx-subject"));
  await T.sleep(500);
  const no = await near("object");
  ok(no && Math.abs(no.dx) <= 3 && Math.abs(no.dy) <= 3, "Subject here: the subject lands under the cross", no);
  ok(fxObj, "…with the subject confirmation (a different one)");
  ok(await ev(() => !LOS.edit.isActive()), "placing does not leave the points draggable (edit mode goes off again)");
  ok(await ev(() => LOS.store.dirtyRecs().length === 1 && document.getElementById("ph-save").getAttribute("data-n") === "1" && document.querySelectorAll("#ph-strip .ph-st.edited").length === 2), "the photo shows both locations as changed; Save counts one photo");
  ok(await ev(() => /Save|Publish/.test(document.getElementById("ph-save").innerText)), "the Save button says what it does", await ev(() => document.getElementById("ph-save").innerText));
  await shot("03-placed");
  const e0 = await ev(() => LOS.edit.appliedCount());
  await tapEl("#ph-act .ph-undo", 400);
  ok(await ev((n) => LOS.edit.appliedCount() === n - 1, e0), "Undo is one tap away");
  await ev(() => LOS.edit.redo()); await T.sleep(300);

  // ---- Zoom bar -----------------------------------------------------------------------------------
  await way("zoombar", true);
  const zb = await rect("#ph-zoom");
  ok(zb.shown && zb.r >= W - 14 && zb.w >= 40 && zb.h >= 120, "a zoom bar along the right edge", zb);
  const z0 = await ev(() => LOS.mapView.map.getZoom());
  await drag(zb.cx, zb.cy + 30, zb.cx, zb.cy + 30 - 69, { steps: 6, stepMs: 30 });
  await T.sleep(500);
  const z1 = await ev(() => LOS.mapView.map.getZoom());
  ok(z1 - z0 > 1.1 && z1 - z0 < 1.9, "sliding up 69 px zooms in about a level and a half", { z0, z1 });
  await drag(zb.cx, zb.cy - 30, zb.cx, zb.cy - 30 + 69, { steps: 6, stepMs: 30 });
  await T.sleep(500);
  const z2 = await ev(() => LOS.mapView.map.getZoom());
  ok(Math.abs(z2 - z0) < 0.2, "sliding down the same distance zooms back out", { z0, z2 });

  // ---- Joystick -------------------------------------------------------------------------------------
  await way("joy", true);
  const joy = await rect("#ph-joy");
  ok(joy.shown && joy.w >= 80 && joy.b > H * 0.6 && joy.x < W * 0.4, "a joystick in the thumb zone", joy);
  const zj = [await ev(() => LOS.mapView.map.getZoom())];
  // A real tap takes about 60 ms. The emulation waits for the page between down
  // and up, and a map that is drawing can make that a second: send both at
  // once, with their own times, as a touch screen would report them.
  const cdpJ = await p.target().createCDPSession();
  const quickTap = async (x, y) => {
    const t = Date.now() / 1000, pt = [{ x, y, id: 0, radiusX: 4, radiusY: 4, force: 1 }];
    const a = cdpJ.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: pt, timestamp: t });
    const b = cdpJ.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [], timestamp: t + 0.06 });
    await a; await b;
  };
  for (let i = 0; i < 4; i++) {
    await quickTap(joy.cx, joy.cy);
    await T.sleep(500);
    await p.waitForFunction(() => !LOS.mapView.map.isMoving(), { timeout: 8000 }).catch(() => {});
    await T.sleep(300);
    zj.push(await ev(() => LOS.mapView.map.getZoom()));
  }
  ok(zj[1] - zj[0] > 1 && zj[2] - zj[1] > 1 && zj[3] - zj[2] > 1, "a tap on the joystick zooms in a step, three times", zj);
  ok(Math.abs(zj[4] - zj[0]) < 0.05, "the fourth tap returns to the zoom you started from", zj);
  const jc0 = await ev(() => LOS.mapView.map.getCenter().toArray());
  const tJ = Date.now();
  await ts.touchStart(joy.cx, joy.cy);
  for (let i = 1; i <= 5; i++) { await ts.touchMove(joy.cx + i * 30, joy.cy); await T.sleep(40); } // far beyond the pad
  const knob = await ev(() => { const k = document.querySelector("#ph-joy i").getBoundingClientRect(), j = document.getElementById("ph-joy").getBoundingClientRect(); return Math.round(k.left + k.width / 2 - (j.left + j.width / 2)); });
  await T.sleep(600);
  await ts.touchEnd();
  const secs = (Date.now() - tJ) / 1000;
  await T.sleep(300);
  const moved = await ev((c) => { const m = LOS.mapView.map; return Math.round(m.project(c).x - m.project(m.getCenter()).x); }, jc0);
  ok(-moved > 30, "dragging the joystick right pans the map that way", { moved, secs });
  ok(-moved <= 620 * secs * 1.15, "…and never faster than the maximum speed (620 px/s)", { moved, secs, max: Math.round(620 * secs) });
  ok(knob <= 36 && knob >= 28, "the knob stops at the edge of the pad however far you drag", knob);
  const jc1 = await ev(() => LOS.mapView.map.getCenter().toArray());
  await T.sleep(400);
  const jc2 = await ev(() => LOS.mapView.map.getCenter().toArray());
  ok(Math.abs(jc2[0] - jc1[0]) < 1e-7, "letting go stops the map");
  await shot("04-controls");

  // ---- Hold and swipe ---------------------------------------------------------------------------------
  await way("hold", true);
  await ev(() => { LOS.tray.selectPhoto(window.__half[1], {}); }); await T.sleep(500);
  const before = await ev(() => { const r = LOS.store.get(LOS.tray.getSelectedUrl()); return { cam: r.cam && r.cam.slice(), obj: r.obj && r.obj.slice(), n: LOS.edit.appliedCount(), c: LOS.mapView.map.getCenter().toArray() }; });
  const h1 = await free(0.42, 0.3);
  await ts.touchStart(h1.x, h1.y);
  await T.sleep(560);
  const held = await ev(() => { const h = document.getElementById("ph-hold"), r = h.querySelector(".pin").getBoundingClientRect(); return { cls: h.className, x: r.left + r.width / 2, y: r.top + r.height / 2 }; });
  ok(/show/.test(held.cls) && Math.abs(held.x - h1.x) < 4 && Math.abs(held.y - h1.y) < 4, "press and hold: a pin appears under the finger", held);
  for (let i = 1; i <= 6; i++) { await ts.touchMove(h1.x - i * 14, h1.y + i); await T.sleep(30); }
  const armed = await ev(() => document.getElementById("ph-hold").className);
  await shot("05-hold-left");
  await ts.touchEnd();
  await T.sleep(120);
  const doneCls = await ev(() => document.getElementById("ph-hold").className);
  const fxCam2 = await ev(() => !!document.querySelector(".fx.fx-camera"));
  await T.sleep(600);
  const afterL = await ev((pt) => {
    const r = LOS.store.get(LOS.tray.getSelectedUrl()), m = LOS.mapView.map, box = document.getElementById("map").getBoundingClientRect();
    const q = r.cam && m.project(r.cam);
    return { d: q ? [Math.round(box.left + q.x - pt.x), Math.round(box.top + q.y - pt.y)] : null, n: LOS.edit.appliedCount(), c: m.getCenter().toArray(), modal: document.getElementById("modal").classList.contains("show"), ctx: !!document.querySelector("#ctxmenu.show, .ctxmenu.show") };
  }, h1);
  ok(/left/.test(armed), "swiping left arms the camera", armed);
  // (8 px: on tilted terrain the map's own two conversions differ by a few pixels away from the middle)
  ok(afterL.d && Math.abs(afterL.d[0]) <= 8 && Math.abs(afterL.d[1]) <= 8 && afterL.n === before.n + 1, "letting go places the CAMERA where the hold started, not where the finger ended", afterL);
  ok(/done/.test(doneCls) && /left/.test(doneCls) && fxCam2, "the gesture confirms itself, and the camera animation plays", doneCls);
  ok(Math.abs(afterL.c[0] - before.c[0]) < 1e-7 && Math.abs(afterL.c[1] - before.c[1]) < 1e-7, "the map did not move during the hold and swipe");
  ok(!afterL.modal && !afterL.ctx, "no photo opened and no menu popped up after the gesture");
  // …to the right: the subject. With animations off the gesture still confirms.
  await ev(() => LOS.prefs.set("game", false));
  const h2 = await free(0.6, 0.45);
  await ts.touchStart(h2.x, h2.y);
  await T.sleep(560);
  for (let i = 1; i <= 6; i++) { await ts.touchMove(h2.x + i * 14, h2.y - i); await T.sleep(30); }
  const armedR = await ev(() => document.getElementById("ph-hold").className);
  await ts.touchEnd();
  await T.sleep(120);
  const doneR = await ev(() => document.getElementById("ph-hold").className);
  await T.sleep(600);
  const afterR = await ev((pt) => {
    const r = LOS.store.get(LOS.tray.getSelectedUrl()), m = LOS.mapView.map, box = document.getElementById("map").getBoundingClientRect();
    const q = r.obj && m.project(r.obj);
    return { d: q ? [Math.round(box.left + q.x - pt.x), Math.round(box.top + q.y - pt.y)] : null, n: LOS.edit.appliedCount() };
  }, h2);
  ok(/right/.test(armedR) && afterR.d && Math.abs(afterR.d[0]) <= 8 && Math.abs(afterR.d[1]) <= 8 && afterR.n === before.n + 2, "hold and swipe right places the SUBJECT", { armedR, afterR });
  ok(/done/.test(doneR) && /right/.test(doneR), "with animations switched off the gesture still confirms which one was placed", doneR);
  await ev(() => LOS.prefs.set("game", true));
  // Lifting in the middle cancels; a quick drag is a pan.
  const h3 = await free(0.4, 0.6);
  await ts.touchStart(h3.x, h3.y); await T.sleep(560);
  await ts.touchMove(h3.x + 12, h3.y); await T.sleep(60);
  await ts.touchEnd(); await T.sleep(400);
  ok(await ev((n) => LOS.edit.appliedCount() === n && !/show/.test(document.getElementById("ph-hold").className.replace("done", "")), before.n + 2), "letting go in the middle places nothing");
  const cq0 = await ev(() => LOS.mapView.map.getCenter().toArray());
  await drag(h3.x, h3.y, h3.x - 80, h3.y, { steps: 8, stepMs: 30 });
  await T.sleep(800);
  const cq = await ev(() => ({ c: LOS.mapView.map.getCenter().toArray(), n: LOS.edit.appliedCount() }));
  ok(Math.abs(cq.c[0] - cq0[0]) > 1e-6 && cq.n === before.n + 2, "a quick drag still pans the map and places nothing");

  // ---- Swipe the photo -----------------------------------------------------------------------------------
  await ev(() => { LOS.tray.setTodoOnly(false); document.getElementById("ph-todo").checked = false; LOS.tray.selectPhoto(LOS.tray.visibleUrls()[2], {}); }); await T.sleep(500);
  const order = await ev(() => LOS.tray.visibleUrls());
  const sr = await rect("#ph-strip");
  await drag(sr.cx + 60, sr.cy, sr.cx - 90, sr.cy, { steps: 5, stepMs: 20 });
  await T.sleep(700);
  const s1 = await ev(() => LOS.tray.getSelectedUrl());
  ok(s1 === order[3], "swiping the photo left goes to the next photo", { was: 2, now: order.indexOf(s1) });
  await drag(sr.cx - 60, sr.cy, sr.cx + 90, sr.cy, { steps: 5, stepMs: 20 });
  await T.sleep(700);
  ok(await ev((u) => LOS.tray.getSelectedUrl() === u, order[2]), "swiping right goes back");
  ok(await screen() === "edit", "a swipe does not also open the photo");

  // ---- The screens ----------------------------------------------------------------------------------------
  await tapEl('#ph-tabs [data-arg="list"]', 600);
  const ls = await ev(() => { const t = document.getElementById("tray").getBoundingClientRect(), s = document.getElementById("ph-s-list").getBoundingClientRect(); return { screen: LOS.phone.screen(), tray: t.width > 200 && t.height > 150, top: Math.round(s.top), rows: document.querySelectorAll("#tray-items .titem").length, hidden: [...document.querySelectorAll("#tray-filter, #tray .tactions, #tray .titem .tx")].every((e) => getComputedStyle(e).display === "none") }; });
  ok(ls.screen === "list" && ls.tray && ls.rows === 9 && ls.hidden, "List: the photos, minimal (no filter rows, no extra lines)", ls);
  ok(ui !== "classic" || ls.top > H * 0.25, "Classic: the list is a sheet over the lower part, the photo stays in view", ls.top);
  await shot("06-list");
  await tapEl("#ph-todo", 500);
  const todoRows = await ev(() => ({ rows: document.querySelectorAll("#tray-items .titem").length, checked: document.getElementById("ph-todo").checked, allTodo: [...document.querySelectorAll("#tray-items .titem")].every((el) => { const r = LOS.store.get(el.getAttribute("data-url")); return !(r.cam && r.obj) || el.classList.contains("selected"); }) }));
  ok(todoRows.checked && todoRows.rows < 9 && todoRows.allTodo, "“Needs work only” leaves the photos that still miss a location", todoRows);
  // The rest of the list's tools are one tap away.
  await tapEl("#ph-s-list .ph-opts", 400);
  const lo = await ev(() => ({
    on: document.getElementById("ph-app").classList.contains("ph-listopts"),
    shown: ["#tray-filter", "#tray .tactions", "#tray-items .titem .thide"].map((s) => { const e = document.querySelector(s); return !!e && getComputedStyle(e).display !== "none" && e.getBoundingClientRect().height > 0; }),
    acts: !!document.getElementById("tray-savelist") && !!document.getElementById("tray-locator"),
  }));
  ok(lo.on && lo.shown.every(Boolean) && lo.acts, "List options: the filters, hiding a photo, saving the list and the Locator Tool", lo);
  await shot("06b-list-options");
  const nBefore = await ev(() => LOS.tray.visibleUrls().length);
  const hideRoom = await ev(() => { const b = document.querySelector("#tray-items .titem:not(.selected) .thide").getBoundingClientRect(), t = document.getElementById("ph-tabs").getBoundingClientRect(); return { top: Math.round(b.top), bottom: Math.round(b.bottom), tabs: Math.round(t.top) }; });
  ok(hideRoom.bottom <= hideRoom.tabs, "with the options open the photos are still in view", hideRoom);
  await tapEl("#tray-items .titem:not(.selected) .thide", 500);
  const hid = await ev(() => ({ n: LOS.tray.visibleUrls().length, btn: getComputedStyle(document.getElementById("tray-hidden-btn")).display !== "none" }));
  ok(hid.n === nBefore - 1 && hid.btn, "a photo can be hidden from the list, and the button to show hidden photos appears", { nBefore, hid });
  await tapEl("#tray-hidden-btn", 500);
  await tapEl('#tray-items .titem .thide[data-act="unhide"]', 500);
  await ev(() => { const b = document.getElementById("tray-hidden-btn"); if (b && /active|on/.test(b.className)) b.click(); });
  await T.sleep(300);
  ok(await ev((n) => LOS.tray.visibleUrls().length === n, nBefore), "…and restored again", await ev(() => LOS.tray.visibleUrls().length));
  await tapEl("#ph-s-list .ph-opts", 300);
  const rowPt = await ev(() => { const el = [...document.querySelectorAll("#tray-items .titem")].find((e) => !e.classList.contains("selected")); const t = el.querySelector(".tt").getBoundingClientRect(); return { x: t.left + 20, y: t.top + t.height / 2, u: el.getAttribute("data-url") }; });
  await tap(rowPt.x, rowPt.y, 700);
  ok(await ev((u) => LOS.tray.getSelectedUrl() === u && LOS.phone.screen() === "edit" && !document.getElementById("modal").classList.contains("show"), rowPt.u), "a tap on a row picks that photo and returns to the map");

  await tapEl('#ph-tabs [data-arg="photo"]', 700);
  const ph = await ev(() => { const i = document.getElementById("inspector").getBoundingClientRect(); return { screen: LOS.phone.screen(), w: Math.round(i.width), locs: document.querySelectorAll("#inspector [data-cmd='place.camera'], #inspector [data-cmd='place.object']").length, img: document.getElementById("insp-img").getBoundingClientRect().height > 100 }; });
  ok(ph.screen === "photo" && ph.w >= W - 2 && ph.locs === 2 && ph.img, "Photo: the photo large, with its two locations", ph);
  await shot("07-photo");
  // Pinch to zoom (two touch points through the DevTools protocol).
  const ir = await rect("#insp-img");
  const cdp = await p.target().createCDPSession();
  const tp = (pts) => pts.map(([x, y], i) => ({ x, y, id: i, radiusX: 4, radiusY: 4, force: 1 }));
  await cdp.send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: tp([[ir.cx - 30, ir.cy], [ir.cx + 30, ir.cy]]) });
  for (let i = 1; i <= 5; i++) { await cdp.send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: tp([[ir.cx - 30 - i * 14, ir.cy], [ir.cx + 30 + i * 14, ir.cy]]) }); await T.sleep(30); }
  await cdp.send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
  await T.sleep(300);
  const pz = await ev(() => ({ zoomed: document.querySelector(".insp-photo").classList.contains("zoomed"), tf: document.getElementById("insp-img").style.transform, modal: document.getElementById("modal").classList.contains("show") }));
  ok(pz.zoomed && /scale\((2|3)/.test(pz.tf) && !pz.modal, "pinching the photo zooms it in place", pz);
  await tap(ir.cx, ir.cy, 400);
  ok(await ev(() => !document.querySelector(".insp-photo").classList.contains("zoomed") && !document.getElementById("modal").classList.contains("show")), "a tap zooms back out");
  // A location button there starts placing: back on the map, with a banner.
  await tapEl("#inspector [data-cmd='place.camera']", 700);
  const bn = await ev(() => ({ screen: LOS.phone.screen(), placing: LOS.edit.placingKind(), banner: document.getElementById("ph-banner").textContent, here: !!document.querySelector('#ph-banner [data-cmd="ph.here"]'), cross: getComputedStyle(document.getElementById("ph-cross")).display }));
  const bfree = await ev(() => {
    const b = document.getElementById("ph-banner").getBoundingClientRect(), t = document.getElementById("ph-tabs").getBoundingClientRect(), m = document.getElementById("map").getBoundingClientRect(), c = LOS.phone.crossPoint();
    return { thumb: b.top > innerHeight * 0.45 && b.bottom <= t.top + 1, cross: m.top + c[1] + 34 < b.top };
  });
  ok(bfree.thumb && bfree.cross, "the instruction sits in the thumb zone, above the tab bar, and leaves the cross free", bfree);
  ok(bn.screen === "edit" && bn.placing === "camera" && /Camera location/.test(bn.banner) && bn.here && bn.cross !== "none", "placing from the Photo screen: back on the map with an instruction, Place here and Cancel", bn);
  await shot("08-banner");
  const crossWithBanner = await ev(() => LOS.phone.crossPoint());
  await tapEl('#ph-banner [data-cmd="ph.here"]', 700);
  const crossAfter = await ev(() => LOS.phone.crossPoint());
  ok(Math.abs(crossWithBanner[1] - crossAfter[1]) < 1.5, "the cross does not move when the instruction comes and goes", { crossWithBanner, crossAfter });
  const nb = await near("camera");
  ok(nb && Math.abs(nb.dx) <= 3 && Math.abs(nb.dy) <= 3 && await ev(() => !LOS.edit.isPlacing() && !document.getElementById("ph-app").classList.contains("ph-tool")), "Place here puts it under the cross and the banner goes", nb);
  ok(await ev(() => new Promise((r) => setTimeout(() => r(!LOS.edit.isActive()), 120))), "…and edit mode is off again after it");
  await ev(() => LOS.ui.run("place.object")); await T.sleep(400);
  await tapEl('#ph-banner [data-cmd="tool.browse"]', 500);
  ok(await ev(() => !LOS.edit.isPlacing()), "Cancel stops it");

  // Gallery.
  await tapEl('#ph-tabs [data-arg="gallery"]', 2500);
  const gal = await ev(() => { const g = document.querySelector("#gallery .gbox").getBoundingClientRect(), t = document.getElementById("ph-tabs").getBoundingClientRect(); return { open: LOS.gallery.isOpen(), screen: LOS.phone.screen(), w: Math.round(g.width), bottom: Math.round(g.bottom), tabsTop: Math.round(t.top) }; });
  ok(gal.open && gal.screen === "gallery" && gal.w >= W - 2 && gal.bottom <= gal.tabsTop + 1, "Gallery: related photos fill the screen, the tab bar stays", gal);
  await T.sleep(2500);
  await shot("09-gallery");
  await tapEl('#ph-tabs [data-arg="edit"]', 600);
  ok(await ev(() => !LOS.gallery.isOpen() && LOS.phone.screen() === "edit"), "another tab closes the gallery");

  // More.
  await tapEl('#ph-tabs [data-arg="more"]', 600);
  const more = await ev(() => ({
    screen: LOS.phone.screen(),
    has: ["#ph-s-more .ph-search .mapboxgl-ctrl-geocoder", '#ph-s-more [data-cmd="select.area"]', '#ph-s-more [data-cmd="lists.open"]', '#ph-s-more [data-cmd="clutter.set"]', "#ph-s-more #editlist", "#ph-s-more #editbar", '#ph-s-more input[data-way="hold"]', '#ph-s-more input[data-pref="game"]', '#ph-s-more [data-cmd="design.set"]', '#ph-s-more [data-cmd="help.intro"]', '#ph-s-more [data-cmd="versions.open"]', '#ph-s-more [data-cmd="tickets.open"]', "#ph-s-more .sect"].map((s) => !!document.querySelector(s)),
    designs: document.querySelectorAll('#ph-s-more [data-cmd="design.set"]').length,
    edits: document.querySelectorAll("#editlist .eitem").length,
  }));
  ok(await ev(() => /Not signed in/.test(document.getElementById("ph-account").textContent) && !!document.querySelector('#ph-account [data-cmd="ph.signin"]')), "More: the Wikimedia account, with Sign in (not signed in here)");
  ok(more.screen === "more" && more.has.every(Boolean) && more.designs === 3 && more.edits >= 3, "More: place search, add photos, map levels and layers, the edits, touch controls, settings, the design switch, help, versions, wishes", more);
  await shot("10-more");
  // Every switch there can be reached and used with a finger.
  await ev(() => document.querySelector('#ph-s-more input[data-way="joy"]').scrollIntoView({ block: "center" })); await T.sleep(300);
  const j0 = await ev(() => LOS.phone.ways().joy);
  await tapEl('#ph-s-more input[data-way="joy"]', 400);
  ok(await ev((v) => LOS.phone.ways().joy === !v && document.getElementById("ph-app").classList.contains("w-joy") === !v, j0), "a touch control is switched with a tap, and remembered for this design");
  await tapEl('#ph-s-more input[data-way="joy"]', 300);

  // ---- Select an area with taps -----------------------------------------------------------------------
  await ev(() => document.querySelector('#ph-s-more [data-cmd="select.area"]').scrollIntoView({ block: "center" })); await T.sleep(300);
  await tapEl('#ph-s-more [data-cmd="select.area"]', 700);
  ok(await ev(() => LOS.select.isActive() && LOS.phone.screen() === "edit" && /Select an area/.test(document.getElementById("ph-banner").textContent)), "Select an area: back on the map with an instruction");
  const a1 = await free(0.25, 0.25), a2 = await free(0.75, 0.3), a3 = await free(0.7, 0.75);
  for (const a of [a1, a2, a3]) await tap(a.x, a.y, 500);
  const n3 = await ev(() => LOS.select.pointCount());
  await tapEl('#ph-banner [data-cmd="ph.area.add"]', 400);
  const n4 = await ev(() => LOS.select.pointCount());
  ok(n3 === 3 && n4 === 4, "three taps and “Add corner” under the cross make four corners", { n3, n4 });
  await shot("11-area");
  await tapEl('#ph-banner [data-cmd="ph.area.done"]', 900);
  const sel = await ev(() => ({ active: LOS.select.isActive(), screen: LOS.phone.screen(), n: LOS.tray.listUrls().length }));
  ok(!sel.active && sel.n > 0 && sel.screen === "list", "Finish puts the photos inside into the list and shows it", sel);

  // ---- Save, with stubs ---------------------------------------------------------------------------------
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
    LOS.phone.show("more");
  });
  await T.sleep(300);
  ok(await ev(() => /Signed in/.test(document.getElementById("ph-account").textContent) && !!document.querySelector('#ph-account [data-cmd="auth.signout"]')), "with a (stubbed) session the account row offers Sign out");
  await ev(() => LOS.phone.show("edit"));
  await T.sleep(500);
  const dirty0 = await ev(() => LOS.store.dirtyRecs().length);
  await tapEl("#ph-save", 700);
  if (ui === "codex") {
    const rv = await ev(() => { const d = document.querySelector("#cx-review .cdx-dialog"); if (!d) return null; const r = d.getBoundingClientRect(); return { show: document.getElementById("cx-review").classList.contains("show"), in: r.left >= 0 && r.right <= innerWidth + 1 && r.top >= 0 && r.bottom <= innerHeight + 1, items: document.querySelectorAll("#cx-review .cx-ritem").length }; });
    ok(rv && rv.show && rv.in && rv.items === dirty0, "Codex: Publish opens the review, inside the screen, listing every photo", rv);
    await shot("12-review");
    await tapEl("#cx-review [data-cx='publish']", 500);
  }
  await p.waitForFunction(() => LOS.store.dirtyRecs().length === 0, { timeout: 20000 }).catch(() => {});
  await T.sleep(600);
  const stub = await ev(() => window.__stubbed);
  ok(dirty0 >= 2 && await ev(() => LOS.store.dirtyRecs().length === 0) && stub.some((s) => /^PUT /.test(s)), `Save with a tap (stubbed): ${dirty0} photos saved, nothing left`, stub.length);
  ok(p._blocked.length === 0, "no write reached the network guard", p._blocked);

  // ---- Nothing covers anything it should not --------------------------------------------------------------
  await ev(() => { LOS.phone.setWay("cross", true); LOS.phone.setWay("joy", true); LOS.phone.setWay("zoombar", true); LOS.phone.setWay("hold", true); LOS.tray.selectPhoto(window.__both[0], {}); });
  await T.sleep(600);
  const lay = await ev(() => {
    const ids = ["ph-level", "ph-navslot", "ph-zoom", "ph-joy", "ph-fly", "ph-act", "ph-tabs", "ph-strip"];
    const R = {};
    ids.forEach((id) => { const el = document.getElementById(id); const b = el.getBoundingClientRect(); R[id] = { l: b.left, t: b.top, r: b.right, b: b.bottom, shown: b.width > 0 && getComputedStyle(el).display !== "none" }; });
    const hit = (a, b) => a.shown && b.shown && a.l < b.r - 1 && b.l < a.r - 1 && a.t < b.b - 1 && b.t < a.b - 1;
    const overlaps = [];
    const onMap = ["ph-level", "ph-navslot", "ph-zoom", "ph-joy", "ph-fly"];
    for (let i = 0; i < onMap.length; i++) for (let j = i + 1; j < onMap.length; j++) if (hit(R[onMap[i]], R[onMap[j]])) overlaps.push(`${onMap[i]} × ${onMap[j]}`);
    onMap.forEach((id) => { ["ph-act", "ph-tabs", "ph-strip"].forEach((o) => { if (hit(R[id], R[o])) overlaps.push(`${id} × ${o}`); }); });
    const outside = ids.filter((id) => R[id].shown && (R[id].l < -1 || R[id].r > innerWidth + 1 || R[id].b > innerHeight + 1 || R[id].t < -1));
    const c = LOS.phone.crossPoint(), m = document.getElementById("map").getBoundingClientRect();
    const crossFree = ["ph-strip", "ph-act", "ph-zoom", "ph-joy"].every((id) => { const b = R[id]; const x = m.left + c[0], y = m.top + c[1]; return !(b.shown && x > b.l - 20 && x < b.r + 20 && y > b.t - 20 && y < b.b + 20); });
    const small = [...document.querySelectorAll("#ph-act button, #ph-tabs button, #ph-level, #ph-fly")].filter((b) => { const r = b.getBoundingClientRect(); return r.width > 0 && (r.width < 43.5 || r.height < 43.5); }).map((b) => b.id || b.getAttribute("data-cmd"));
    return { overlaps, outside, crossFree, small };
  });
  ok(!lay.overlaps.length && !lay.outside.length && lay.crossFree && !lay.small.length, "with all four touch controls on: nothing overlaps, everything is inside the screen, the cross is free, every button is at least 44 px", lay);
  await shot("13-all-controls");
  await ev((d) => Object.keys(d).forEach((k) => LOS.phone.setWay(k, d[k])), DEFAULTS[ui]);
  await T.sleep(300);
  await shot("14-default");

  // ---- Keys and a mouse still work (a narrow desktop window gets this layout too) -------------------------
  await p.keyboard.press("2"); await T.sleep(400);
  ok(await ev(() => LOS.prefs.get("clutter") === "quiet" && /Quiet/.test(document.getElementById("ph-level").textContent)), "the keys still work (2: Quiet), and the level button follows");
  const lv = await rect("#ph-level");
  await p.mouse.click(lv.cx, lv.cy); await T.sleep(400);
  ok(await ev(() => LOS.prefs.get("clutter") === "explore"), "a mouse click works on the same buttons (level: Explore)");

  // ---- Landscape ------------------------------------------------------------------------------------------
  await p.setViewport({ width: H, height: W, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await T.sleep(1500);
  const land = await ev(() => {
    const s = document.getElementById("ph-strip").getBoundingClientRect(), m = document.getElementById("map").getBoundingClientRect(), t = document.getElementById("ph-tabs").getBoundingClientRect();
    const c = LOS.phone.crossPoint();
    return { phone: LOS.phone.active(), strip: [Math.round(s.left), Math.round(s.top), Math.round(s.right), Math.round(s.bottom)], cross: [Math.round(m.left + c[0]), Math.round(m.top + c[1])], tabsBottom: Math.round(t.bottom), ih: innerHeight, iw: innerWidth };
  });
  ok(land.phone && land.strip[2] <= land.cross[0] - 40 && land.strip[3] - land.strip[1] > 120 && land.tabsBottom <= land.ih + 1, "landscape: the photo sits beside the map, the cross stays clear of it", land);
  await ev(() => LOS.tray.selectPhoto(window.__both[1], {})); await T.sleep(500);
  await ev(() => LOS.phone.setWay("cross", true)); await T.sleep(300);
  // On terrain the map's own round trip (screen → ground → screen) is not exact
  // away from the middle; it is measured first, so the check is on what the app adds.
  const rt = await ev(() => { const m = LOS.mapView.map, c = LOS.phone.crossPoint(); const b = m.project(m.unproject(c)); return { dx: Math.round(b.x - c[0]), dy: Math.round(b.y - c[1]) }; });
  await ev(() => LOS.ui.run("ph.place", "camera")); await T.sleep(700);
  const nl = await near("camera");
  ok(nl && Math.abs(nl.dx - rt.dx) <= 3 && Math.abs(nl.dy - rt.dy) <= 3 && Math.abs(nl.dx) <= 8 && Math.abs(nl.dy) <= 8, "…and placing under the cross is still exact", { placed: nl, mapRoundTrip: rt });
  await shot("15-landscape");
  await ev(() => { for (let i = 0; i < 40 && LOS.store.dirtyRecs().length; i++) LOS.edit.undo(); });
  await ev((d) => Object.keys(d).forEach((k) => LOS.phone.setWay(k, d[k])), DEFAULTS[ui]);
  await p.setViewport({ width: W, height: H, deviceScaleFactor: 2, isMobile: true, hasTouch: true });
  await T.sleep(1200);

  // ---- The other designs, and back to a desktop --------------------------------------------------------------
  const listN = await ev(() => LOS.tray.listUrls().length);
  for (const other of ["classic", "modern", "codex"].filter((d) => d !== ui)) {
    await ev((d) => LOS.ui.switchTo(d), other);
    await T.sleep(1500);
    const sw = await ev(() => ({ ui: LOS.ui.current(), cls: document.getElementById("ph-app") && document.getElementById("ph-app").className, n: LOS.tray.listUrls().length, w: LOS.phone.ways() }));
    ok(sw.ui === other && sw.cls && sw.cls.includes(`ph-${other}`) && sw.n === listN && JSON.stringify(sw.w) === JSON.stringify(DEFAULTS[other]), `live switch to ${other}: its phone layout with its own controls, the list kept`, sw);
    await shot(`16-switched-${other}`);
  }
  await ev((d) => LOS.ui.switchTo(d), ui); await T.sleep(1200);
  // Same device, a wide window: changing isMobile / hasTouch would reload the page.
  await p.setViewport({ width: 1280, height: 800, deviceScaleFactor: 1, isMobile: true, hasTouch: true });
  await T.sleep(1800);
  const desk = await ev(() => ({ form: document.documentElement.getAttribute("data-form"), ph: !!document.getElementById("ph-app"), desk: !!document.querySelector("#cl-title, #mo-app, #cx-app"), n: LOS.tray.listUrls().length, map: document.getElementById("map").getBoundingClientRect().width }));
  ok(desk.form === "desktop" && !desk.ph && desk.desk && desk.n === listN && desk.map > 500, "a wide window gets the desktop layout back, list kept", desk);
  await shot("17-desktop-again");

  console.log(`\n[result] ${ui} phone ${W}x${H}: ${pass} passed, ${fail} failed`);
  T.report(p, out);
}, { limitMs: 420000 });
