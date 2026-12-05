/* Line of Sight tool — autosave with a cooldown (wish #1, "A autosave cooldown").

   Placing a point often takes a few tries, so saving every move would spam
   the file's history. Instead every photo gets its own cooldown timer: each
   edit to that photo (move, add, undo, redo) restarts it, and only when the
   photo has been left alone for the chosen time is its END RESULT saved to
   Commons, as one edit, not the steps in between.

   Off by default (it writes to Commons on your behalf); switched on from the
   edit bar, remembered in the browser. Needs a sign-in: the sign-in popup
   must come from a click, so autosave never starts it itself. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  const DELAYS = [10, 30, 60, 120, 300]; // seconds offered in the edit bar
  const MAX_FAILS = 3;                   // then leave it to the Save button

  const timers = new Map(); // url -> {id, due}
  const fails = new Map();  // url -> consecutive autosave failures
  let ticker = null;

  const S = () => LOS.settings.autosave;
  const fmt = (s) => (s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`);

  /** An edit touched this photo: (re)start its cooldown. */
  function touch(url, delaySec) {
    if (!S().on || !url) return;
    cancel(url, true);
    const ms = (delaySec || S().delay) * 1000;
    timers.set(url, { id: setTimeout(() => fire(url), ms), due: Date.now() + ms });
    startTicker();
    renderUI();
  }

  function cancel(url, quiet) {
    const t = timers.get(url);
    if (t) { clearTimeout(t.id); timers.delete(url); }
    if (!quiet) renderUI();
  }

  function cancelAll() {
    timers.forEach((t) => clearTimeout(t.id));
    timers.clear();
    renderUI();
  }

  async function fire(url) {
    timers.delete(url);
    const rec = LOS.store.get(url);
    if (!rec || !LOS.store.recDirty(rec)) { renderUI(); return; } // undone, or saved by hand meanwhile
    // Busy with this photo, or another save running → try again shortly.
    if (LOS.save.isSaving() || LOS.edit.isDragging() || LOS.edit.isPlacing()) { touch(url, 3); return; }
    if (!LOS.save.hasToken()) {
      LOS.status.set("Autosave is on, but you're not signed in: click Save once to sign in", false);
      renderUI();
      return;
    }
    const res = await LOS.save.saveAuto([rec]);
    if (!res) { touch(url, 3); return; } // a save started in between
    if (res.failures.length) {
      const n = (fails.get(url) || 0) + 1;
      fails.set(url, n);
      if (n < MAX_FAILS && res.retryable) touch(url, 30 * n); // not after a real conflict
      else {
        fails.delete(url);
        LOS.status.set(`Autosave keeps failing for ${U.prettyTitle(rec.title)}: see ⚠ failed for the coordinates, or use Save to retry`, false);
        LOS.savelog?.show();
      }
    } else {
      fails.delete(url);
    }
    renderUI();
  }

  // ---- Edit-bar UI: toggle, delay and a countdown to the next autosave ----------
  function startTicker() {
    if (!ticker) ticker = setInterval(() => { if (!timers.size) stopTicker(); renderUI(); }, 1000);
  }
  function stopTicker() { clearInterval(ticker); ticker = null; }

  /** Seconds until the soonest pending autosave, or null. */
  function nextIn() {
    let due = Infinity;
    timers.forEach((t) => { if (t.due < due) due = t.due; });
    return due === Infinity ? null : Math.max(0, Math.ceil((due - Date.now()) / 1000));
  }

  function renderUI() {
    const $on = document.getElementById("autosave-on");
    const $delay = document.getElementById("autosave-delay");
    if ($on && $on.checked !== S().on) $on.checked = S().on;
    if ($delay && $delay.options.length && +$delay.value !== S().delay) $delay.value = String(S().delay);
    document.getElementById("autosave")?.classList.toggle("on", S().on);
    LOS.edit.updateRemind?.(); // "autosave in 12 s" under the edit count
  }

  function setOn(on) {
    S().on = !!on;
    if (on) LOS.store.dirtyRecs().forEach((rec) => touch(rec.url)); // unsaved edits start their cooldown now
    else cancelAll();
    LOS.persist.saveDebounced();
    renderUI();
  }

  function setDelay(sec) {
    S().delay = DELAYS.includes(+sec) ? +sec : 30;
    // Restart the pending cooldowns with the new length.
    [...timers.keys()].forEach((url) => touch(url));
    LOS.persist.saveDebounced();
    renderUI();
  }

  function init() {
    const $on = document.getElementById("autosave-on");
    const $delay = document.getElementById("autosave-delay");
    if (!DELAYS.includes(S().delay)) S().delay = 30;
    $delay.innerHTML = DELAYS.map((d) => `<option value="${d}"${d === S().delay ? " selected" : ""}>${fmt(d)}</option>`).join("");
    $on.checked = S().on;
    $on.addEventListener("change", () => setOn($on.checked));
    $delay.addEventListener("change", () => setDelay($delay.value));
    renderUI();
  }

  LOS.autosave = {
    init, touch, cancel, cancelAll, setOn, setDelay, nextIn,
    isOn: () => S().on,
    pending: () => timers.size,
  };
})();
