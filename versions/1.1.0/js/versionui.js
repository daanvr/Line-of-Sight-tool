/* Line of Sight tool — versionUI: the version badge, the "what's new" /
   older-versions panel, and the "a newer version is live" notice.

   The site root always serves the latest version; every release is also
   kept as a frozen copy under versions/X.Y.Z/ (see tools/release.sh), so a
   user can go back to an earlier version and return. version.json at the
   root names the live version — the page polls it so an open tab learns
   about a new release. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  const $badge = document.getElementById("ver-badge");
  const $panel = document.getElementById("verpanel");
  const $body = document.getElementById("ver-body");
  const $notice = document.getElementById("ver-notice");

  let seen = null; // last version whose what's-new the user saw

  const isOpen = () => $panel.classList.contains("show");
  function close() { $panel.classList.remove("show"); }

  function render() {
    const V = LOS.version;
    let html = "";
    if (V.isArchived) {
      html += `<div class="ver-arch">You're using archived version <b>${V.VERSION}</b>. <a href="${V.siteRoot()}">Go to the latest version →</a></div>`;
    }
    html += '<div class="ver-intro">Every version stays available: open an older one if something worked better before — your settings and photos list carry over (they live in this browser).</div>';
    for (const e of V.CHANGELOG) {
      const current = e.v === V.VERSION;
      const link = current
        ? '<span class="ver-here">you are here</span>'
        : (e.archived
          ? `<a href="${V.archiveUrl(e.v)}" title="Open version ${e.v}">open this version ↗</a>`
          : '<span class="ver-na" title="Released before versions were archived">not archived</span>');
      html += `<div class="ver-item${current ? " current" : ""}">` +
        `<div class="ver-h"><span class="ver-v">v${e.v}</span><span class="ver-t">${U.escapeHtml(e.title)}</span><span class="ver-d">${e.date}</span>${link}</div>` +
        `<ul>${e.changes.map((c) => `<li>${U.escapeHtml(c)}</li>`).join("")}</ul></div>`;
    }
    html += `<div class="ver-foot">Full history: <a href="https://github.com/daanvr/Line-of-Sight-tool/blob/main/CHANGELOG.md" target="_blank" rel="noopener">CHANGELOG.md</a> · ` +
      `<a href="https://github.com/daanvr/Line-of-Sight-tool/commits/main" target="_blank" rel="noopener">all commits</a></div>`;
    $body.innerHTML = html;
  }

  function open() {
    render();
    $panel.classList.add("show");
    seen = LOS.version.VERSION;
    $badge.classList.remove("new");
    LOS.persist.saveDebounced();
  }

  // ---- "A newer version is live" -------------------------------------------------
  async function checkForUpdate() {
    const V = LOS.version;
    if (location.protocol === "file:") return;
    try {
      const r = await fetch(`${V.siteRoot()}version.json?t=${Date.now()}`, { cache: "no-store" });
      if (!r.ok) return;
      const j = await r.json();
      if (!j || !j.version || j.version === V.VERSION) return;
      if (V.isArchived) return; // the archived banner already says where the latest is
      $notice.innerHTML = `Version <b>${U.escapeHtml(j.version)}</b> is live. <button id="ver-reload">Reload to update</button>` +
        (LOS.store.dirtyRecs().length ? ' <span class="ver-warn">(save your edits first)</span>' : "");
      $notice.classList.add("show");
    } catch { /* offline / blocked — try again later */ }
  }

  function init(restoredSeen) {
    const V = LOS.version;
    seen = restoredSeen;
    $badge.textContent = V.isArchived ? `v${V.VERSION} (archived)` : `v${V.VERSION}`;
    $badge.classList.toggle("archived", V.isArchived);
    // Updated since the last visit → a gentle dot on the badge.
    if (seen !== V.VERSION && !V.isArchived) {
      $badge.classList.add("new");
      $badge.title = `Updated to v${V.VERSION} — see what's new`;
    } else {
      $badge.title = "Version, what's new, and older versions";
    }
    $badge.addEventListener("click", () => (isOpen() ? close() : open()));
    document.getElementById("ver-close").addEventListener("click", close);
    $panel.addEventListener("click", (e) => { if (e.target === $panel) close(); });
    $notice.addEventListener("click", (e) => {
      if (e.target.id === "ver-reload") location.reload();
    });
    if (V.isArchived) {
      $notice.innerHTML = `Archived version ${V.VERSION}. <a href="${V.siteRoot()}">Go to the latest version →</a>`;
      $notice.classList.add("show", "arch");
    }
    setTimeout(checkForUpdate, 4000);
    setInterval(checkForUpdate, 15 * 60e3);
    document.addEventListener("visibilitychange", () => { if (!document.hidden) checkForUpdate(); });
  }

  LOS.versionUI = { init, open, close, isOpen, seenVersion: () => seen };
})();
