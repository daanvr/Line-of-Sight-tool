/* Line of Sight tool — history: the photos you selected before, in order.

   With no photo list open, W / S step back / forward through it, so you can
   flip between the photo you're on and the ones before it. Every selection
   (map click, list row, opening a photo big) is recorded; stepping through
   the history itself doesn't re-record. Persisted (last 100). */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});

  const MAX = 100;
  let items = [];        // [{url, title}] oldest → newest
  let pos = -1;          // index of the photo we're on, -1 = "past the end"
  let stepping = false;  // a history step is selecting — don't re-record it

  function push(url) {
    if (stepping) return;
    const rec = LOS.store.get(url);
    if (!rec) return;
    // Re-selecting a photo moves it to the newest end (no duplicates).
    items = items.filter((h) => h.url !== url);
    items.push({ url, title: rec.title });
    if (items.length > MAX) items = items.slice(-MAX);
    pos = items.length - 1;
    LOS.persist.saveDebounced();
  }

  /** dir -1 = older (W), +1 = newer (S). Returns false when there's nothing
      to step to, so the key can fall through. */
  function step(dir) {
    if (!items.length) return false;
    const cur = LOS.tray.getSelectedUrl();
    let i = items.findIndex((h) => h.url === cur);
    if (i === -1) i = pos >= 0 && pos < items.length ? pos + (dir < 0 ? 1 : 0) : items.length;
    const j = i + dir;
    if (j < 0 || j >= items.length) {
      LOS.status.set(dir < 0 ? "Start of your selection history" : "End of your selection history — this is the latest photo", false);
      return true; // consumed: don't pan the map either
    }
    go(j);
    return true;
  }

  async function go(j) {
    const h = items[j];
    pos = j;
    let rec = LOS.store.get(h.url);
    if (!rec) {
      LOS.status.set("Loading that photo…", true);
      try { [rec] = await LOS.store.ensureTitles([h.title]); } catch { rec = null; }
      if (!rec) { LOS.status.set("That photo couldn't be loaded", false); return; }
    }
    stepping = true;
    try {
      LOS.tray.selectPhoto(rec.url, { preview: true });
      if (LOS.viewer.isModalOpen()) LOS.viewer.openModal({ url: rec.url, title: rec.title });
    } finally { stepping = false; }
    LOS.status.set(`History ${j + 1}/${items.length} — W older · S newer`, false);
  }

  function init(list) {
    items = (list || []).slice(-MAX);
    pos = items.length - 1;
  }

  LOS.history = { init, push, step, list: () => items };
})();
