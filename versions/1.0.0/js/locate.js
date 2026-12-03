/* Line of Sight tool — locate: where is the selected photo on the map?

   The selected photo's camera / subject points get a soft pulsing ring, an
   edge pill points to it (with the distance) while it's off-screen, and F
   (or the ⌖ buttons) flies the map to it. With the "follow selection"
   setting on, the map eases to each newly selected photo by itself — but
   only when it isn't comfortably in view already, so walking a list of
   nearby photos doesn't shake the map. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  let camMarker = null, objMarker = null;
  let shownUrl = null;
  const $arrow = document.getElementById("sel-arrow");
  const map = () => LOS.mapView.map;

  /** Marker element: Mapbox positions the OUTER element with a transform, so
      the pulsing (a transform animation too) lives on an inner element. */
  function ringEl(kind) {
    const el = document.createElement("div");
    el.className = "sel-marker";
    const ring = document.createElement("div");
    ring.className = `sel-ring ${kind}`;
    el.appendChild(ring);
    return el;
  }

  /** Points of the selected photo, camera first. */
  function pointsOf(rec) {
    const pts = [];
    if (rec?.cam) pts.push(rec.cam);
    if (rec?.obj) pts.push(rec.obj);
    return pts;
  }

  /** Re-sync the rings with the current selection (cheap; call freely). */
  function update() {
    const url = LOS.tray.getSelectedUrl();
    const rec = url && LOS.store.get(url);
    if (!map()) return;
    shownUrl = rec ? url : null;
    if (!camMarker) {
      camMarker = new mapboxgl.Marker({ element: ringEl("cam"), pitchAlignment: "map", rotationAlignment: "map" });
      objMarker = new mapboxgl.Marker({ element: ringEl("obj"), pitchAlignment: "map", rotationAlignment: "map" });
    }
    if (rec?.cam) camMarker.setLngLat(rec.cam).addTo(map()); else camMarker.remove();
    if (rec?.obj) objMarker.setLngLat(rec.obj).addTo(map()); else objMarker.remove();
    LOS.mapView.setSelectedFeature(rec ? rec.id : null);
    updateArrow();
  }

  function onScreen(pt, inset) {
    const W = map().getContainer().clientWidth, H = map().getContainer().clientHeight;
    let p;
    try { p = map().project(pt); } catch { return false; }
    if (!p || !isFinite(p.x) || !isFinite(p.y)) return false;
    return p.x >= W * inset && p.x <= W * (1 - inset) && p.y >= H * inset && p.y <= H * (1 - inset);
  }

  /** Edge pill toward the selected photo while it's off-screen. */
  function updateArrow() {
    const rec = shownUrl && LOS.store.get(shownUrl);
    const pts = pointsOf(rec);
    if (!pts.length || LOS.viewer.isModalOpen()) { $arrow.style.display = "none"; return; }
    const target = pts[0];
    const $map = map().getContainer();
    const W = $map.clientWidth, H = $map.clientHeight, M = 34;
    let p;
    try { p = map().project(target); } catch { $arrow.style.display = "none"; return; }
    if (!p || !isFinite(p.x) || !isFinite(p.y) || Math.abs(p.x) > 1e5 || Math.abs(p.y) > 1e5) {
      $arrow.style.display = "none"; return;
    }
    if (pts.some((pt) => onScreen(pt, 0))) { $arrow.style.display = "none"; return; }
    // Keep clear of the photo list on the right.
    const right = document.body.classList.contains("tray-open") ? W - 330 : W - M;
    const x = U.clamp(p.x, M, Math.max(M, right)), y = U.clamp(p.y, M + 40, H - M);
    const ang = Math.atan2(p.y - y, p.x - x);
    const c = map().getCenter();
    $arrow.querySelector(".sa-dist").textContent = U.fmtDist(U.distance(c.lng, c.lat, target[0], target[1]));
    $arrow.querySelector(".sa-glyph").style.transform = `rotate(${ang}rad)`;
    $arrow.style.left = `${x}px`;
    $arrow.style.top = `${y}px`;
    $arrow.style.display = "flex";
  }

  /** Fly to the selected photo: its whole line of sight, or its one point. */
  function flyTo(url) {
    url = url || LOS.tray.getSelectedUrl() || LOS.mapView.getHoverUrl();
    const rec = url && LOS.store.get(url);
    if (!rec) { LOS.status.set("No photo selected — click one first", false); return false; }
    const pts = pointsOf(rec);
    if (!pts.length) { LOS.status.set("This photo has no location yet — press C or O to place one", false); return false; }
    if (LOS.viewer.isModalOpen()) LOS.viewer.closeModal();
    const padRight = document.body.classList.contains("tray-open") ? 340 : 80;
    if (pts.length === 2) {
      const b = new mapboxgl.LngLatBounds(pts[0], pts[0]).extend(pts[1]);
      // Keep the user's 3D view (fitBounds would reset bearing + pitch to 0).
      map().fitBounds(b, { padding: { top: 100, bottom: 100, left: 80, right: padRight }, maxZoom: 18, duration: 700, bearing: map().getBearing(), pitch: map().getPitch() });
    } else {
      map().easeTo({ center: pts[0], zoom: Math.max(map().getZoom(), 16), duration: 700 });
    }
    flash();
    return true;
  }

  /** Briefly make the rings louder — "here it is". */
  function flash() {
    for (const m of [camMarker, objMarker]) {
      const el = m && m.getElement()?.firstChild;
      if (!el) continue;
      el.classList.remove("flash");
      void el.offsetWidth; // restart the animation
      el.classList.add("flash");
    }
  }

  /** Called when the user selects a photo (not on hover). */
  function onSelect(url) {
    update();
    if (!LOS.settings.follow) return;
    const rec = LOS.store.get(url);
    const pts = pointsOf(rec);
    if (!pts.length || LOS.viewer.isModalOpen()) return;
    if (pts.every((pt) => onScreen(pt, 0.15))) return; // comfortably in view
    flyTo(url);
  }

  function setFollow(on) {
    LOS.settings.follow = !!on;
    document.querySelectorAll("[data-follow-toggle]").forEach((el) => {
      if (el.type === "checkbox") el.checked = LOS.settings.follow;
      else el.classList.toggle("on", LOS.settings.follow);
    });
    LOS.persist.saveDebounced();
    LOS.status.set(LOS.settings.follow ? "The map now follows the selected photo" : "The map no longer follows the selection", false);
  }

  function init() {
    $arrow.addEventListener("click", () => flyTo());
    map().on("move", updateArrow);
  }

  LOS.locate = { init, update, onSelect, flyTo, setFollow, updateArrow };
})();
