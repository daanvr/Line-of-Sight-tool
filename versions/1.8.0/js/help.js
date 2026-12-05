/* Line of Sight tool — help: the keys overview and the first-time intro.

   `?` opens the keys overview: the shared keys plus the ones the active
   design adds (its definition lists them), and a line on how that design
   works. The first time a design is used a small intro card walks through
   its model in a few steps; it never blocks the page and is dismissed for
   good with one click. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  // Shared by all designs. [keys, what it does]
  const SHARED = [
    ["Photos", [
      ["↑ ↓  or  W S", "Walk the photo list (also while a photo is open big). With no list: step through the photos you selected before."],
      ["N  /  ⇧N", "Next / previous photo in the list that still needs a location."],
      ["Space", "Open the photo big, and back to the map. In the gallery: open the photo under the mouse."],
      ["H (hold)", "Peek at the other view: the map behind an open photo, or the last photo over the map."],
      ["G", "Gallery of photos related to the selected one."],
      ["F", "Fly the map to the selected photo."],
    ]],
    ["Placing", [
      ["Q  or  C", "Place or move the camera of the selected photo: then click the map."],
      ["E  or  O", "Place or move its subject."],
      ["A  /  D", "Undo / redo (also ⌘Z / ⇧⌘Z)."],
      ["⇧E", "Move points: switch dragging of points on and off (edit mode)."],
      ["Esc", "Cancel placing, close what is open, deselect."],
    ]],
    ["Map", [
      ["1", "Focus: only the selected photo and unsaved edits are on the map."],
      ["2", "Quiet: other photos small and faint."],
      ["3", "Explore: everything, fully active."],
      ["I", "In quiet: other photos react to the mouse, or not."],
      ["P", "Preview on hover on / off."],
    ]],
    ["Help", [["?", "This overview."]]],
  ];

  let $help = null, $coach = null;
  let step = 0;

  const isOpen = () => !!$help && $help.classList.contains("show");

  function render() {
    const d = LOS.ui.def() || {};
    const info = LOS.ui.DESIGNS.find((x) => x.id === LOS.ui.current()) || {};
    const groups = SHARED.map(([g, rows]) => [g, rows.slice()]);
    for (const [g, rows] of d.keys || []) {
      const hit = groups.find((x) => x[0] === g);
      if (hit) hit[1].push(...rows); else groups.splice(groups.length - 1, 0, [g, rows]);
    }
    const replaced = new Set(d.replacedKeys || []);
    let html = `<div class="hp-design"><b>${U.escapeHtml(info.label || "")} design.</b> ${U.escapeHtml(d.summary || info.blurb || "")}</div>`;
    html += '<div class="hp-cols">';
    for (const [g, rows] of groups) {
      html += `<div class="hp-group"><div class="hp-g">${U.escapeHtml(g)}</div>` +
        rows.filter((r) => !replaced.has(r[0])).map((r) =>
          `<div class="hp-row"><span class="hp-k">${r[0].split(/\s+/).map((k) => (/^(or|\/)$/.test(k) ? `<i>${k}</i>` : `<kbd>${U.escapeHtml(k)}</kbd>`)).join(" ")}</span><span class="hp-d">${U.escapeHtml(r[1])}</span></div>`).join("") +
        "</div>";
    }
    html += "</div>";
    html += '<div class="hp-foot"><button type="button" data-cmd="help.intro">Show the intro of this design again</button>' +
      '<span class="hp-sw">Design ' + LOS.ui.designSwitchHtml() + "</span></div>";
    $help.querySelector(".hp-body").innerHTML = html;
    LOS.ui.sync();
  }

  function open() { render(); $help.classList.add("show"); }
  function close() { $help.classList.remove("show"); }
  function toggle() { if (isOpen()) close(); else open(); }

  // ---- First-time intro ---------------------------------------------------------------
  function renderCoach() {
    const d = LOS.ui.def() || {};
    const steps = (LOS.ui.isPhone() && d.introPhone) || d.intro || [];
    if (!steps.length) { $coach.classList.remove("show"); return; }
    step = U.clamp(step, 0, steps.length - 1);
    const s = steps[step];
    const last = step === steps.length - 1;
    $coach.innerHTML =
      `<button type="button" class="co-x" data-co="done" aria-label="Close the intro">×</button>` +
      `<div class="co-n">${step + 1} / ${steps.length}</div>` +
      `<div class="co-t">${U.escapeHtml(s[0])}</div><div class="co-d">${s[1]}</div>` +
      `<div class="co-b">${step ? '<button type="button" data-co="prev">Back</button>' : ""}` +
      `<button type="button" class="primary" data-co="${last ? "done" : "next"}">${last ? "Got it" : "Next"}</button>` +
      `<button type="button" class="co-skip" data-co="done">${last ? "" : "Skip"}</button></div>`;
    $coach.classList.add("show");
  }

  /** Show the intro (force = even when it was seen before). */
  function intro(force) {
    const id = LOS.ui.current();
    const key = LOS.ui.isPhone() ? `${id}-phone` : id;
    if (!force && LOS.prefs.get("introSeen")[key]) { $coach.classList.remove("show"); return; }
    close();
    step = 0;
    renderCoach();
  }
  function coachDone() {
    const id = LOS.ui.current();
    LOS.prefs.merge("introSeen", { [LOS.ui.isPhone() ? `${id}-phone` : id]: true });
    $coach.classList.remove("show");
  }

  function closeAny() {
    if (isOpen()) { close(); return true; }
    return false;
  }

  function init() {
    $help = document.createElement("div");
    $help.id = "help";
    $help.innerHTML = '<div class="tkbox"><div class="tk-head"><b>Keys &amp; help</b><button class="gclose" id="help-close" aria-label="Close">×</button></div><div class="hp-body"></div></div>';
    document.body.appendChild($help);
    $help.addEventListener("click", (e) => { if (e.target === $help || e.target.id === "help-close") close(); });

    $coach = document.createElement("div");
    $coach.id = "coach";
    document.body.appendChild($coach);
    $coach.addEventListener("click", (e) => {
      const a = e.target.closest("[data-co]")?.getAttribute("data-co");
      if (a === "next") { step++; renderCoach(); }
      else if (a === "prev") { step--; renderCoach(); }
      else if (a === "done") coachDone();
    });

    // Never shine through the big photo.
    LOS.bus.on("viewer:open", () => $coach.classList.add("behind"));
    LOS.bus.on("viewer:close", () => $coach.classList.remove("behind"));
    LOS.bus.on("ui:mounted", () => { if (isOpen()) render(); setTimeout(() => intro(false), 600); });
  }

  LOS.help = { init, open, close, toggle, isOpen, closeAny, intro };
})();
