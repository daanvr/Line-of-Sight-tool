/* Line of Sight tool — test harness (headless Chrome, SOFTWARE RENDERING ONLY).

   The Mac mini this runs on has had kernel panics in its Intel graphics
   driver, so WebGL must never touch the GPU here:
     - Chrome is launched headless with --disable-gpu and ANGLE on SwiftShader;
     - gate() proves the WebGL renderer string says SwiftShader on a blank
       page BEFORE any map page is loaded, and aborts the run otherwise;
     - a private --user-data-dir keeps the launch from being handed to an
       already running (GPU-backed) Chrome.

   Nothing may be written to Wikimedia: every non-GET request to a Wikimedia
   host is aborted (and reported). Saving is tested with stubs.

   Usage from a script:
     const T = require("./lib");
     T.run(async ({ browser, base }) => { const page = await T.page(browser); … });
*/
"use strict";
const path = require("path");
const fs = require("fs");
const { spawn } = require("child_process");
const puppeteer = require("puppeteer-core");

const CHROME = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
const ROOT = path.resolve(__dirname, "..", "..");
const OUT = path.join(__dirname, "out");
const PROFILE = path.join(__dirname, ".chrome-profile");
const PORT = parseInt(process.env.LOS_PORT || "8731", 10);
const WIKI_HOST = /(^|\.)(wikimedia|wikidata|wikipedia|mediawiki)\.org$/i;

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

async function launch() {
  fs.rmSync ? fs.rmSync(PROFILE, { recursive: true, force: true }) : fs.rmdirSync(PROFILE, { recursive: true });
  return puppeteer.launch({
    executablePath: CHROME,
    headless: "new",
    userDataDir: PROFILE,
    args: [
      "--headless=new",
      "--disable-gpu",
      "--use-gl=angle",
      "--use-angle=swiftshader",
      "--enable-unsafe-swiftshader",
      "--disable-gpu-compositing",
      "--no-first-run",
      "--no-default-browser-check",
      "--disable-extensions",
      "--disable-background-networking",
      "--hide-scrollbars",
      "--mute-audio",
    ],
    defaultViewport: { width: 1440, height: 900 },
  });
}

/** Abort unless WebGL runs on SwiftShader (CPU). Must pass before any map test. */
async function gate(browser) {
  const p = await browser.newPage();
  await p.goto("about:blank");
  const info = await p.evaluate(() => {
    const c = document.createElement("canvas");
    const gl = c.getContext("webgl2") || c.getContext("webgl");
    if (!gl) return { renderer: null, vendor: null };
    const ext = gl.getExtension("WEBGL_debug_renderer_info");
    return {
      renderer: ext ? gl.getParameter(ext.UNMASKED_RENDERER_WEBGL) : gl.getParameter(gl.RENDERER),
      vendor: ext ? gl.getParameter(ext.UNMASKED_VENDOR_WEBGL) : gl.getParameter(gl.VENDOR),
    };
  });
  await p.close();
  console.log(`[gate] WebGL renderer: ${info.renderer} (${info.vendor})`);
  if (!info.renderer || !/swiftshader/i.test(info.renderer)) {
    throw new Error(`WebGL is NOT on SwiftShader (${info.renderer}) — refusing to load the map`);
  }
  return info;
}

/** A page with request guarding + console capture.
    opts: {width, height, mobile, dpr} */
