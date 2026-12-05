/* Walk the app through its main states and screenshot each one.

     node tools/test/states.js <outdir> [path-and-query] [WxH] [mobile]

   e.g.  node tools/test/states.js baseline-1.5.0 versions/1.5.0/
         node tools/test/states.js p1-classic "?ui=classic"
         node tools/test/states.js p2-modern "?ui=modern" 1440x900
         LOS_LIVE=1 node tools/test/states.js live-classic "?ui=classic"

   Works against any version: every step is guarded, a failing step is
   reported and the walk goes on. Saving is never exercised here. */
"use strict";
const T = require("./lib");

const out = process.argv[2] || "states";
const rel = process.argv[3] || "";
const [W, H] = (process.argv[4] || "1440x900").split("x").map(Number);
const mobile = process.argv[5] === "mobile";
const HASH = "#map=16.50/36.32068/5.73598/-20.0/50";

T.run(async ({ browser, base, live }) => {
  const root = process.env.LOS_LIVE ? live : base;
  const p = await T.page(browser, { width: W, height: H, mobile, dpr: mobile ? 2 : 1 });
  const url = root + rel + HASH;
  console.log(`[open] ${url}`);
  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await T.waitForApp(p, { needPhotos: true });
  await T.sleep(4000);

  const step = async (name, fn, wait = 900) => {
    try { await fn(); await T.sleep(wait); await T.shot(p, `${out}/${name}`); }
    catch (err) { console.log(`[step] ${name} FAILED: ${err.message}`); }
  };

  await step("01-initial", async () => {});
  console.log("[info]", JSON.stringify(await p.evaluate(() => ({
    version: LOS.version.VERSION, ui: document.documentElement.getAttribute("data-ui") || "(none)",
    photos: LOS.store.index.size, cones: LOS.store.collections.cones.features.length,
  }))));

  await step("02-panel-open", async () => {
    await p.evaluate(() => {
      if (LOS.ui && LOS.ui.openMapPanel) LOS.ui.openMapPanel(true);
      else LOS.panel.setCollapsed(false);
    });
  });
  await p.evaluate(() => {
    if (LOS.ui && LOS.ui.openMapPanel) LOS.ui.openMapPanel(false);
    else LOS.panel.setCollapsed(true);
  });

  await step("03-list-selected", async () => {
    await p.evaluate(() => {
      const urls = [...LOS.store.index.keys()].slice(0, 14);
      LOS.tray.addToTray(urls);
      const withBoth = urls.find((u) => { const r = LOS.store.get(u); return r.cam && r.obj; }) || urls[0];
      LOS.tray.selectPhoto(withBoth, { preview: true, scroll: true });
    });
  }, 2500);

  await step("04-placing-camera", async () => {
    await p.evaluate(() => LOS.edit.placeSelected("camera"));
  });
  await step("05-after-two-edits", async () => {
    const box = await p.evaluate(() => { const r = document.getElementById("map").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    await p.mouse.click(box.x + box.w * 0.42, box.y + box.h * 0.55);
    await T.sleep(600);
    await p.evaluate(() => LOS.edit.placeSelected("object"));
    await p.mouse.click(box.x + box.w * 0.5, box.y + box.h * 0.4);
  }, 1800);
  console.log("[info] edits:", await p.evaluate(() => LOS.edit.editCount()), "dirty:", await p.evaluate(() => LOS.store.dirtyRecs().length));

  await step("06-editlist-open", async () => {
    await p.evaluate(() => {
      if (LOS.ui && LOS.ui.showEditList) LOS.ui.showEditList(true);
      else document.getElementById("editlist").classList.add("show");
    });
  });
  await p.evaluate(() => {
    if (LOS.ui && LOS.ui.showEditList) LOS.ui.showEditList(false);
    else document.getElementById("editlist").classList.remove("show");
  });

  await step("07-viewer", async () => {
    await p.evaluate(() => { const u = LOS.tray.getSelectedUrl(); const r = LOS.store.get(u); LOS.viewer.openModal({ url: r.url, title: r.title }); });
  }, 5000);
  await p.evaluate(() => LOS.viewer.closeModal());

  await step("08-gallery", async () => {
    await p.evaluate(() => { const r = LOS.store.get(LOS.tray.getSelectedUrl()); LOS.gallery.openFor(r.title); });
  }, 7000);
  await p.evaluate(() => LOS.gallery.close());

  await step("09-select-area", async () => { await p.evaluate(() => LOS.select.enter()); });
  await p.evaluate(() => { if (LOS.select.isActive()) LOS.select.exit(); });

  await step("10-wishes", async () => { await p.evaluate(() => LOS.tickets.open()); }, 3500);
  await p.evaluate(() => LOS.tickets.close());
  await step("11-saved-lists", async () => { await p.evaluate(() => LOS.lists.open()); }, 1500);
  await p.evaluate(() => LOS.lists.close());
  await step("12-versions", async () => { await p.evaluate(() => LOS.versionUI.open()); });
  await p.evaluate(() => LOS.versionUI.close());

  await step("13-context-menu", async () => {
    const box = await p.evaluate(() => { const r = document.getElementById("map").getBoundingClientRect(); return { x: r.left, y: r.top, w: r.width, h: r.height }; });
    await p.mouse.click(box.x + box.w * 0.3, box.y + box.h * 0.7, { button: "right" });
  });
  await p.keyboard.press("Escape");

  // Undo everything so nothing is left "unsaved" (beforeunload) and report.
  await p.evaluate(() => { while (LOS.edit.editCount() && LOS.store.dirtyRecs().length) LOS.edit.undo(); });
  T.report(p, out);
}, { limitMs: 280000 });
