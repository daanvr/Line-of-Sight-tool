/* Line of Sight tool — game: confirmations, progress and small rewards.

   Tasteful and never in the way: nothing here blocks a click or steals a key.
   One switch turns it all off (LOS.prefs "game"); the system "reduce motion"
   setting keeps the information and drops the movement.

   - Placing a CAMERA: a viewfinder closes on the point (four corner brackets
     and a white flash). Placing a SUBJECT: orange rings converge on it like a
     target locking. Two shapes, two colours — no doubt which was placed.
   - A photo that now has both points: its line of sight draws itself, with a
     toast giving the distance.
   - The list shows "12 of 40 complete" with a bar; the session chip counts
     points placed and photos completed since the page opened.
   - Milestones at 5 / 10 / 25 / 50 / 100 points, a short celebration when the
     whole list is complete, and a running total of photos saved.          */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  const MILESTONES = [5, 10, 25, 50, 100, 250, 500];
  const session = { points: 0, cameras: 0, subjects: 0, completed: 0, saved: 0 };
  const completedUrls = new Set(); // photos completed this session (undo takes them out)
  let listWasDone = false;

  const on = () => !!LOS.prefs.get("game");
  const map = () => LOS.mapView.map;

  // ---- Effects on the map ---------------------------------------------------------------
  /** A short DOM animation pinned to a map position. */
  function burst(lngLat, kind, small) {
    if (!on() || !lngLat || !map()) return;
    const el = document.createElement("div");
    el.className = `fx fx-${kind}${small ? " fx-small" : ""}`;
    el.innerHTML = kind === "camera"
      ? '<i class="fx-b tl"></i><i class="fx-b tr"></i><i class="fx-b bl"></i><i class="fx-b br"></i><i class="fx-flash"></i>'
      : '<i class="fx-r r1"></i><i class="fx-r r2"></i><i class="fx-r r3"></i><i class="fx-dot"></i>';
    const m = new mapboxgl.Marker({ element: el }).setLngLat(lngLat).addTo(map());
    setTimeout(() => m.remove(), 1100);
  }

  /** The line of sight draws itself from the camera to the subject. */
  function drawLine(rec) {
    if (!on() || !rec || !rec.cam || !rec.obj || !map()) return;
    let a, b;
    try { a = map().project(rec.cam); b = map().project(rec.obj); } catch { return; }
    if (![a.x, a.y, b.x, b.y].every(isFinite)) return;
    const len = Math.hypot(b.x - a.x, b.y - a.y);
    if (len < 8 || len > 6000) return;
    const el = document.createElement("div");
    el.className = "fx-line";
    el.style.left = `${a.x}px`;
    el.style.top = `${a.y}px`;
    el.style.width = `${len}px`;
    el.style.transform = `rotate(${Math.atan2(b.y - a.y, b.x - a.x)}rad)`;
    map().getCanvasContainer().appendChild(el);
    setTimeout(() => el.remove(), 1000);
  }

  /** A handful of sparks from the middle of the screen: the list is done. */
  function celebrate() {
    if (!on()) return;
    const box = document.createElement("div");
    box.className = "fx-party";
    for (let i = 0; i < 18; i++) {
      const s = document.createElement("i");
      const ang = (i / 18) * Math.PI * 2, d = 90 + (i % 3) * 45;
      s.style.setProperty("--dx", `${Math.cos(ang) * d}px`);
      s.style.setProperty("--dy", `${Math.sin(ang) * d}px`);
      s.className = `c${i % 3}`;
      box.appendChild(s);
    }
    document.body.appendChild(box);
    setTimeout(() => box.remove(), 1500);
  }

  // ---- What happened ----------------------------------------------------------------------
  function onPlaced(e) {
    const rec = LOS.store.get(e.url);
    session.points++;
    if (e.kind === "camera") session.cameras++; else session.subjects++;
    burst(e.to, e.kind === "camera" ? "camera" : "subject", e.how === "drag");
    if (e.nowComplete && !e.wasComplete && rec) {
      if (!completedUrls.has(e.url)) { completedUrls.add(e.url); session.completed++; }
      setTimeout(() => drawLine(LOS.store.get(e.url)), 180);
      if (on()) {
        const d = U.fmtDist(U.distance(rec.cam[0], rec.cam[1], rec.obj[0], rec.obj[1]));
        LOS.ui.toast(`Line of sight complete · ${d}`, { kind: "ok" });
      }
      // Optional: straight on to the next photo that needs work.
      if (LOS.prefs.get("autoNext") && LOS.tray.isOpen() && !LOS.gallery.isParked?.()) {
        setTimeout(() => {
          if (LOS.tray.getSelectedUrl() === e.url && !LOS.edit.isPlacing()) LOS.tray.todoNav(1);
        }, 900);
      }
    }
    if (on() && MILESTONES.includes(session.points)) {
      setTimeout(() => LOS.ui.toast(`${session.points} points placed this session`, { kind: "ok" }), 600);
    }
    render();
  }

  function onSaved(e) {
    if (!e || !e.saved) return;
    session.saved += e.saved;
    const total = (LOS.prefs.get("savedTotal") || 0) + e.saved;
    LOS.prefs.set("savedTotal", total);
    if (on()) LOS.ui.toast(`Saved ${U.plural(e.saved, "photo")} · ${total} saved from this browser`, { kind: "ok" });
    render();
  }

  // ---- Progress: the list bar and the session chip ---------------------------------------
  function render() {
    const $bar = document.getElementById("tray-progress");
    const p = LOS.tray.progress();
    if ($bar) {
      $bar.style.display = p.total ? "" : "none";
      const pct = p.total ? Math.round((p.complete / p.total) * 100) : 0;
      $bar.querySelector("i").style.width = `${pct}%`;
      $bar.querySelector(".tprog-txt").textContent = p.total
        ? `${p.complete} of ${p.total} complete${p.todo ? "" : " ✓"}`
        : "";
      $bar.classList.toggle("done", p.total > 0 && !p.todo);
    }
    // The whole list complete → one short celebration (not on load, not twice).
    const done = p.total > 1 && !p.todo;
    if (done && !listWasDone && session.points > 0) {
      celebrate();
      if (on()) LOS.ui.toast(`List complete — all ${p.total} photos have a camera and a subject`, { kind: "ok", ms: 4500 });
    }
    listWasDone = done;

    const $chip = document.getElementById("game-chip");
    if ($chip) {
      $chip.innerHTML = `<span class="gc-pt" title="Points placed this session">${LOS.ui.icon("subject")} ${session.points}</span>` +
        `<span class="gc-ok" title="Photos completed this session">${LOS.ui.icon("check")} ${session.completed}</span>`;
      $chip.classList.toggle("zero", !session.points);
    }
    const $pop = document.getElementById("pop-game");
    if ($pop && $pop.classList.contains("open")) renderPop();
  }

  function renderPop() {
    const $pop = document.getElementById("pop-game");
    if (!$pop) return;
    const p = LOS.tray.progress();
    const row = (k, v) => `<div class="gp-row"><span>${k}</span><b>${v}</b></div>`;
    $pop.innerHTML = '<div class="gp-h">This session</div>' +
      row("Points placed", `${session.points} <small>(${session.cameras} camera · ${session.subjects} subject)</small>`) +
      row("Photos completed", session.completed) +
      row("Photos saved", session.saved) +
      (p.total ? row("This list", `${p.complete} of ${p.total} complete`) : "") +
      row("Saved from this browser, ever", LOS.prefs.get("savedTotal") || 0) +
      '<label class="gp-opt"><input type="checkbox" data-pref="game"> Animations, progress and rewards</label>' +
      '<label class="gp-opt"><input type="checkbox" data-pref="autoNext"> Go to the next photo once one is complete</label>';
    LOS.ui.sync();
  }

  function init() {
    LOS.bus.on("edit:placed", onPlaced);
    LOS.bus.on("save:done", onSaved);
    LOS.bus.on("tray:changed", render);
    LOS.bus.on("ui:mounted", render);
    LOS.bus.on("prefs:game", render);
    LOS.bus.on("ui:pop", (e) => { if (e.id === "pop-game") renderPop(); });
    // An undo can take a completion back.
    LOS.bus.on("edit:changed", () => {
      for (const u of [...completedUrls]) {
        const r = LOS.store.get(u);
        if (!r || !r.cam || !r.obj) { completedUrls.delete(u); session.completed = Math.max(0, session.completed - 1); }
      }
      render();
    });
  }

  LOS.game = { init, burst, drawLine, celebrate, session: () => ({ ...session }), render };
})();
