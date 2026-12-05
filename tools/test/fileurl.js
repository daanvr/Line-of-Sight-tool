/* The README promises the tool works when index.html is opened straight from
   disk (file://). Boot it that way and report errors.  node tools/test/fileurl.js [query] */
"use strict";
const T = require("./lib");
const path = require("path");
T.run(async ({ browser }) => {
  const p = await T.page(browser, {});
  const url = "file://" + encodeURI(path.join(T.ROOT, "index.html")) + (process.argv[2] || "") + "#map=16.50/36.32068/5.73598/-20.0/50";
  console.log(`[open] ${url}`);
  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await T.waitForApp(p, { needPhotos: true });
  await T.sleep(2500);
  const info = await p.evaluate(() => ({ v: LOS.version.VERSION, ui: LOS.ui.current(), photos: LOS.store.index.size }));
  console.log("[info]", JSON.stringify(info));
  await p.evaluate(() => LOS.ui.run("clutter.set", "quiet"));
  await T.sleep(800);
  await T.shot(p, "fileurl/00");
  T.report(p, "file://");
}, { limitMs: 120000, server: false });