async function page(browser, opts = {}) {
  const p = await browser.newPage();
  const { width = 1440, height = 900, mobile = false, dpr = 1 } = opts;
  await p.setViewport({ width, height, deviceScaleFactor: dpr, isMobile: mobile, hasTouch: mobile });
  if (mobile) {
    await p.setUserAgent("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.0 Mobile/15E148 Safari/604.1");
  }
  p._errors = [];
  p._blocked = [];
  // Printed at once too, so the output shows where in a run it happened.
  p.on("pageerror", (e) => { p._errors.push(`pageerror: ${e.message}`); console.log(`  [pageerror] ${String(e.message).split("\n")[0].slice(0, 160)}`); });
  p.on("console", (m) => {
    if (m.type() !== "error") return;
    const t = m.text();
    // Expected noise: the optional local OAuth override is absent by design.
    if (/oauth_config\.local\.js/.test(t) || /Failed to load resource/.test(t) && /oauth_config/.test(m.location()?.url || "")) return;
    p._errors.push(`console: ${t} @ ${(m.location() && m.location().url) || ""}`);
  });
  await p.setRequestInterception(true);
  p.on("request", (req) => {
    let host = "";
    try { host = new URL(req.url()).hostname; } catch { /* data: etc. */ }
    if (req.method() !== "GET" && req.method() !== "HEAD" && req.method() !== "OPTIONS" && WIKI_HOST.test(host)) {
      p._blocked.push(`${req.method()} ${req.url().slice(0, 120)}`);
      console.log(`[guard] BLOCKED write to Wikimedia: ${req.method()} ${req.url().slice(0, 100)}`);
      req.abort("blockedbyclient");
      return;
    }
    req.continue();
  });
  return p;
}

/** Wait until the app booted and the map rendered at least once. */
async function waitForApp(p, { timeout = 90000, needPhotos = false } = {}) {
  await p.waitForFunction(() => window.LOS && LOS.mapView && LOS.mapView.map && LOS.mapView.map.loaded && LOS.mapView.map.isStyleLoaded(), { timeout });
  if (needPhotos) {
    await p.waitForFunction(() => LOS.store.index.size > 0, { timeout }).catch(() => console.log("[wait] no photos loaded in time"));
  }
  await sleep(1500);
}

async function shot(p, name, opts = {}) {
  fs.mkdirSync(path.dirname(path.join(OUT, name)), { recursive: true });
  const file = path.join(OUT, name.endsWith(".png") ? name : `${name}.png`);
  // Software rendering paints late: wait until the map is idle and the page
  // had a quiet moment, or panels come out half painted.
  await p.evaluate(() => new Promise((res) => {
    const t0 = Date.now();
    (function tick() {
      const m = window.LOS && LOS.mapView && LOS.mapView.map;
      if (Date.now() - t0 > 4000 || !m || (m.loaded() && !m.isMoving())) requestAnimationFrame(() => requestAnimationFrame(() => setTimeout(res, 250)));
      else setTimeout(tick, 120);
    })();
  })).catch(() => {});
  await p.screenshot({ path: file, ...opts });
  console.log(`[shot] ${path.relative(ROOT, file)}`);
  return file;
}

function startServer() {
  const proc = spawn("python3", ["serve.py", String(PORT)], { cwd: ROOT, stdio: "ignore" });
  return proc;
}

/** Whole-run wrapper: server up, Chrome up, gate, your function, everything
    closed again — with a hard time limit so nothing lingers. */
async function run(fn, { limitMs = 240000, server = true } = {}) {
  let browser = null, srv = null, code = 0;
  const killer = setTimeout(() => {
    console.error(`[run] hard time limit (${limitMs} ms) — killing`);
    try { browser && browser.process() && browser.process().kill("SIGKILL"); } catch { /* gone */ }
    try { srv && srv.kill("SIGKILL"); } catch { /* gone */ }
    process.exit(3);
  }, limitMs);
  try {
    if (server) { srv = startServer(); await sleep(700); }
    browser = await launch();
    await gate(browser);
    await fn({ browser, base: `http://127.0.0.1:${PORT}/`, live: "https://daanvr.github.io/Line-of-Sight-tool/" });
  } catch (err) {
    console.error(`[run] FAILED: ${err && err.stack || err}`);
    code = 1;
  } finally {
    clearTimeout(killer);
    try { if (browser) await browser.close(); } catch { /* gone */ }
    try { if (srv) srv.kill(); } catch { /* gone */ }
  }
  process.exit(code);
}

/** Print what went wrong on a page; returns the number of problems. */
function report(p, label) {
  const n = p._errors.length;
  console.log(`[errors] ${label}: ${n ? "" : "none"}`);
  p._errors.slice(0, 15).forEach((e) => console.log(`   ${e.slice(0, 300)}`));
  if (p._blocked.length) console.log(`[guard] ${label}: ${p._blocked.length} write(s) blocked`);
  return n;
}

module.exports = { run, launch, gate, page, waitForApp, shot, report, sleep, OUT, ROOT, PORT };
