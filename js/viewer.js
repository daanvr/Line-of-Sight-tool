/* Line of Sight tool — viewer: the hover preview thumbnail and the full-size
   modal, plus the H-key "peek at the other view" behaviour. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;
  const W = () => LOS.config.THUMB_W;

  const $map = document.getElementById("map");
  const $preview = document.getElementById("preview");
  const $previewImg = document.getElementById("preview-img");
  const $previewCap = document.getElementById("preview-cap");
  const $modal = document.getElementById("modal");
  const $modalImg = document.getElementById("modal-img");
  const $modalMeta = document.getElementById("modal-meta");
  const $zoomWrap = document.getElementById("zoomwrap");
  const $zoomLayer = document.getElementById("zoom-layer");
  const $zoomHint = document.getElementById("zoom-hint");

  let previewToken = 0, modalToken = 0; // guard async fills against stale responses
  let previewFor = null;                // url the #preview box currently shows
  let modalState = { open: false, url: null, title: null };
  let lastModal = null;                 // {url,title} last photo opened big — H reopens it
  let peeking = false;                  // H held down: modal temporarily invisible
  let hPeekToImage = false;             // H opened the image from the map view

  // ---- Hover preview -----------------------------------------------------------
  function showPreview(p) {
    const token = ++previewToken;
    previewFor = p.url;
    const img = LOS.images;
    // Blank the <img> immediately so the previous photo never lingers, then
    // reveal the new one only once ITS load fires for the still-current token.
    $previewImg.classList.remove("loaded");
    $previewImg.removeAttribute("src");
    delete $previewImg.dataset.fallback;
    $previewImg.onload = () => {
      if (token !== previewToken) return;
      $previewImg.classList.add("loaded");
      // The user is looking at this photo — warm the modal-size version now
      // so a click opens it instantly.
      img.prefetch(img.thumbUrl(p.title, W().modal));
    };
    $previewImg.onerror = () => {
      if (token === previewToken) $previewImg.classList.remove("loaded");
    };
    const previewUrl = img.thumbUrl(p.title, W().preview);
    img.loadImage(previewUrl)
      .then((src) => {
        if (token !== previewToken) return;
        $previewImg.src = src; // served from the session cache
      })
      .catch(() => {
        if (token !== previewToken) return;
        $previewImg.dataset.fallback = img.filePathUrl(p.title, W().preview);
        $previewImg.src = previewUrl; // native load, FilePath as last resort
      });
    // Single-location photos advertise the double-click shortcut.
    const rec = LOS.store.get(p.url);
    const hint = rec && (!rec.cam || !rec.obj)
      ? `<br><span style="color:var(--edit)">double-click the dot to add the ${rec.cam ? "subject" : "camera"} location</span>`
      : "";
    const selHint = p.url === LOS.tray.getSelectedUrl() && rec && (rec.cam || rec.obj)
      ? '<br><span class="pv-hint">Selected · <b>F</b> shows it on the map · <b>Space</b> opens it big</span>'
      : "";
    const title = `<strong>${U.escapeHtml(U.prettyTitle(p.title))}</strong>`;
    $previewCap.innerHTML = `${title}<br>Loading…${hint}${selHint}`;
    $preview.classList.add("show");
    LOS.api.fetchAttribution(p.title).then((a) => {
      if (token !== previewToken) return; // user moved on — drop stale fill
      const who = a.author && a.author !== "Unknown author"
        ? `by ${U.escapeHtml(a.author)}` : "Unknown author";
      const lic = a.license ? ` · ${U.escapeHtml(a.license)}` : "";
      $previewCap.innerHTML = `${title}<br>${who}${lic}${hint}${selHint}`;
    });
  }

  function hidePreview() {
    $preview.classList.remove("show");
    previewToken++;
    previewFor = null;
    $previewImg.classList.remove("loaded");
    $previewImg.removeAttribute("src");
  }

  /** The selected photo keeps an "active" preview thumbnail: hovering another
      photo temporarily overrides it, and every hover-end path falls back here
      instead of to an empty preview. Preview ONLY — no map hover/dim (that is
      reserved for actual hovering). No-ops (cheap) when already showing it. */
  function restoreSelectedPreview() {
    if (LOS.ui.def()?.noPinnedPreview) return; // the design shows the selection in its inspector
    const url = LOS.tray.getSelectedUrl();
    if (!url) return;
    const rec = LOS.store.get(url);
    if (!rec) return;
    if (previewFor !== url || !$preview.classList.contains("show")) {
      showPreview({ url: rec.url, title: rec.title });
    }
  }

  // ---- Full-size modal -----------------------------------------------------------
  function openModal(p) {
    const token = ++modalToken;
    LOS.mapView.clearHover(); // the modal covers the map — never keep a stale hover under it
    const img = LOS.images;
    // Two-step image: the preview size is almost always in the session cache
    // already (hovering put it there), so it appears instantly; the big
    // version is swapped in the moment it's ready. On a hover→click flow the
    // big one is usually cached too — showPreview prefetches it.
    const bigUrl = img.thumbUrl(p.title, W().modal);
    let bigShown = false;
    delete $modalImg.dataset.fallback;
    img.loadImage(img.thumbUrl(p.title, W().preview))
      .then((src) => {
        if (token !== modalToken || bigShown) return;
        $modalImg.src = src;
      })
      .catch(() => {});
    img.loadImage(bigUrl)
      .then((src) => {
        if (token !== modalToken) return;
        bigShown = true;
        $modalImg.src = src;
      })
      .catch(() => {
        if (token !== modalToken) return;
        bigShown = true; // a late small must not overwrite the fallback
        $modalImg.dataset.fallback = img.filePathUrl(p.title, W().modal);
        $modalImg.src = bigUrl; // native load, FilePath as last resort
      });

    const fileUrl = `https://commons.wikimedia.org/wiki/${encodeURIComponent(p.title)}`;
    const locatorUrl = LOS.config.LOCATOR + encodeURIComponent(p.title);
    // Photos missing one of the two locations get a one-click way to place it.
    const rec = LOS.store.get(p.url);
    const addLink = rec && (!rec.cam || !rec.obj)
      ? `<a href="#" id="modal-add-loc" data-kind="${rec.cam ? "object" : "camera"}">＋ Add ${rec.cam ? "subject" : "camera"} location here</a>`
      : "";
    const hasLoc = rec && (rec.cam || rec.obj);
    $modalMeta.innerHTML =
      `<div class="title">${U.escapeHtml(U.prettyTitle(p.title))}</div>` +
      `<div class="by" id="modal-by">Loading…</div>` +
      `<div class="links">` +
        `<a href="${fileUrl}" target="_blank" rel="noopener">View on Commons ↗</a>` +
        `<a href="${locatorUrl}" target="_blank" rel="noopener">Edit location in Locator Tool ↗</a>` +
        addLink +
        (hasLoc ? `<a href="#" id="modal-locate" title="Close the photo and fly the map to it (F)">⌖ Show on map</a>` : "") +
        `<a href="#" id="modal-related" title="Browse photos related to this one in the gallery">▦ Related photos</a>` +
      `</div>` +
      `<div class="mx" id="modal-extra"><div class="mx-note">Loading categories and details…</div></div>`;
    document.getElementById("modal-add-loc")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      closeModal();
      LOS.edit.startPlacing(p.url, ev.currentTarget.getAttribute("data-kind"));
    });
    document.getElementById("modal-locate")?.addEventListener("click", (ev) => {
      ev.preventDefault();
      LOS.locate.flyTo(p.url);
    });
    document.getElementById("modal-related").addEventListener("click", (ev) => {
      ev.preventDefault();
      closeModal();
      LOS.gallery.openFor(p.title);
    });
    resetZoom();
    fillDetails(p, token);

    $modal.classList.add("show");
    $map.classList.add("blur");
    modalState = { open: true, url: p.url, title: p.title };
    lastModal = { url: p.url, title: p.title }; // H reopens this after closing
    LOS.tray.setSelected(p.url);                // C/O now place for this photo
    LOS.persist.save();
    LOS.bus.emit("viewer:open", p);
    LOS.api.fetchAttribution(p.title).then((a) => {
      if (token !== modalToken) return; // modal closed or changed
      const by = a.authorHtml && a.authorHtml.length
        ? a.authorHtml
        : (a.author ? U.escapeHtml(a.author) : "Unknown author");
      const lic = a.license ? ` &nbsp;·&nbsp; ${U.escapeHtml(a.license)}` : "";
      const el = document.getElementById("modal-by");
      if (el) el.innerHTML = `by ${by}${lic}`;
    });
  }

  function closeModal() {
    $modal.classList.remove("show");
    $map.classList.remove("blur");
    $modalImg.src = "";
    resetZoom();
    modalToken++; // discard any pending attribution fill
    modalState = { open: false, url: null, title: null };
    hPeekToImage = false;
    endModalPeek();
    $modal.classList.remove("peek"); // never leave a stale peek behind
    LOS.persist.save();
    LOS.bus.emit("viewer:close");
  }

  // ---- Under the big photo: uploader, depicts, all categories -------------------
  function chip(label, attrs, tip) {
    return `<button class="chip" ${attrs} title="${U.escapeHtml(tip || label)}">${U.escapeHtml(label)}</button>`;
  }

  async function fillDetails(p, token) {
    const A = LOS.api;
    let d;
    try { d = await A.fetchFileDetails(p.title); }
    catch {
      if (token === modalToken) document.getElementById("modal-extra").innerHTML = '<div class="mx-note">Couldn’t load the details.</div>';
      return;
    }
    if (token !== modalToken) return;
    startHiRes(d, token); // 100 % zoom needs the original — load it right away

    const rec = LOS.store.get(p.url);
    const t = U.escapeHtml(p.title);
    let html = "";

    // Uploader + own work + capture time → same-uploader galleries.
    if (d.uploader) {
      const own = d.ownWork
        ? '<span class="ok" title="The file description says “Own work” — the uploader is the photographer">own work ✓</span>'
        : '<span class="warn" title="Not marked as own work — the uploader may not be the photographer">not marked own work</span>';
      const when = d.capture
        ? ` · taken ${U.escapeHtml(d.capture.text.slice(0, d.capture.hasTime ? 16 : 10))}`
        : " · no capture date";
      html += `<div class="mx-row"><span class="mx-k">Uploader</span><span class="mx-v">` +
        `<a href="https://commons.wikimedia.org/wiki/Special:ListFiles/${encodeURIComponent(d.uploader)}" target="_blank" rel="noopener">${U.escapeHtml(d.uploader)}</a> · ${own}${when}</span></div>` +
        `<div class="mx-row"><span class="mx-k"></span><span class="mx-v">` +
          chip("▦ Taken around the same time", `data-g="timenear" data-t="${t}"`, d.capture ? "The uploader's photos taken shortly before or after this one" : "This photo has no capture date — falls back to the upload series") +
          chip("▦ Upload series", `data-g="uploads" data-t="${t}"`, "The files uploaded right before and after this one by the same uploader") +
          chip("▦ Same file-name series", `data-g="series" data-t="${t}"`, "Files whose name starts the same way") +
        `</span></div>`;
    }

    // Depicted items (SDC P180) — filled in a moment.
    html += '<div class="mx-row" id="mx-depicts" style="display:none"><span class="mx-k">Depicts</span><span class="mx-v"></span></div>';

    // Categories: visible first; hidden ones folded away.
    const vis = d.categories.filter((c) => !c.hidden);
    const hid = d.categories.filter((c) => c.hidden);
    const catChip = (c) => chip(A.catShort(c.title), `data-g="category" data-cat="${U.escapeHtml(c.title)}"`, `Browse ${A.catShort(c.title)} in the gallery`);
    html += `<div class="mx-row"><span class="mx-k">Categories</span><span class="mx-v">` +
      (vis.length ? vis.map(catChip).join("") : '<span class="mx-note">none</span>') +
      (hid.length ? `<button class="chip more" id="mx-hid-toggle">＋ ${hid.length} hidden</button>` +
        `<span id="mx-hidden" style="display:none">${hid.map(catChip).join("")}</span>` : "") +
      `</span></div>`;

    // Does it need a location at all? (only for photos missing one)
    if (rec && (!rec.cam || !rec.obj)) {
      const v = LOS.geoneed.judge({ categories: d.categories, imageinfo: [{ mime: d.mime }] });
      const tag = v.level === "needed"
        ? '<span class="mx-note">No reason to think it doesn’t need one</span>'
        : `<span class="gn gn-${v.level}">${U.escapeHtml(v.label)}</span> <span class="mx-note">${U.escapeHtml(v.reasons.join(" · "))}</span>`;
      const canMark = !rec.cam && !rec.obj && v.level !== "na" && v.level !== "withheld";
      html += `<div class="mx-row"><span class="mx-k">Location</span><span class="mx-v">${tag}` +
        (canMark ? ` <button class="chip" id="mx-mark-na" title="Adds the hidden category “Location not applicable” to the file on Commons, so geolocating tools skip it">🚫 Mark “location not applicable”</button>` : "") +
        `</span></div>`;
    }

    const box = document.getElementById("modal-extra");
    if (!box) return;
    box.innerHTML = html;
    document.getElementById("mx-hid-toggle")?.addEventListener("click", (ev) => {
      const h = document.getElementById("mx-hidden");
      const show = h.style.display === "none";
      h.style.display = show ? "" : "none";
      ev.currentTarget.textContent = show ? `− hide ${hid.length} hidden` : `＋ ${hid.length} hidden`;
    });
    document.getElementById("mx-mark-na")?.addEventListener("click", async (ev) => {
      const btn = ev.currentTarget;
      if (!window.confirm(`Add the category “Location not applicable” to ${U.prettyTitle(p.title)} on Commons?\n\nUse this only for files whose location doesn't matter (diagrams, scans, studio shots, generic objects…).`)) return;
      btn.disabled = true;
      btn.textContent = "Saving…";
      const ok = await LOS.save.markLocationNotApplicable(p.title, rec);
      btn.textContent = ok ? "✓ Marked on Commons" : "🚫 Mark “location not applicable”";
      btn.disabled = ok;
    });

    // Depicts (second request).
    if (d.pageId) {
      A.fetchDepicts(d.pageId).then((items) => {
        if (token !== modalToken || !items.length) return;
        const row = document.getElementById("mx-depicts");
        if (!row) return;
        row.querySelector(".mx-v").innerHTML = items.map((it) =>
          chip(it.label, `data-g="depicts" data-q="${it.id}" data-label="${U.escapeHtml(it.label)}"`, `Files on Commons that depict ${it.label} (${it.id})`)
        ).join("");
        row.style.display = "";
      }).catch(() => {});
    }
  }

  // ---- Zoom: hover = 100 %, click = 200 %, clipped to the photo's frame -----------
  // 100 % means one image pixel per screen (device) pixel. The original file
  // starts loading the moment the photo opens (the modal shows a 1920 px
  // thumbnail), so zooming is ready by the time the mouse moves; until it is,
  // the thumbnail stands in and a hint says the full resolution is coming.
  const zoom = { level: 1, active: false, hiSrc: null, hiLoaded: false, natW: 0, natH: 0, last: null, token: 0 };

  function resetZoom() {
    zoom.level = 1; zoom.active = false; zoom.hiSrc = null; zoom.hiLoaded = false;
    zoom.natW = 0; zoom.natH = 0; zoom.last = null; zoom.token++;
    $zoomLayer.style.display = "none";
    $zoomLayer.style.backgroundImage = "";
    $zoomHint.classList.remove("show");
    $zoomWrap.classList.remove("zooming", "z200");
  }

  function startHiRes(d, token) {
    if (token !== modalToken) return;
    const raster = /jpeg|png|webp|gif/i.test(d.mime || "");
    let src = null;
    if (d.originalUrl && raster && d.size && d.size < 60e6 && d.width * d.height < 120e6) {
      src = d.originalUrl;
      zoom.natW = d.width; zoom.natH = d.height;
    } else if (d.width) {
      // Huge originals / TIFF / SVG: a big rendered version instead.
      const w = Math.min(d.width, 3840);
      src = LOS.images.filePathUrl(d.title, w);
      zoom.natW = w; zoom.natH = Math.round(d.height * (w / d.width));
    }
    if (!src) return;
    zoom.hiSrc = src;
    const zt = zoom.token;
    const im = new Image();
    im.decoding = "async";
    im.onload = () => {
      if (zt !== zoom.token) return;
      zoom.hiLoaded = true;
      if (im.naturalWidth) { zoom.natW = im.naturalWidth; zoom.natH = im.naturalHeight; }
      if (zoom.active && zoom.last) applyZoom(zoom.last);
    };
    im.src = src;
  }

  function hint(text) {
    $zoomHint.textContent = text;
    $zoomHint.classList.toggle("show", !!text);
  }

  function applyZoom(pt) {
    const r = $modalImg.getBoundingClientRect();
    if (!r.width || !$modalImg.naturalWidth) return;
    const natW = zoom.natW || $modalImg.naturalWidth;
    const natH = zoom.natH || $modalImg.naturalHeight;
    const dpr = window.devicePixelRatio || 1;
    const bgW = (natW * zoom.level) / dpr;
    if (bgW <= r.width * 1.05) {
      // Already shown at (or above) this size — nothing to magnify.
      $zoomLayer.style.display = "none";
      $zoomWrap.classList.remove("zooming");
      hint(zoom.level === 1 ? "Shown at full size already — click for 200 %" : "This photo is small — 200 % is what you see");
      return;
    }
    const bgH = bgW * (natH / natW);
    const x = U.clamp(pt.x - r.left, 0, r.width), y = U.clamp(pt.y - r.top, 0, r.height);
    const src = zoom.hiLoaded ? zoom.hiSrc : ($modalImg.currentSrc || $modalImg.src);
    const css = `url("${src.replace(/"/g, "%22")}")`;
    if ($zoomLayer.style.backgroundImage !== css) $zoomLayer.style.backgroundImage = css;
    $zoomLayer.style.backgroundSize = `${bgW}px ${bgH}px`;
    $zoomLayer.style.backgroundPosition = `${x - (x / r.width) * bgW}px ${y - (y / r.height) * bgH}px`;
    $zoomLayer.style.display = "block";
    $zoomWrap.classList.add("zooming");
    $zoomWrap.classList.toggle("z200", zoom.level === 2);
    hint(`${zoom.level === 1 ? "100 %" : "200 %"}${zoom.hiLoaded || !zoom.hiSrc ? "" : " · loading full resolution…"} · click for ${zoom.level === 1 ? "200 %" : "100 %"}`);
  }

  function initZoom() {
    // Only an actual mouse MOVE starts the zoom (not merely opening the photo
    // under a resting cursor).
    $zoomWrap.addEventListener("mousemove", (e) => {
      if (peeking) return;
      zoom.active = true;
      zoom.last = { x: e.clientX, y: e.clientY };
      applyZoom(zoom.last);
    });
    $zoomWrap.addEventListener("mouseleave", () => {
      zoom.active = false;
      $zoomLayer.style.display = "none";
      $zoomWrap.classList.remove("zooming");
      hint("");
    });
    $zoomWrap.addEventListener("click", (e) => {
      zoom.level = zoom.level === 1 ? 2 : 1;
      zoom.active = true;
      zoom.last = { x: e.clientX, y: e.clientY };
      applyZoom(zoom.last);
    });
  }

  // ---- H key: hold to peek at the OTHER view (map ⇄ big image) -----------------
  // While H is down the view flips — photo open → see the map, map in view →
  // see the last photo. Releasing H always returns to the previous state.
  // Space (toggleModalView) does the same flip, but permanently.
  function startModalPeek() {
    if (peeking || !modalState.open) return;
    peeking = true;
    $modal.classList.add("peek");
    $map.classList.remove("blur"); // actually show the map beneath
  }
  function endModalPeek() {
    if (!peeking) return;
    peeking = false;
    $modal.classList.remove("peek");
    if (modalState.open) $map.classList.add("blur");
  }

  /** What H/Space should show big: the photo under the cursor right now wins,
      then the SELECTED photo (arrow keys / list clicks move this), then the
      last photo that was open. openModal clears hover, so a hover can never
      go stale behind an open photo. */
  function bigViewTarget() {
    // In the gallery the photo under the mouse wins (it's registered on the fly).
    const g = !modalState.open && LOS.gallery.isOpen() && LOS.gallery.hoverRec();
    if (g) return g;
    const url = LOS.mapView.getHoverUrl() || LOS.tray.getSelectedUrl();
    if (url) {
      const rec = LOS.store.get(url);
      if (rec) return { url: rec.url, title: rec.title };
    }
    return lastModal;
  }

  function handleHKey(e) {
    if (e.repeat) return;
    const target = bigViewTarget();
    if (modalState.open) startModalPeek();
    else if (target) { hPeekToImage = true; openModal(target); }
    else LOS.status.set("No photo selected yet — click one on the map or in the list first", false);
  }
  function onHKeyUp() {
    endModalPeek();
    if (hPeekToImage && modalState.open) closeModal(); // closeModal resets the flag
  }
  function toggleModalView() {
    const target = bigViewTarget();
    if (modalState.open) closeModal();
    else if (target) openModal(target);
    else LOS.status.set("No photo selected yet — click one on the map or in the list first", false);
  }

  function init(restored) {
    lastModal = restored.lastModal;
    document.getElementById("modal-close").addEventListener("click", closeModal);
    $modal.addEventListener("click", (e) => { if (e.target === $modal) closeModal(); });
    initZoom();
    // Category / depicts / uploader chips → the gallery.
    $modalMeta.addEventListener("click", (e) => {
      const c = e.target.closest("button.chip[data-g]");
      if (!c) return;
      const g = c.getAttribute("data-g");
      const title = modalState.title; // the gallery keeps this photo as its context
      closeModal();
      if (g === "category") LOS.gallery.open({ type: "category", cat: c.getAttribute("data-cat"), title });
      else if (g === "depicts") LOS.gallery.open({ type: "depicts", q: c.getAttribute("data-q"), label: c.getAttribute("data-label"), title });
      else LOS.gallery.open({ type: g, title: c.getAttribute("data-t") || title });
    });
  }

  LOS.viewer = {
    init,
    showPreview, hidePreview, restoreSelectedPreview,
    openModal, closeModal,
    handleHKey, onHKeyUp, toggleModalView,
    isModalOpen: () => modalState.open,
    getModalState: () => modalState,
    getLastModal: () => lastModal,
  };
})();
