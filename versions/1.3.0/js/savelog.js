/* Line of Sight tool — failed saves.

   Every save that fails lands here with what's needed to finish it by hand:
   a link to the file on Commons, the coordinates that were being saved (and
   the wikitext template to paste), and what went wrong in plain words.

   Kept in localStorage on purpose: unsaved edits are lost on a reload, this
   record isn't. An entry disappears when a later save of that photo succeeds,
   or when you dismiss it. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  const LS_KEY = "los-savefail-v1";
  const COMMONS = "https://commons.wikimedia.org";
  let entries = []; // newest first: {title, url, pageId, parts:[{kind, from, to}], error, phase, status, time}

  const $panel = document.getElementById("savefail");
  const $items = document.getElementById("savefail-items");
  const $btn = document.getElementById("fail-btn");

  function load() {
    try { entries = JSON.parse(localStorage.getItem(LS_KEY) || "[]"); } catch { entries = []; }
    if (!Array.isArray(entries)) entries = [];
  }
  function store() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(entries.slice(0, 200))); } catch { /* full / disabled */ }
  }

  /** Plain-words explanation of a save error. */
  function explain(err) {
    const st = err && err.status;
    const raw = (err && err.message) || String(err);
    let why;
    if (err && err.phase === "conflict") why = `Edit conflict: ${raw}. Check the file page before redoing it.`;
    else if (st === 409) why = "Edit conflict (HTTP 409): the file page got a newer revision while saving, and re-reading it three times didn't help. Often another edit to the same file at the same moment.";
    else if (st === 401) why = "Not signed in (HTTP 401): the sign-in expired. Click Save to sign in again.";
    else if (st === 403) why = "Not allowed (HTTP 403): signed out, blocked, or the page is protected.";
    else if (st === 404) why = "File not found (HTTP 404): it may have been renamed or deleted.";
    else if (st === 429) why = "Too many edits (HTTP 429): Commons is rate-limiting. Wait a minute, then retry.";
    else if (st >= 500) why = `Commons server error (HTTP ${st}). Usually temporary: retry in a moment.`;
    else why = raw;
    if (err && err.phase === "sdc") why = `The wikitext was saved, but the structured data (SDC) failed: ${why}`;
    return why;
  }

  /** A few words for the status line (the list has the full story). */
  function short(err) {
    const st = err && err.status;
    if (err && err.phase === "conflict") return "someone else changed this location";
    const base = st === 409 ? "edit conflict (HTTP 409)" : st === 401 ? "sign-in expired (HTTP 401)"
      : st === 403 ? "not allowed (HTTP 403)" : st === 404 ? "file not found (HTTP 404)"
      : st === 429 ? "too many edits (HTTP 429)" : st >= 500 ? `Commons server error (HTTP ${st})`
      : ((err && err.message) || String(err)).slice(0, 80);
    return err && err.phase === "sdc" ? `structured data: ${base}` : base;
  }
  /** Worth an automatic retry? Not when someone else changed the location
      (a retry would overwrite them), nor for sign-in / permission / missing file. */
  const retryable = (err) => !(err && (err.phase === "conflict" || [401, 403, 404].includes(err.status)));

  function add(rec, snap, err, { open } = {}) {
    const parts = [];
    if (snap.cam && LOS.store.posChanged(snap.cam, snap.origCam)) parts.push({ kind: "camera", from: snap.origCam || null, to: snap.cam });
    if (snap.obj && LOS.store.posChanged(snap.obj, snap.origObj)) parts.push({ kind: "object", from: snap.origObj || null, to: snap.obj });
    entries = entries.filter((e) => e.title !== rec.title);
    entries.unshift({
      title: rec.title, url: rec.url, pageId: rec.pageId || null, parts,
      error: explain(err), raw: (err && err.message) || String(err),
      phase: (err && err.phase) || "", status: (err && err.status) || 0, time: Date.now(),
    });
    store();
    render();
    if (open) show();
  }

  /** A later save of this photo worked: drop its entry. */
  function resolve(title) {
    const n = entries.length;
    entries = entries.filter((e) => e.title !== title);
    if (entries.length !== n) { store(); render(); }
  }

  // ---- Formatting -----------------------------------------------------------------
  const fmtLatLon = (p) => `${p[1].toFixed(6)}, ${p[0].toFixed(6)}`;
  const tpl = (kind, p) => `{{${kind === "camera" ? "Location dec" : "Object location dec"}|${p[1].toFixed(6)}|${p[0].toFixed(6)}}}`;
  const fileUrl = (t) => `${COMMONS}/wiki/${encodeURIComponent(t.replace(/ /g, "_"))}`;
  const editUrl = (t) => `${COMMONS}/w/index.php?title=${encodeURIComponent(t.replace(/ /g, "_"))}&action=edit`;
  const label = (k) => (k === "camera" ? "📷 Camera" : "◎ Subject");
  const when = (ms) => new Date(ms).toLocaleString([], { month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" });

  /** Everything as plain text: for a note, a chat, or doing it by hand later. */
  function asText(list) {
    return list.map((e) => [
      `${U.prettyTitle(e.title)}  (${when(e.time)})`,
      `  ${fileUrl(e.title)}`,
      ...e.parts.map((p) => `  ${p.kind === "camera" ? "Camera" : "Subject"}: ${fmtLatLon(p.to)}   ${tpl(p.kind, p.to)}`),
      `  Error: ${e.error}`,
    ].join("\n")).join("\n\n");
  }

  function copy(text, btn) {
    const done = () => { if (btn) { const o = btn.textContent; btn.textContent = "copied ✓"; setTimeout(() => { btn.textContent = o; }, 1200); } };
    if (navigator.clipboard?.writeText) navigator.clipboard.writeText(text).then(done, () => window.prompt("Copy:", text));
    else window.prompt("Copy:", text);
  }

  function render() {
    const n = entries.length;
    $btn.style.display = n ? "" : "none";
    $btn.textContent = `⚠ ${n} failed`;
    $btn.title = `${U.plural(n, "save")} failed: click for the details, a link to each file and the coordinates`;
    if (!n) {
      $items.innerHTML = '<div class="empty">No failed saves.</div>';
      if ($panel.classList.contains("show")) setTimeout(hide, 900);
      LOS.edit?.updateEditUI?.();
      return;
    }
    $items.innerHTML = entries.map((e, i) => {
      const rec = LOS.store.get(e.url);
      const canRetry = rec && LOS.store.recDirty(rec);
      return `<div class="sf" data-i="${i}">` +
        `<div class="sf-h"><a href="${fileUrl(e.title)}" target="_blank" rel="noopener" title="Open the file on Commons">${U.escapeHtml(U.prettyTitle(e.title))} ↗</a><span class="sf-t">${when(e.time)}</span></div>` +
        `<div class="sf-err">⚠ ${U.escapeHtml(e.error)}</div>` +
        e.parts.map((p, k) =>
          `<div class="sf-p"><span class="sf-k">${label(p.kind)}</span>` +
            `<code>${fmtLatLon(p.to)}</code><button data-copy="ll" data-k="${k}" title="Copy latitude, longitude">copy</button>` +
            `${p.from ? `<span class="sf-was" title="Position on Commons before this edit">was ${fmtLatLon(p.from)}</span>` : '<span class="sf-was">new</span>'}` +
          `</div>` +
          `<div class="sf-w"><code>${U.escapeHtml(tpl(p.kind, p.to))}</code><button data-copy="tpl" data-k="${k}" title="Copy the template to paste into the file page">copy</button></div>`).join("") +
        `<div class="sf-a">` +
          `<a href="${editUrl(e.title)}" target="_blank" rel="noopener">✎ Edit on Commons ↗</a>` +
          (canRetry ? '<button data-act="retry" title="Try saving again (saves all unsaved photos)">↻ Retry</button>' : "") +
          (rec ? '<button data-act="locate" title="Show this photo on the map">⌖ Map</button>' : "") +
          '<button data-act="dismiss" title="Remove from this list (does not undo anything)">Dismiss</button>' +
        `</div>` +
      `</div>`;
    }).join("");
    LOS.edit?.updateEditUI?.();
  }

  const show = () => { render(); $panel.classList.add("show"); };
  const hide = () => $panel.classList.remove("show");

  function init() {
    load();
    $btn.addEventListener("click", () => ($panel.classList.contains("show") ? hide() : show()));
    document.getElementById("savefail-close").addEventListener("click", hide);
    document.getElementById("savefail-copyall").addEventListener("click", (ev) => copy(asText(entries), ev.currentTarget));
    document.getElementById("savefail-clear").addEventListener("click", () => {
      if (!entries.length || !window.confirm(`Remove all ${entries.length} entries from the failed-saves list? (Nothing on Commons changes.)`)) return;
      entries = []; store(); render();
    });
    $items.addEventListener("click", (ev) => {
      const box = ev.target.closest(".sf");
      if (!box) return;
      const e = entries[+box.getAttribute("data-i")];
      if (!e) return;
      const c = ev.target.closest("button[data-copy]");
      if (c) {
        const p = e.parts[+c.getAttribute("data-k")];
        copy(c.getAttribute("data-copy") === "ll" ? fmtLatLon(p.to) : tpl(p.kind, p.to), c);
        return;
      }
      const act = ev.target.closest("button[data-act]")?.getAttribute("data-act");
      if (act === "dismiss") { entries = entries.filter((x) => x !== e); store(); render(); }
      else if (act === "locate") LOS.locate.flyTo(e.url);
      else if (act === "retry") LOS.save.saveEdits();
    });
    render();
  }

  LOS.savelog = { init, add, resolve, explain, short, retryable, show, hide, count: () => entries.length, asText: () => asText(entries) };
})();
