/* Line of Sight tool — bus: a tiny event bus.
   Core modules announce what happened ("edit:placed", "tray:changed",
   "select:changed", "save:done", "prefs:<key>" …); the design layers
   (js/ui/*.js), the game layer and the help layer react. Nothing here knows
   about layout. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const subs = new Map(); // event -> Set of handlers

  /** Subscribe; returns a function that unsubscribes. */
  function on(ev, fn) {
    if (!subs.has(ev)) subs.set(ev, new Set());
    subs.get(ev).add(fn);
    return () => subs.get(ev)?.delete(fn);
  }
  function emit(ev, data) {
    const set = subs.get(ev);
    if (!set) return;
    [...set].forEach((fn) => {
      try { fn(data); } catch (err) { console.warn(`bus handler for ${ev} failed:`, err); }
    });
  }
  LOS.bus = { on, emit };
})();
