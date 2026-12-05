/* Line of Sight tool — save: writing location edits back to Commons.

   Wikitext templates ({{Location dec}} / {{Object location dec}}) are updated
   through the MediaWiki REST API (CORS-friendly with a Bearer token). The
   structured-data (SDC) statements — P1259 point of view / P9149 depicted
   place — go through the action API with `crossorigin=` in the URL, which
   (since MediaWiki 1.44) lets OAuth Bearer requests stay authenticated
   cross-origin. So both work from anywhere the page is hosted, GitHub Pages
   included.
   Also owns the failed-save retry (auto backoff: 3s → 10s → 30s → manual). */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const C = LOS.config;
  const U = LOS.util;

  let saving = false;

  // ---- Failed-save retry --------------------------------------------------------
  const RETRY_DELAYS = [3, 10, 30];
  let saveFailed = false, retryAttempt = 0, retryTimer = null, retryCountdown = 0;

  const $editbar = document.getElementById("editbar");
  const $retryBtn = document.getElementById("retry-btn");

  function clearRetryTimer() {
    if (retryTimer) { clearInterval(retryTimer); retryTimer = null; }
    retryCountdown = 0;
  }
  function updateRetryUI() {
    $editbar.classList.toggle("failed", saveFailed);
    if (saveFailed) $retryBtn.textContent = retryCountdown > 0 ? `Retry in ${retryCountdown}s` : "Try again";
  }
  function onSaveFailure() {
    saveFailed = true;
    const delay = RETRY_DELAYS[retryAttempt]; // past the schedule → manual only
    retryAttempt++;
    if (delay) {
      retryCountdown = delay;
      retryTimer = setInterval(() => {
        retryCountdown--;
        if (retryCountdown <= 0) { clearRetryTimer(); saveEdits(); }
        else updateRetryUI();
      }, 1000);
    }
    updateRetryUI();
  }
  function onSaveSuccess() {
    saveFailed = false;
    retryAttempt = 0;
    clearRetryTimer();
    updateRetryUI();
  }

  // ---- Wikitext: rewrite the location templates -----------------------------------
  const normTpl = (s) => s.replace(/[_\s]+/g, " ").trim().toLowerCase();
  const CAMERA_TPLS = ["location", "location dec", "location dms", "camera location", "camera location dec"];
  const OBJECT_TPLS = ["object location", "object location dec", "object location dms"];

  /** Find a brace-balanced {{name|…}} whose name is one of `names`. */
  function findTemplate(text, names) {
    const want = new Set(names);
    let i = 0;
    while ((i = text.indexOf("{{", i)) !== -1) {
      let j = i + 2, depth = 1, nameEnd = -1;
      while (j < text.length && depth > 0) {
        if (text[j] === "{" && text[j + 1] === "{") { depth++; j += 2; continue; }
        if (text[j] === "}" && text[j + 1] === "}") { depth--; j += 2; continue; }
        if (depth === 1 && nameEnd === -1 && text[j] === "|") nameEnd = j;
        j++;
      }
      if (depth !== 0) return null; // unbalanced wikitext — give up
      const name = normTpl(text.slice(i + 2, nameEnd === -1 ? j - 2 : nameEnd));
      if (want.has(name)) return { start: i, end: j, inner: text.slice(i + 2, j - 2) };
      i += 2;
    }
    return null;
  }

  function locTemplate(kind, pos, oldInner) {
    let extra = "";
    if (oldInner) { // keep a heading:… if there was one
      const m = /heading\s*[:=]\s*([^|{}\s]+)/i.exec(oldInner);
      if (m) extra = `|heading:${m[1]}`;
    }
    return `{{${kind === "camera" ? "Location dec" : "Object location dec"}|${pos[1].toFixed(6)}|${pos[0].toFixed(6)}${extra}}}`;
  }

  /** Replace (or insert) the camera/object location template; returns new text. */
  function applyLocToWikitext(text, kind, pos) {
    const found = findTemplate(text, kind === "camera" ? CAMERA_TPLS : OBJECT_TPLS);
    const tpl = locTemplate(kind, pos, found && found.inner);
    if (found) return text.slice(0, found.start) + tpl + text.slice(found.end);
    // Not present yet: sit next to the sibling location template if there is
    // one, else go before the first category, else at the very end.
    const sibling = findTemplate(text, kind === "camera" ? OBJECT_TPLS : CAMERA_TPLS);
    if (sibling) {
      return kind === "camera"
        ? text.slice(0, sibling.start) + tpl + "\n" + text.slice(sibling.start)
        : text.slice(0, sibling.end) + "\n" + tpl + text.slice(sibling.end);
    }
    const cat = text.search(/\[\[\s*category\s*:/i);
    if (cat !== -1) return text.slice(0, cat) + tpl + "\n" + text.slice(cat);
    return text.replace(/\s*$/, "") + "\n" + tpl + "\n";
  }

  // ---- Edit summaries ----------------------------------------------------------------
  /** Deep link that reopens this tool with the photo loaded, selected, and the
      map fitted to its full line of sight (camera + object) — see the URL
      preload in main.js. The M-id form keeps summaries short (file names can
      be hundreds of percent-encoded bytes) and survives file renames; the
      filename form is the fallback for the rare record without a pageId. */
  function deepLink(rec) {
    const target = rec.pageId
      ? `M${rec.pageId}`
      : encodeURIComponent(String(rec.title).replace(/^File:/, "").replace(/ /g, "_"));
    return `${C.TOOL_URL}?file=${target}`;
  }

  /** Human-readable per-edit description for the summary: what changed and by
      how far ("Move camera position 38 m" / "Add object position"). */
  function describeEdit(kind, from, to) {
    const noun = kind === "camera" ? "camera position" : "object position";
    return from
      ? `Move ${noun} ${U.fmtDist(U.distance(from[0], from[1], to[0], to[1]))}`
      : `Add ${noun}`;
  }

  function editSummary(descs, rec) {
    // External URLs can't render as links in edit summaries (only wikilinks
    // and interwiki prefixes do), but the deep link stays copyable and
    // machine-parsable. No "via …" attribution: the OAuth consumer already
    // tags every edit with the tool's name.
    return `${descs.join("; ")} — ${deepLink(rec)}`;
  }

  // ---- Saving one photo (wikitext via the Core REST API) -------------------------------
  /** An Error that knows where it happened and the HTTP status, so the failed-
      saves list can explain it ("phase": wikitext | sdc | conflict). */
  function saveError(message, status, phase) {
    return Object.assign(new Error(message), { status, phase });
  }
  async function httpError(r, phase) {
    let msg = `HTTP ${r.status}`;
    try {
      const err = await r.json();
      if (err && (err.message || err.messageTranslations)) msg += ` — ${err.message || Object.values(err.messageTranslations)[0]}`;
    } catch { /* non-JSON error body */ }
    return saveError(msg, r.status, phase);
  }
  const tplInner = (text, kind) => {
    const f = findTemplate(text, kind === "camera" ? CAMERA_TPLS : OBJECT_TPLS);
    return f ? normTpl(f.inner) : null;
  };

  /** Save one photo. `snap` is the state captured when the save started:
      edits made while it runs (autosave!) must not slip in half-way.

      HTTP 409 = edit conflict: the PUT says "based on revision X" and the page
      has a newer one. Usually harmless: our own previous save of this photo
      (its SDC edits are revisions too) that the read copy (cached ~5 s, or a
      lagging replica) didn't show yet. So re-read and redo, up to 3 tries,
      unless someone else changed THIS location in between: then stop. */
  async function savePhotoEdits(rec, token, snap) {
    const endpoint = C.REST_API + encodeURIComponent(rec.title);
    const headers = {
      "Authorization": `Bearer ${token}`,
      "Api-User-Agent": C.USER_AGENT,
    };
    // A location can be moved or added here, never removed (no position = nothing to write).
    const want = [];
    if (snap.cam && LOS.store.posChanged(snap.cam, snap.origCam)) want.push("camera");
    if (snap.obj && LOS.store.posChanged(snap.obj, snap.origObj)) want.push("object");
    if (!want.length) return;

    let firstSeen = null; // location templates as they were on the first read
    let parts = [];
    for (let attempt = 0; ; attempt++) {
      const g = await fetch(endpoint, { headers, cache: "no-store" });
      if (!g.ok) throw saveError(`couldn't read the file page (HTTP ${g.status})`, g.status, "wikitext");
      const page = await g.json();
      let text = page.source;
      const seen = Object.fromEntries(want.map((k) => [k, tplInner(text, k)]));
      if (!firstSeen) firstSeen = seen;
      else {
        const changed = want.filter((k) => seen[k] !== firstSeen[k]);
        if (changed.length) {
          throw saveError(`someone else changed the ${changed.join(" and ")} location on Commons while this save was running`, 409, "conflict");
        }
      }
      const descs = [];
      parts = [];
      for (const kind of want) {
        const pos = kind === "camera" ? snap.cam : snap.obj;
        text = applyLocToWikitext(text, kind, pos);
        parts.push(kind);
        descs.push(describeEdit(kind, kind === "camera" ? snap.origCam : snap.origObj, pos));
      }
      const r = await fetch(endpoint, {
        method: "PUT",
        headers: { "Content-Type": "application/json", ...headers },
        body: JSON.stringify({
          source: text,
          comment: editSummary(descs, rec),
          latest: { id: page.latest.id },
        }),
      });
      if (r.ok) break;
      if (r.status === 409 && attempt < 2) {
        await new Promise((res) => setTimeout(res, 1500 * (attempt + 1))); // let replicas catch up
        continue;
      }
      throw await httpError(r, "wikitext");
    }
    // Keep the structured data (SDC) in sync with the wikitext templates.
    if (rec.pageId) await saveSDCEdits(rec, token, parts, snap);
  }

  // ---- Structured data (SDC) — action API, authenticated CORS ---------------------------
  // `origin=*` anonymizes requests, but `crossorigin=` (MediaWiki 1.44+) keeps
  // header-based auth like our OAuth Bearer token. It must sit in the URL's
  // query string — not the POST body — so the CORS preflight sees it.
  const SDC_API = C.COMMONS_API + "?crossorigin=";
  const SDC_CAMERA_PROP = "P1259"; // coordinates of the point of view
  const SDC_OBJECT_PROP = "P9149"; // coordinates of depicted place
  const SDC_GLOBE = "http://www.wikidata.org/entity/Q2";

  async function sdcCall(params, token) {
    const opts = { headers: { "Authorization": `Bearer ${token}`, "Api-User-Agent": C.USER_AGENT } };
    let url = SDC_API;
    if (params instanceof URLSearchParams) { opts.method = "POST"; opts.body = params; }
    else url += `&${params}`;
    const r = await fetch(url, opts);
    if (!r.ok) throw saveError(`HTTP ${r.status}`, r.status, "sdc");
    const j = await r.json();
    if (j.error) throw saveError(j.error.info || j.error.code, j.error.code === "editconflict" ? 409 : 0, "sdc");
    return j;
  }

  async function saveSDCEdits(rec, token, parts, snap) {
    const mid = `M${rec.pageId}`;
    const eJ = await sdcCall(`action=wbgetentities&ids=${mid}&props=claims&format=json`, token);
    const ent = eJ.entities && eJ.entities[mid];
    let statements = (ent && (ent.statements || ent.claims)) || {};
    if (Array.isArray(statements)) statements = {}; // empty SDC serializes as []

    const tJ = await sdcCall("action=query&meta=tokens&type=csrf&format=json", token);
    const csrf = tJ.query?.tokens?.csrftoken;
    if (!csrf || csrf === "+\\") throw saveError("no CSRF token (sign-in not accepted)", 0, "sdc");

    for (const kind of parts) {
      const prop = kind === "camera" ? SDC_CAMERA_PROP : SDC_OBJECT_PROP;
      const pos = kind === "camera" ? snap.cam : snap.obj;
      const coord = {
        latitude: +pos[1].toFixed(6),
        longitude: +pos[0].toFixed(6),
        altitude: null,
        precision: 1e-6,
        globe: SDC_GLOBE,
      };
      const existing = statements[prop] && statements[prop][0];
      // The software auto-prepends "Changed/Created claim: <property>: <value>"
      // to SDC summaries and the OAuth consumer tag names the tool, so all
      // the summary adds is the moved distance and the deep link.
      const oldVal = existing?.mainsnak?.datavalue?.value;
      let summary = existing ? "Moved" : "Added";
      if (oldVal && isFinite(oldVal.latitude) && isFinite(oldVal.longitude)) {
        summary += ` ${U.fmtDist(U.distance(oldVal.longitude, oldVal.latitude, pos[0], pos[1]))}`;
      }
      summary += ` — ${deepLink(rec)}`;
      const body = new URLSearchParams({ format: "json", token: csrf, maxlag: "5", summary });
      if (existing) {
        // Replace only the coordinate value; keep id/qualifiers/references.
        const claim = JSON.parse(JSON.stringify(existing));
        delete claim.mainsnak.hash;
        claim.mainsnak.snaktype = "value";
        const old = claim.mainsnak.datavalue && claim.mainsnak.datavalue.value;
        if (old && old.precision) coord.precision = old.precision;
        claim.mainsnak.datavalue = { type: "globecoordinate", value: coord };
        body.set("action", "wbsetclaim");
        body.set("claim", JSON.stringify(claim));
      } else {
        body.set("action", "wbcreateclaim");
        body.set("entity", mid);
        body.set("property", prop);
        body.set("snaktype", "value");
        body.set("value", JSON.stringify(coord));
      }
      await sdcCall(body, token);
    }
  }

  // ---- Generic authenticated action-API writes (tickets, markers) ------------------
  /** Make sure we're signed in. Call straight from a click handler: login()
      opens its popup synchronously. Returns a token or null. */
  async function ensureToken() {
    if (!LOS.auth.hasSession()) {
      const ok = await LOS.auth.login();
      if (!ok) return null;
    }
    const token = await LOS.auth.getToken();
    if (!token) LOS.status.set("Sign-in expired — try again to sign in", false);
    return token;
  }

  /** POST to the action API as the signed-in user (CSRF token fetched per
      call). Throws an Error whose `.code` is the API error code. */
  async function actionPost(params, token) {
    const tJ = await sdcCall("action=query&meta=tokens&type=csrf&format=json", token);
    const csrf = tJ.query?.tokens?.csrftoken;
    if (!csrf || csrf === "+\\") throw new Error("no CSRF token (OAuth session not accepted)");
    const body = new URLSearchParams({ format: "json", formatversion: "2", maxlag: "5", ...params, token: csrf });
    const r = await fetch(SDC_API, {
      method: "POST", body,
      headers: { "Authorization": `Bearer ${token}`, "Api-User-Agent": C.USER_AGENT },
    });
    if (!r.ok) throw new Error(`request failed (HTTP ${r.status})`);
    const j = await r.json();
    if (j.error) {
      const e = new Error(j.error.info || j.error.code);
      e.code = j.error.code;
      throw e;
    }
    return j;
  }

  // ---- "Location not applicable" marker ---------------------------------------------
  /** Add [[Category:Location not applicable]] to a file page (an edit of an
      existing page — fine with the consumer's "edit existing pages" grant). */
  async function markLocationNotApplicable(title, rec) {
    const token = await ensureToken();
    if (!token) return false;
    try {
      const endpoint = C.REST_API + encodeURIComponent(title);
      const headers = { "Authorization": `Bearer ${token}`, "Api-User-Agent": C.USER_AGENT };
      const g = await fetch(endpoint, { headers });
      if (!g.ok) throw new Error(`couldn't fetch wikitext (HTTP ${g.status})`);
      const page = await g.json();
      let text = page.source;
      if (!/\[\[\s*category\s*:\s*location[ _]not[ _]applicable\s*[\]|]/i.test(text)) {
        const cat = "[[Category:Location not applicable]]";
        const re = /\[\[\s*category\s*:[^\]]*\]\][^\n]*/gi;
        let last = null, m;
        while ((m = re.exec(text))) last = m;
        text = last
          ? text.slice(0, last.index + last[0].length) + "\n" + cat + text.slice(last.index + last[0].length)
          : text.replace(/\s*$/, "") + "\n" + cat + "\n";
        const link = rec ? deepLink(rec) : C.TOOL_URL;
        const r = await fetch(endpoint, {
          method: "PUT",
          headers: { "Content-Type": "application/json", ...headers },
          body: JSON.stringify({ source: text, comment: `Location not applicable (no geolocation needed) — ${link}`, latest: { id: page.latest.id } }),
        });
        if (!r.ok) {
          let msg = `save failed (HTTP ${r.status})`;
          try { const err = await r.json(); if (err && err.message) msg = err.message; } catch { /* non-JSON */ }
          throw new Error(msg);
        }
      }
      LOS.geoneed.markNA(title);
      LOS.tray.refreshMeta();
      LOS.status.set(`Marked “location not applicable”: ${U.prettyTitle(title)} ✓`, false);
      return true;
    } catch (err) {
      LOS.status.set(`Couldn't mark ${U.prettyTitle(title)} — ${err.message}`, false);
      return false;
    }
  }

  // ---- The Save button ------------------------------------------------------------------
  async function saveEdits() {
    if (saving) return;
    // Not signed in → run the OAuth flow first (login() opens its popup
    // synchronously, so calling it straight from the click keeps blockers
    // happy). A successful sign-in falls through into the save.
    if (!LOS.auth.hasSession()) {
      const ok = await LOS.auth.login();
      if (!ok) return;
    }
    const token = await LOS.auth.getToken();
    if (!token) {
      LOS.status.set("Sign-in expired — click Save to sign in again", false);
      LOS.edit.updateEditUI();
      return;
    }
    const dirty = LOS.store.dirtyRecs();
    if (!dirty.length) return;
    clearRetryTimer(); // a manual save supersedes any countdown
    const { savedUrls, failures, retryable } = await saveRecs(dirty, token);
    if (failures.length) {
      if (retryable) onSaveFailure(); // the automatic retry countdown
      else { saveFailed = false; updateRetryUI(); }
      LOS.status.set(
        `Save failed for ${U.plural(failures.length, "photo")}` +
        (savedUrls.size ? ` (${savedUrls.size} saved)` : "") +
        ` — ${failures.length === 1 ? failures[0] : "see ⚠ failed for each"}. Details & coordinates: ⚠ failed`, false);
    } else {
      onSaveSuccess();
      LOS.status.set(`Saved ${U.plural(savedUrls.size, "photo")} (wikitext + SDC) ✓`, false);
    }
  }

  /** The shared save loop (Save button + autosave). Each photo is saved as it
      was when its save started; the edits that made up that state leave the
      undo stack. A photo edited again mid-save stays unsaved for the rest. */
  async function saveRecs(recs, token, auto) {
    saving = true;
    LOS.edit.updateEditUI();
    const savedUrls = new Set(), failures = [];
    let retryable = false;
    for (let i = 0; i < recs.length; i++) {
      const rec = recs[i];
      const snap = {
        cam: rec.cam && rec.cam.slice(), obj: rec.obj && rec.obj.slice(),
        origCam: rec.origCam && rec.origCam.slice(), origObj: rec.origObj && rec.origObj.slice(),
      };
      const included = LOS.edit.editsFor(rec.url).map((x) => x.edit);
      LOS.status.set(`${auto ? "Autosaving" : "Saving"} ${recs.length > 1 ? `${i + 1}/${recs.length} — ` : ""}${U.prettyTitle(rec.title)}`, true);
      try {
        await savePhotoEdits(rec, token, snap);
        rec.origCam = snap.cam; // saved: this is the new baseline
        rec.origObj = snap.obj;
        LOS.store.rebuildPhotoFeatures(rec); // drop the edited flag → filters apply again
        LOS.edit.dropEdits(included);
        savedUrls.add(rec.url);
        if (LOS.store.recDirty(rec)) LOS.autosave?.touch(rec.url); // moved again while saving
        else LOS.autosave?.cancel(rec.url, true);
        LOS.savelog?.resolve(rec.title);
      } catch (err) {
        console.warn("Save failed:", rec.title, err);
        // Keep what's needed to redo it by hand; manual saves open the list.
        LOS.savelog?.add(rec, snap, err, { open: !auto });
        failures.push(`${U.prettyTitle(rec.title)}: ${LOS.savelog ? LOS.savelog.short(err) : err.message}`);
        if (!LOS.savelog || LOS.savelog.retryable(err)) retryable = true;
      }
    }
    saving = false;
    LOS.edit.renderOverlay();
    LOS.edit.updateEditUI();
    LOS.bus.emit("save:done", { saved: savedUrls.size, failed: failures.length, auto: !!auto });
    return { savedUrls, failures, retryable };
  }

  /** Autosave: save these photos without the sign-in popup or the manual
      retry chain. Returns null if another save is running. */
  async function saveAuto(recs) {
    if (saving) return null;
    const token = await LOS.auth.getToken();
    if (!token) {
      LOS.status.set("Autosave: sign-in expired — click Save to sign in again", false);
      return { savedUrls: new Set(), failures: ["no sign-in"] };
    }
    if (saving) return null;
    const res = await saveRecs(recs, token, true);
    if (res.failures.length) {
      LOS.status.set(`Autosave failed — ${res.failures[0]}. Details & coordinates: ⚠ failed`, false);
    } else {
      LOS.status.set(`Autosaved ${recs.length === 1 ? U.prettyTitle(recs[0].title) : U.plural(res.savedUrls.size, "photo")} ✓`, false);
    }
    return res;
  }

  function init() {
    // Through the design: Codex reviews the changes before publishing.
    document.getElementById("save-btn").addEventListener("click", () => LOS.ui.policy("save"));
    $retryBtn.addEventListener("click", () => { clearRetryTimer(); saveEdits(); });
  }

  LOS.save = {
    init, saveEdits, saveAuto,
    ensureToken, actionPost, markLocationNotApplicable,
    isSaving: () => saving,
    hasToken: () => LOS.auth.hasSession(),
    isFailed: () => saveFailed,
    clearFailure: onSaveSuccess,
    updateRetryUI,
  };
})();
