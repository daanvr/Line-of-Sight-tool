/* Line of Sight tool — api: anonymous Wikimedia Commons API reads.
   Generic query helpers plus cached fetchers for attribution (author/license)
   and categories. Writes live in save.js. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const C = LOS.config;
  const U = LOS.util;

  function apiGET(params) {
    // origin=* enables CORS for anonymous reads. No maxlag on interactive reads
    // (it is meant for bots; Manual:Maxlag).
    const p = new URLSearchParams({
      action: "query", format: "json", origin: "*", ...params,
    });
    return fetch(`${C.COMMONS_API}?${p}`).then((r) => r.json());
  }

  /** Follow API continuation to the end, merging `query.pages` by pageid (a
      prop over a generator returns PARTIAL pages per continue batch) and
      concatenating any `query` list arrays (categorymembers, prefixsearch, …). */
  async function apiGETAll(params, cap) {
    const pages = new Map();
    const lists = {};
    let cont = null;
    let truncated = false;
    for (let guard = 0; guard < 50; guard++) {
      const data = await apiGET(cont ? { ...params, ...cont } : params);
      if (data && data.error) throw new Error(data.error.info || data.error.code);
      const q = data && data.query;
      if (q && q.pages) {
        for (const pg of Object.values(q.pages)) {
          const key = pg.pageid != null ? pg.pageid : pg.title;
          const prev = pages.get(key);
          if (prev) {
            for (const k of Object.keys(pg)) {
              if (Array.isArray(pg[k]) && Array.isArray(prev[k])) prev[k] = prev[k].concat(pg[k]);
              else if (prev[k] === undefined) prev[k] = pg[k];
            }
          } else {
            pages.set(key, pg);
          }
        }
      }
      if (q) {
        for (const k of Object.keys(q)) {
          if (k !== "pages" && Array.isArray(q[k])) lists[k] = (lists[k] || []).concat(q[k]);
        }
      }
      if (!data || !data.continue) break;
      if (cap && pages.size >= cap) { truncated = true; break; }
      cont = data.continue;
    }
    return { pages: [...pages.values()], lists, truncated };
  }

  /** One generator batch, done properly: follows the prop continuations
      (iicontinue, cocontinue, …) until the API reports `batchcomplete`, and
      returns the generator's own continuation as `next` (null at the end) —
      pass it back as `cont` for the following page of results. Never runs
      past one generator batch, so a "load more" pager stays bounded. */
  async function apiBatch(params, cont) {
    const pages = new Map();
    let req = cont ? { ...params, ...cont } : params;
    for (let guard = 0; guard < 30; guard++) {
      const data = await apiGET(req);
      if (data && data.error) throw new Error(data.error.info || data.error.code);
      for (const pg of Object.values(data?.query?.pages || {})) {
        const key = pg.pageid != null ? pg.pageid : pg.title;
        const prev = pages.get(key);
        if (!prev) { pages.set(key, pg); continue; }
        for (const k of Object.keys(pg)) {
          if (Array.isArray(pg[k]) && Array.isArray(prev[k])) prev[k] = prev[k].concat(pg[k]);
          else if (prev[k] === undefined) prev[k] = pg[k];
        }
      }
      if (data.batchcomplete !== undefined || !data.continue) {
        return { pages: [...pages.values()], next: data.continue || null };
      }
      req = { ...params, ...data.continue }; // same generator batch, more props
    }
    return { pages: [...pages.values()], next: null };
  }

  /** Query params that make a page usable by store.addPhoto (camera AND
      object coordinates). Every path that may hand pages to addPhoto MUST
      include these — addPhoto never updates an existing record. */
  const COORD_PARAMS = Object.freeze({ prop: "coordinates", coprop: "type|name", coprimary: "all", colimit: "max" });

  // ---- File details for the big viewer (cached) ---------------------------------
  // Everything shown under the big photo in one request: original size/url
  // (for 100 % zoom), capture date + credit (own work?) + author/license,
  // the original uploader (first revision), and ALL categories with their
  // hidden flag. Depicted items (SDC P180) come from a second call.
  const detailCache = new Map(); // title -> Promise<details>

  /** "2019-05-03 14:22:10" / "2019:05:03" / HTML with a <time> → epoch ms
      (UTC-agnostic: both sides of a comparison are parsed the same way). */
  function parseCaptureDate(raw) {
    if (!raw) return null;
    const txt = U.stripTags(String(raw));
    const m = /(\d{4})[-:](\d{2})[-:](\d{2})(?:[ T]+(\d{1,2}):(\d{2})(?::(\d{2}))?)?/.exec(txt);
    if (!m) return null;
    const t = Date.UTC(+m[1], +m[2] - 1, +m[3], m[4] ? +m[4] : 12, m[5] ? +m[5] : 0, m[6] ? +m[6] : 0);
    return isFinite(t) ? { t, hasTime: !!m[4], text: txt } : null;
  }
  const isOwnWork = (creditHtml) => /own[- ]work/i.test(creditHtml || "");

  function fetchFileDetails(title) {
    if (detailCache.has(title)) return detailCache.get(title);
    const p = (async () => {
      const data = await apiGET({
        titles: title, redirects: "1",
        prop: "imageinfo|categories|revisions",
        iiprop: "url|size|mime|timestamp|user|extmetadata",
        iiextmetadatafilter: "DateTimeOriginal|DateTime|Credit|Artist|LicenseShortName",
        clprop: "hidden", cllimit: "max",
        rvprop: "user|timestamp", rvdir: "newer", rvlimit: "1",
      });
      const pg = Object.values(data?.query?.pages || {})[0] || {};
      const ii = pg.imageinfo?.[0] || {};
      const em = ii.extmetadata || {};
      const first = pg.revisions?.[0] || {};
      const cats = (pg.categories || []).map((c) => ({ title: c.title, hidden: c.hidden !== undefined }));
      const capture = parseCaptureDate(em.DateTimeOriginal?.value);
      return {
        title: pg.title || title,
        pageId: pg.pageid,
        width: ii.width, height: ii.height, size: ii.size, mime: ii.mime,
        originalUrl: ii.url ? ii.url.replace(/\?.*$/, "") : null,
        uploader: first.user || ii.user || null,       // original uploader
        uploadTime: first.timestamp || ii.timestamp || null,
        capture,                                        // {t, hasTime, text} | null
        ownWork: isOwnWork(em.Credit?.value),
        credit: U.stripTags(em.Credit?.value || ""),
        author: U.stripTags(em.Artist?.value || ""),
        license: em.LicenseShortName?.value || "",
        categories: cats,
      };
    })();
    p.catch(() => detailCache.delete(title)); // let a failed lookup be retried
    detailCache.set(title, p);
    return p;
  }

  // ---- Depicted items (SDC P180) + Wikidata labels -----------------------------
  const labelCache = new Map(); // Qid -> label

  async function fetchDepicts(pageId) {
    if (!pageId) return [];
    const mid = `M${pageId}`;
    const p = new URLSearchParams({ action: "wbgetentities", ids: mid, props: "claims", format: "json", origin: "*" });
    const j = await fetch(`${C.COMMONS_API}?${p}`).then((r) => r.json());
    const ent = j?.entities?.[mid];
    let st = (ent && (ent.statements || ent.claims)) || {};
    if (Array.isArray(st)) st = {};
    const qids = (st.P180 || [])
      .map((c) => c?.mainsnak?.datavalue?.value?.id)
      .filter(Boolean);
    await fetchLabels(qids);
    return qids.map((q) => ({ id: q, label: labelCache.get(q) || q }));
  }

  async function fetchLabels(qids) {
    const missing = [...new Set(qids)].filter((q) => !labelCache.has(q));
    const langs = [...new Set([(navigator.language || "en").split("-")[0], "en", "nl", "de", "fr"])].join("|");
    for (const batch of U.chunk(missing, 50)) {
      const p = new URLSearchParams({
        action: "wbgetentities", ids: batch.join("|"), props: "labels",
        languages: langs, languagefallback: "1", format: "json", origin: "*",
      });
      try {
        const j = await fetch(`${C.WIKIDATA_API}?${p}`).then((r) => r.json());
        for (const q of batch) {
          const L = j?.entities?.[q]?.labels || {};
          const first = langs.split("|").map((l) => L[l]).find(Boolean) || Object.values(L)[0];
          labelCache.set(q, first ? first.value : q);
        }
      } catch { batch.forEach((q) => labelCache.set(q, q)); }
    }
  }

  // ---- Attribution (author/license) — fetched lazily on hover/click ----------
  const ATTR_FALLBACK = { author: "Unknown author", authorHtml: "", license: "" };
  const attrCache = new Map();    // title -> {author, authorHtml, license}
  const attrInflight = new Map(); // title -> Promise

  function parseAttr(page) {
    const em = page?.imageinfo?.[0]?.extmetadata || {};
    const artistHtml = em.Artist?.value || "";
    return {
      author: U.stripTags(artistHtml) || "Unknown author",
      authorHtml: U.sanitizeHtml(artistHtml) || "",
      license: em.LicenseShortName?.value || "",
    };
  }

  function fetchAttribution(title) {
    if (attrCache.has(title)) return Promise.resolve(attrCache.get(title));
    if (attrInflight.has(title)) return attrInflight.get(title);

    // extmetadata is "expensive" per the Commons API docs — one title at a time,
    // only when the user actually looks at a photo.
    const p = apiGET({
      titles: title,
      prop: "imageinfo",
      iiprop: "extmetadata",
      iiextmetadatafilter: "Artist|LicenseShortName|Attribution|Credit",
    })
      .then((data) => {
        const pages = data?.query?.pages;
        const first = pages && Object.values(pages)[0];
        const attr = first ? parseAttr(first) : ATTR_FALLBACK;
        attrCache.set(title, attr);
        attrInflight.delete(title);
        return attr;
      })
      .catch(() => {
        attrInflight.delete(title);
        attrCache.set(title, ATTR_FALLBACK); // don't refetch a failing title
        return ATTR_FALLBACK;
      });

    attrInflight.set(title, p);
    return p;
  }

  /** Called when a photo is evicted — its attribution can be refetched later. */
  const dropAttribution = (title) => attrCache.delete(title);

  // ---- Commons categories (lazy, cached) --------------------------------------
  const fileCatsCache = new Map(); // "File:X" -> ["Category:A", …] (non-hidden)
  const catInfoCache = new Map();  // "Category:A" -> {files, subcats}

  /** Non-hidden categories per file title; batches of 50, cached. */
  async function fetchFileCategories(titles) {
    const missing = titles.filter((t) => !fileCatsCache.has(t));
    for (const batch of U.chunk(missing, 50)) {
      const res = await apiGETAll({
        titles: batch.join("|"),
        prop: "categories", clshow: "!hidden", cllimit: "500", redirects: "1",
      });
      for (const pg of res.pages) {
        if (!pg.title) continue;
        fileCatsCache.set(pg.title, (pg.categories || []).map((c) => c.title));
      }
      // Files the API didn't echo back (missing/normalized) — cache as empty.
      for (const t of batch) if (!fileCatsCache.has(t)) fileCatsCache.set(t, []);
    }
    const out = new Map();
    for (const t of titles) out.set(t, fileCatsCache.get(t) || []);
    return out;
  }

  /** {files, subcats} per category title; batches of 50, cached. */
  async function fetchCategoryInfo(cats) {
    const missing = cats.filter((c) => !catInfoCache.has(c));
    for (const batch of U.chunk(missing, 50)) {
      const data = await apiGET({ titles: batch.join("|"), prop: "categoryinfo" });
      const pages = data?.query?.pages;
      if (pages) {
        for (const pg of Object.values(pages)) {
          const ci = pg.categoryinfo || {};
          if (pg.title) catInfoCache.set(pg.title, { files: ci.files || 0, subcats: ci.subcats || 0 });
        }
      }
      for (const c of batch) if (!catInfoCache.has(c)) catInfoCache.set(c, { files: 0, subcats: 0 });
    }
  }

  /** Every file in a category, WITH its coordinates when it has any — files
      without a location are the whole point (they get placed in this tool). */
  function fetchCategoryFiles(catTitle) {
    return apiGETAll({
      generator: "categorymembers", gcmtitle: catTitle, gcmtype: "file", gcmlimit: "500",
      ...COORD_PARAMS, colimit: "500",
    }, C.CAT_FILES_CAP);
  }

  async function fetchSubcats(catTitle) {
    const res = await apiGETAll({
      list: "categorymembers", cmtitle: catTitle, cmtype: "subcat", cmlimit: "500",
    });
    return (res.lists.categorymembers || []).map((m) => m.title);
  }

  const catShort = (cat) => String(cat).replace(/^Category:/, "");

  /** "N files · M subcats" — shown EVERYWHERE a category is named, from the
      shared cache ("" until fetchCategoryInfo has run for it). */
  function catCounts(cat) {
    const info = catInfoCache.get(cat);
    if (!info) return "";
    return `${U.plural(info.files, "file")} · ${U.plural(info.subcats, "subcat")}`;
  }

  LOS.api = {
    apiGET, apiGETAll, apiBatch, COORD_PARAMS,
    fetchFileDetails, fetchDepicts, fetchLabels, parseCaptureDate, isOwnWork,
    fetchAttribution, dropAttribution,
    fetchFileCategories, fetchCategoryInfo, fetchCategoryFiles, fetchSubcats,
    catShort, catCounts,
    catInfo: (cat) => catInfoCache.get(cat),
  };
})();
