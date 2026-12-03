/* Line of Sight tool — geoneed: does this photo actually need a location?

   Not every file on Commons should be geolocated: diagrams, logos, scans,
   studio shots, generic objects … Commons marks those explicitly with the
   HIDDEN category "Location not applicable" (and "Location withheld" for
   privacy), and positively with {{Location possible}} → hidden category
   "Location possible". No template or SDC statement is in common use for
   "not applicable" — the category is the convention (see
   Category:Location not applicable on Commons).

   So the estimate combines:
     1. explicit markers (certain): Location not applicable / withheld /
        possible / required
     2. file type: SVG, PDF, DjVu, audio, video, GIF → probably not
     3. category-name hints (screenshot, logo, diagram, map, portrait,
        studio, scan, document, …) → probably not
     4. camera EXIF hints ("Taken with …" hidden categories) → a real photo
   It's an ESTIMATE — files inside subcategories of "Location not
   applicable" (Screenshots, Scanned texts, …) aren't direct members, which
   is exactly what the hints try to catch. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;

  const cache = new Map();    // title -> verdict
  const inflight = new Set(); // titles being fetched
  let queue = [];
  let timer = 0;

  // Category-name hints that a file is not about a place.
  const NOT_PLACE = [
    [/screenshot/i, "screenshot"], [/\blogos?\b/i, "logo"], [/\bicons?\b/i, "icon"],
    [/diagram/i, "diagram"], [/\bcharts?\b|\bgraphs?\b|\bplots?\b/i, "chart"],
    [/locator maps?|location maps?|^Category:Maps of|\bmaps of\b/i, "map"],
    [/\bflags? of\b|coats? of arms/i, "flag / coat of arms"], [/\bsymbols?\b|emblems?/i, "symbol"],
    [/\bfonts?\b|typefaces?|lettering/i, "font"], [/signatures?/i, "signature"],
    [/scanned|scans of|\bdocuments?\b|manuscripts?|letters? by|book pages|newspaper/i, "scan / document"],
    [/portrait photographs|portraits of|headshots?/i, "portrait"],
    [/studio photograph|white background|black background|transparent background|isolated objects?/i, "studio / isolated"],
    [/macro photograph|microscop|micrographs?/i, "macro / microscopy"],
    [/x-rays?|radiograph|ct scans?|mri\b/i, "medical imaging"],
    [/\bcoins?\b|banknotes?|postage stamps?|\bstamps of\b/i, "coin / stamp"],
    [/clip ?art|illustrations?|drawings?\b|\bpaintings?\b|artworks?\b/i, "artwork / illustration"],
    [/album covers?|book covers?|posters?\b/i, "cover / poster"],
    [/\bfood\b|\bdishes\b|cuisine/i, "food"],
    [/specimens?\b|herbarium/i, "specimen"],
    [/astronomical|astrophotograph|\bthe moon\b|\bplanets?\b/i, "astronomy"],
  ];
  const NOT_PLACE_MIME = /svg|pdf|djvu|audio|ogg|wav|mpeg|webm|video|midi|gif/i;

  /** Verdict: {level, label, reasons[]}
      level: "na" (not applicable), "withheld", "unlikely" (estimate),
             "possible" (explicitly geolocatable), "needed" (no reason to doubt). */
  function judge(page) {
    const cats = (page.categories || []).map((c) => c.title);
    const mime = page.imageinfo?.[0]?.mime || "";
    const has = (re) => cats.some((c) => re.test(c));
    if (has(/^Category:Location not applicable$/i)) {
      return { level: "na", label: "Location not applicable", reasons: ["Tagged “Location not applicable” on Commons"] };
    }
    if (has(/^Category:Location withheld$/i)) {
      return { level: "withheld", label: "Location withheld", reasons: ["Tagged “Location withheld” — don't add one"] };
    }
    if (has(/^Category:Location (possible|required)$/i)) {
      return { level: "possible", label: "Location possible", reasons: ["Tagged {{Location possible}} — someone thinks it can be located"] };
    }
    const reasons = [];
    let score = 0;
    if (NOT_PLACE_MIME.test(mime)) { score += 2; reasons.push(`File type ${mime}`); }
    else if (/png/i.test(mime)) { score += 0.75; reasons.push("PNG (often a graphic or screenshot)"); }
    const hits = new Set();
    for (const c of cats) {
      for (const [re, label] of NOT_PLACE) if (re.test(c)) hits.add(label);
    }
    if (hits.size) { score += 1.25 + 0.5 * (hits.size - 1); reasons.push(`Categories suggest: ${[...hits].join(", ")}`); }
    const camera = cats.some((c) => /^Category:Taken with /i.test(c));
    if (camera) { score -= 0.75; reasons.push("Has camera EXIF (taken with a camera)"); }
    if (score >= 1.25) return { level: "unlikely", label: "Probably no location needed", reasons };
    return { level: "needed", label: "", reasons };
  }

  /** Queue titles for estimating; `onDone` fires after each finished batch. */
  let onDone = null;
  function request(titles, cb) {
    if (cb) onDone = cb;
    for (const t of titles) {
      if (!cache.has(t) && !inflight.has(t) && !queue.includes(t)) queue.push(t);
    }
    if (!timer && queue.length) timer = setTimeout(drain, 50);
  }

  async function drain() {
    timer = 0;
    while (queue.length) {
      const batch = queue.splice(0, 50);
      batch.forEach((t) => inflight.add(t));
      try {
        const res = await LOS.api.apiGETAll({
          titles: batch.join("|"), redirects: "1",
          prop: "categories|imageinfo", clprop: "hidden", cllimit: "max", iiprop: "mime",
        });
        for (const pg of res.pages) if (pg.title) cache.set(pg.title, judge(pg));
      } catch (err) {
        console.warn("Location-need estimate failed:", err);
      }
      batch.forEach((t) => { inflight.delete(t); if (!cache.has(t)) cache.set(t, { level: "needed", label: "", reasons: [] }); });
      if (onDone) onDone();
    }
  }

  const get = (title) => cache.get(title);
  const isNotNeeded = (title) => {
    const v = cache.get(title);
    return !!v && (v.level === "na" || v.level === "withheld" || v.level === "unlikely");
  };
  /** After marking a file on Commons, reflect it immediately. */
  const markNA = (title) => cache.set(title, { level: "na", label: "Location not applicable", reasons: ["Marked “Location not applicable” from this tool"] });

  /** Small HTML tag for lists ("" when there's nothing to say). */
  function tagHtml(title) {
    const v = cache.get(title);
    if (!v || v.level === "needed") return "";
    const icon = { na: "🚫", withheld: "🔒", unlikely: "❔", possible: "📍" }[v.level];
    return `<span class="gn gn-${v.level}" title="${U.escapeHtml(v.reasons.join(" · "))}">${icon} ${U.escapeHtml(v.label)}</span>`;
  }

  LOS.geoneed = { request, get, isNotNeeded, markNA, tagHtml, judge };
})();
