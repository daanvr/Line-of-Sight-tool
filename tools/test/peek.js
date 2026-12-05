/* Open the app once and take screenshots after small scripted steps.

     node tools/test/peek.js <outdir> "<query>" <WxH> [mobile|desktop] [step ...]

   Each step is JavaScript run in the page (it may be async, e.g.
   "LOS.tray.addToTray([...LOS.store.index.keys()].slice(0,8))"); a
   screenshot is taken after each one. LOS_LIVE=1 uses the live site. */
"use strict";
const T = require("./lib");
const [out = "peek", query = "", size = "1440x900", form = "desktop", ...steps] = process.argv.slice(2);
const [W, H] = size.split("x").map(Number);
const mobile = form === "mobile";

T.run(async ({ browser, base, live }) => {
  const root = process.env.LOS_LIVE ? live : base;
  const p = await T.page(browser, { width: W, height: H, mobile, dpr: mobile ? 2 : 1 });
  const url = root + query + (query.includes("#") ? "" : "#map=16.50/36.32068/5.73598/-20.0/50");
  console.log(`[open] ${url}`);
  await p.goto(url, { waitUntil: "domcontentloaded", timeout: 60000 });
  await T.waitForApp(p, { needPhotos: true });
  await T.sleep(3000);
  await T.shot(p, `${out}/00`);
  let i = 0;
  for (const s of steps) {
    i++;
    try {
      const r = await p.evaluate(`(async () => { ${s} })()`);
      if (r !== undefined) console.log(`[step ${i}]`, JSON.stringify(r));
    } catch (err) { console.log(`[step ${i}] FAILED: ${err.message}`); }
    await T.sleep(1200);
    await T.shot(p, `${out}/${String(i).padStart(2, "0")}`);
  }
  await p.evaluate(() => { while (LOS.store.dirtyRecs().length && LOS.edit.editCount()) LOS.edit.undo(); }).catch(() => {});
  T.report(p, out);
}, { limitMs: 200000 });
