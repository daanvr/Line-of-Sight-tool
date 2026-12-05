/* Line of Sight tool — inspector: the SELECTED photo, kept next to the map.

   Classic shows the selected photo in the floating preview box. Designs with
   docks (Modern, Codex) show it here instead: the photo large, its two
   locations as the two main buttons (state + key), distance and direction,
   previous / next, and the ways out (open big, related photos, Commons).

   One element, #inspector, built once and parked in #pool; the active design
   moves it into its layout. A design can pass class names for the buttons
   (its definition's `insp` map) so the markup carries, say, Codex classes,
   and a function `locHtml(kind, rec)` to draw the two locations itself. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  let $el = null, $img = null;
  let token = 0, shownUrl = null;
  const COMPASS = ["N", "NE", "E", "SE", "S", "SW", "W", "NW"];

  function cls(name, fallback) {
    const m = (LOS.ui.def() && LOS.ui.def().insp) || {};
    return m[name] || fallback || "";
  }

  function locButton(kind, rec) {
    // A design may draw the two locations its own way (Codex: labelled fields).
    const own = LOS.ui.def() && LOS.ui.def().insp && LOS.ui.def().insp.locHtml;
    if (own) return own(kind, rec);
    const cam = kind === "camera";
    const pos = cam ? rec.cam : rec.obj;
    const orig = cam ? rec.origCam : rec.origObj;
    const edited = !!pos && LOS.store.posChanged(pos, orig);
    const state = !pos ? "miss" : edited ? "edited" : "has";
    const text = !pos ? "Missing: place it" : edited ? "Moved, not saved" : "Set";
    return `<button type="button" class="insp-loc ${cam ? "cam" : "obj"} ${state} ${cls("loc")}" data-cmd="${cam ? "place.camera" : "place.object"}" ` +
      `title="${pos ? "Move" : "Place"} the ${cam ? "camera" : "subject"} location: then click the map (${cam ? "Q" : "E"})">` +
      `<span class="il-ic">${LOS.ui.icon(cam ? "camera" : "subject")}</span>` +
      `<span class="il-txt"><b>${cam ? "Camera" : "Subject"}</b><i>${text}</i></span><kbd>${cam ? "Q" : "E"}</kbd></button>`;
  }

  function render() {
    if (!$el) return;
    const url = LOS.tray.getSelectedUrl();
    const rec = url && LOS.store.get(url);
    $el.classList.toggle("empty", !rec);
    const $body = $el.querySelector(".insp-body");
    if (!rec) {
      shownUrl = null;
      $body.innerHTML = "";
      return;
    }
    const b = cls("btn", "insp-btn");
    const list = LOS.tray.visibleUrls();
    const at = list.indexOf(url);
    let facts = "";
    if (rec.cam && rec.obj) {
      const d = U.distance(rec.cam[0], rec.cam[1], rec.obj[0], rec.obj[1]);
      const br = (U.bearing(rec.cam[0], rec.cam[1], rec.obj[0], rec.obj[1]) + 360) % 360;
      facts = `<span title="Distance from the camera to the subject">↔ ${U.fmtDist(d)}</span>` +
        `<span title="The direction the photo faces">facing ${Math.round(br)}° ${COMPASS[Math.round(br / 45) % 8]}</span>`;
    } else if (rec.cam || rec.obj) {
      facts = `<span class="insp-todo">${rec.cam ? "Subject" : "Camera"} location is missing</span>`;
    } else {
      facts = '<span class="insp-todo">No location yet</span>';
    }
    const file = encodeURIComponent(rec.title.replace(/ /g, "_"));
    $body.innerHTML =
      `<div class="insp-title" title="${U.escapeHtml(rec.title)}">${U.escapeHtml(U.prettyTitle(rec.title))}</div>` +
      '<div class="insp-by"></div>' +
      `<div class="insp-locs">${locButton("camera", rec)}${locButton("object", rec)}</div>` +
      `<div class="insp-facts">${facts}</div>` +
      '<div class="insp-nav">' +
        `<button type="button" class="${b}" data-cmd="nav.prev" title="Previous photo in the list (↑ or W)">${LOS.ui.icon("prev")} Previous</button>` +
        `<span class="insp-pos">${at >= 0 ? `${at + 1} / ${list.length}` : (list.length ? "not in the list" : "")}</span>` +
        `<button type="button" class="${b}" data-cmd="nav.next" title="Next photo in the list (↓ or S)">Next ${LOS.ui.icon("next")}</button>` +
      "</div>" +
      '<div class="insp-acts">' +
        `<button type="button" class="${b} ${cls("quiet")}" data-cmd="next.todo" title="Next photo that still needs a location (N)">Next to do <kbd>N</kbd></button>` +
        `<button type="button" class="${b} ${cls("quiet")}" data-cmd="locate.fly" title="Show this photo on the map (F)">${LOS.ui.icon("locate")} On map</button>` +
        `<button type="button" class="${b} ${cls("quiet")}" data-cmd="gallery.related" title="Photos related to this one (G)">${LOS.ui.icon("gallery")} Related</button>` +
        `<a class="${b} ${cls("quiet")}" href="https://commons.wikimedia.org/wiki/${file}" target="_blank" rel="noopener" title="Open the file page on Wikimedia Commons">Commons ${LOS.ui.icon("external")}</a>` +
      "</div>";
    LOS.ui.sync();

    if (shownUrl !== url) {
      shownUrl = url;
      const t = ++token;
      const im = LOS.images;
      $img.classList.remove("loaded");
      $img.removeAttribute("src");
      $img.alt = U.prettyTitle(rec.title);
      $img.onload = () => { if (t === token) $img.classList.add("loaded"); };
      const src = im.thumbUrl(rec.title, LOS.config.THUMB_W.preview);
      im.loadImage(src).then((s) => { if (t === token) $img.src = s; })
        .catch(() => { if (t === token) $img.src = src; });
    }
    const t2 = token;
    LOS.api.fetchAttribution(rec.title).then((a) => {
      if (t2 !== token || !$el) return;
      const by = $el.querySelector(".insp-by");
      if (!by) return;
      const who = a.author && a.author !== "Unknown author" ? `by ${U.escapeHtml(a.author)}` : "Unknown author";
      by.innerHTML = `${who}${a.license ? ` · ${U.escapeHtml(a.license)}` : ""}`;
    }).catch(() => {});
  }

  function init() {
    $el = document.createElement("div");
    $el.id = "inspector";
    $el.className = "insp empty";
    $el.innerHTML =
      '<div class="insp-empty"><b>No photo selected</b><span>Click a photo on the map or in the list. It shows here, next to the map, with its camera and subject location.</span></div>' +
      '<button type="button" class="insp-photo" data-cmd="viewer.open" title="Open the photo big (Space)">' +
        '<img id="insp-img" alt="" decoding="async"><span class="insp-zoom">Space · open big</span></button>' +
      '<div class="insp-body"></div>';
    document.getElementById("pool").appendChild($el);
    $img = $el.querySelector("#insp-img");
    const later = U.debounce(render, 40);
    ["select:changed", "edit:changed", "tray:changed", "ui:mounted", "placing"].forEach((ev) => LOS.bus.on(ev, later));
  }

  LOS.inspector = { init, render, el: () => $el };
})();
