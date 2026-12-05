/* Line of Sight tool — prefs: the settings added with the three designs.

   They live under their OWN localStorage key: archived versions
   (versions/X.Y.Z/) rewrite the two older keys ("los-state-v1", "los-ui-v2")
   without the fields they don't know, and must not wipe these.

   design            classic | modern | codex
   clutter           explore | quiet | focus   (how much of the other photos the map shows)
   quietInteractive  in "quiet": do the other photos react to hover and click
   hoverPreview      hover a dot → preview, others dim, Space opens it
   game              placing animations, progress, small rewards
   autoNext          go to the next photo that needs work once one is complete
   reviewSkip        (Codex) publish without the review dialog
   introSeen         {design: true} once its first-time intro was dismissed
   savedTotal        photos saved to Commons from this browser (a counter)       */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const KEY = "los-prefs-v3";

  const DEFAULTS = {
    design: "classic", clutter: "explore", quietInteractive: true,
    hoverPreview: true, game: true, autoNext: false, reviewSkip: false,
    introSeen: {}, savedTotal: 0, phone: {}, modern: {}, codex: {},
  };
  const VALID = {
    design: (v) => ["classic", "modern", "codex"].includes(v),
    clutter: (v) => ["explore", "quiet", "focus"].includes(v),
  };
  const data = JSON.parse(JSON.stringify(DEFAULTS));

  function load() {
    let s = null;
    try { s = JSON.parse(localStorage.getItem(KEY) || "null"); } catch { s = null; }
    if (!s || typeof s !== "object") return;
    for (const k of Object.keys(DEFAULTS)) {
      if (s[k] === undefined || typeof s[k] !== typeof DEFAULTS[k]) continue;
      if (VALID[k] && !VALID[k](s[k])) continue;
      data[k] = s[k];
    }
  }
  function save() {
    try { localStorage.setItem(KEY, JSON.stringify(data)); } catch { /* storage off / full */ }
  }

  const get = (k) => data[k];
  function set(k, v) {
    if (!(k in DEFAULTS)) return;
    if (VALID[k] && !VALID[k](v)) return;
    const same = data[k] === v;
    data[k] = v;
    save();
    if (!same) {
      LOS.bus.emit(`prefs:${k}`, v);
      LOS.bus.emit("prefs", k);
    }
  }
  /** Shallow-merge into an object-valued pref (introSeen, phone). */
  function merge(k, obj) {
    data[k] = Object.assign({}, data[k], obj);
    save();
    LOS.bus.emit(`prefs:${k}`, data[k]);
    LOS.bus.emit("prefs", k);
  }

  load();
  LOS.prefs = { get, set, merge, toggle: (k) => set(k, !data[k]) };
})();
