/* Line of Sight tool — photo lists saved on Commons (wish "save photo
   selections to my user space to come back to later").

   The photo list on the right can be saved under a title (+ description) to
   ONE page in your own user space, named after the tool:

     User:<you>/Line of Sight tool/Photo lists

   Every saved list is a section there: the title, a note, the description,
   a link that reopens the photos in the tool (?files=M123|M456… — MediaInfo
   M-ids, so renames don't break it) and a <gallery> of the files, so the
   page is useful on Commons too. Writes go through the action API as the
   signed-in user; reads are anonymous.

   Adding a section only needs the "edit existing pages" grant. Creating the
   page the first time needs "create pages", which the tool's OAuth consumer
   may not have: then the panel gives a one-click link that opens the new
   page on Commons with an intro filled in, you click Publish, and Save works
   from then on. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;
  const C = LOS.config;

  const $p = document.getElementById("lists");
  const $body = document.getElementById("ls-body");

  const MARK = "<!-- los-list -->";
  const LINK_CHUNK = 150;   // M-ids per "open in the tool" link (keeps URLs short)
  const pageFor = (user) => `User:${user}/Line of Sight tool/Photo lists`;
  const commonsUrl = (title, frag) => `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_")).replace(/%2F/g, "/").replace(/%3A/g, ":")}${frag ? `#${encodeURIComponent(frag.replace(/ /g, "_"))}` : ""}`;

  let user = null;          // Commons user name of the signed-in account
  let lists = [];           // parsed lists on the page
  let pageExists = null;    // null = not checked yet
  let needCreate = false;   // creating the page was refused → show the link
  let draft = { title: "", desc: "" };
  let busy = false;
  let msg = { text: "", err: false };

  const isOpen = () => $p.classList.contains("show");

  // ---- Who is signed in ---------------------------------------------------------------
  async function whoAmI(token) {
    if (LOS.auth.username()) return LOS.auth.username();
    const r = await fetch(`${C.COMMONS_API}?crossorigin=&action=query&meta=userinfo&format=json`, {
      headers: { "Authorization": `Bearer ${token}`, "Api-User-Agent": C.USER_AGENT },
    });
    const j = await r.json();
    const u = j.query?.userinfo;
    return u && !("anon" in u) ? u.name : null;
  }

  // ---- Reading the page ----------------------------------------------------------------
  async function readPage() {
    const j = await LOS.api.apiGET({ titles: pageFor(user), prop: "revisions", rvprop: "content|ids", rvslots: "main", formatversion: "2" });
    const pg = Object.values(j?.query?.pages || {})[0] || {};
    pageExists = !pg.missing;
    const text = pg.revisions?.[0]?.slots?.main?.content || "";
    lists = parse(text);
  }

  /** Sections that carry our marker → {title, mids, date, desc}. */
  function parse(text) {
    const out = [];
    const re = /^==(?!=)\s*(.*?)\s*==\s*$/gm;
    const heads = [];
    let m;
    while ((m = re.exec(text))) heads.push({ title: m[1], start: m.index, bodyAt: m.index + m[0].length });
    heads.forEach((h, i) => {
      const body = text.slice(h.bodyAt, i + 1 < heads.length ? heads[i + 1].start : text.length);
      if (!body.includes(MARK)) return;
      const mids = [];
      for (const lm of body.matchAll(/[?&]files=([^\s\]&]+)/g)) {
        let v = lm[1];
        try { v = decodeURIComponent(v); } catch { /* keep raw */ }
        for (const part of v.split("|")) if (/^M\d+$/i.test(part.trim())) mids.push(part.trim().toUpperCase());
      }
      const date = (/\d{4}-\d{2}-\d{2}/.exec(body) || [""])[0];
      const desc = (/<!-- desc -->\n([\s\S]*?)\n<!-- \/desc -->/.exec(body) || ["", ""])[1].trim();
      out.push({ title: h.title, mids: [...new Set(mids)], date, desc });
    });
    return out.reverse(); // newest (appended last) first
  }

  // ---- Writing --------------------------------------------------------------------------
  /** User text → safe in our section: no headings, no fake markers. */
  const cleanTitle = (s) => String(s).replace(/[\r\n]+/g, " ").replace(/[=[\]{}|<>]/g, "").replace(/\s+/g, " ").trim().slice(0, 120);
  const cleanDesc = (s) => String(s).replace(/los-list/gi, "los list").replace(/<!--|-->/g, "").replace(/^(=+)/gm, "<nowiki>$1</nowiki>").trim();

  function sectionBody(recs, desc) {
    const mids = recs.map((r) => `M${r.pageId}`);
    const parts = U.chunk(mids, LINK_CHUNK);
    const links = parts.map((c, i) => {
      const url = `${C.TOOL_URL}?files=${c.join("%7C")}`;
      const label = parts.length > 1
        ? `▶ Open part ${i + 1} of ${parts.length} (${c.length} photos) in the Line of Sight tool`
        : `▶ Open ${U.plural(c.length, "photo")} in the Line of Sight tool`;
      return `* '''[${url} ${label}]'''`;
    }).join("\n");
    const d = cleanDesc(desc);
    return `${MARK}\n` +
      `''${U.plural(recs.length, "photo")} · saved ${new Date().toISOString().slice(0, 10)} with the [${C.TOOL_URL} Line of Sight tool] v${LOS.version.VERSION}''\n\n` +
      (d ? `<!-- desc -->\n${d}\n<!-- /desc -->\n\n` : "") +
      `${links}\n\n` +
      `<gallery mode="packed" heights="100">\n${recs.map((r) => r.title).join("\n")}\n</gallery>\n`;
  }

  const INTRO = () =>
    `Photo lists saved with the [${C.TOOL_URL} Line of Sight tool]: selections of photos to come back to, ` +
    "for example to set their camera and subject locations later. " +
    "Every section is one list; its link opens the photos in the tool again.\n";

  /** One-click "create my lists page" on Commons (editor opens with the intro). */
  function createUrl() {
    return `https://commons.wikimedia.org/w/index.php?${new URLSearchParams({
      title: pageFor(user), action: "edit", preloadtext: INTRO(), summary: "Photo lists for the Line of Sight tool",
    })}`;
  }

  /** Photos of the current list that can be saved (they need a page id). */
  function listRecs() {
    return LOS.tray.listUrls()
      .filter((u) => !LOS.tray.isHidden(u))
      .map((u) => LOS.store.get(u))
      .filter((r) => r && r.pageId);
  }

  async function save() {
    if (busy) return;
    const title = cleanTitle(draft.title);
    const recs = listRecs();
    if (!title) { setMsg("Give the list a title first.", true); return; }
    if (!recs.length) { setMsg("The photo list is empty: add photos first (gallery, category search, area selection…).", true); return; }
    busy = true; setMsg("Saving…");
    try {
      const token = await LOS.save.ensureToken();
      if (!token) { setMsg("Not signed in: sign in to save to Commons.", true); return; }
      user = user || await whoAmI(token);
      if (!user) { setMsg("Couldn't tell which account is signed in. Try again.", true); return; }
      await readPage();
      const body = sectionBody(recs, draft.desc);
      const summary = `Photo list “${title}” (${U.plural(recs.length, "photo")}) — via Line of Sight tool`;
      if (!pageExists) {
        try {
          await LOS.save.actionPost({ action: "edit", title: pageFor(user), text: `${INTRO()}\n== ${title} ==\n${body}`, createonly: "1", summary }, token);
          return done(title, recs.length);
        } catch (err) {
          if (err.code !== "articleexists") {
            console.warn("Creating the lists page failed:", err.code, err.message);
            needCreate = true;
            setMsg("");
            return;
          }
        }
      }
      await LOS.save.actionPost({ action: "edit", title: pageFor(user), section: "new", sectiontitle: title, text: body, nocreate: "1", summary }, token);
      done(title, recs.length);
    } catch (err) {
      setMsg(`Couldn't save the list: ${err.message || err}`, true);
    } finally {
      busy = false;
      render();
    }
  }

  async function done(title, n) {
    needCreate = false;
    draft = { title: "", desc: "" };
    msg = { text: `Saved “${title}” (${U.plural(n, "photo")}) ✓ <a href="${commonsUrl(pageFor(user), title)}" target="_blank" rel="noopener">view on Commons ↗</a>`, err: false, html: true };
    LOS.status.set(`Photo list “${title}” saved to Commons ✓`, false);
    try { await readPage(); } catch { /* list shows after the next refresh */ }
    render();
  }

  // ---- Opening a saved list -----------------------------------------------------------
  async function openList(i) {
    const l = lists[i];
    if (!l || !l.mids.length) return;
    close();
    await LOS.loadPhotos({ titles: [], pageids: l.mids.map((m) => m.slice(1)) }, { replace: true, label: `“${l.title}”` });
  }

  // ---- Rendering ----------------------------------------------------------------------
  function setMsg(text, err = false) { msg = { text: U.escapeHtml(text), err }; render(); }

  function render() {
    if (!isOpen()) return;
    const n = listRecs().length;
    const signedIn = LOS.auth.hasSession();
    const page = user ? pageFor(user) : "User:<you>/Line of Sight tool/Photo lists";
    let html =
      `<div class="tk-lbl">Save the photo list (${U.plural(n, "photo")}) to your user space on Commons</div>` +
      `<input id="ls-title" type="text" maxlength="120" placeholder="Title, e.g. “Djemila theatre: no subject yet”" value="${U.escapeHtml(draft.title)}">` +
      `<textarea id="ls-desc" rows="3" placeholder="Description (optional): what these photos are, what's left to do">${U.escapeHtml(draft.desc)}</textarea>` +
      `<div class="tk-bar"><button id="ls-save" class="primary"${busy || !n ? " disabled" : ""}>${signedIn ? "★ Save list to Commons" : "Sign in & save list"}</button>` +
      `<span class="tk-muted${msg.err ? " ls-err" : ""}" id="ls-msg">${msg.text}</span></div>`;
    if (needCreate) {
      html += `<div class="tk-warn">The tool isn't allowed to create pages, so your lists page has to be made once by hand: ` +
        `<a href="${createUrl()}" target="_blank" rel="noopener"><b>Create ${U.escapeHtml(page)} on Commons ↗</b></a> ` +
        `(the text is filled in, just click <i>Publish page</i>), then come back and click <b>Save</b> again. Your title and description stay here.</div>`;
    }
    html += `<div class="ls-sub"><span class="tk-lbl">Your saved lists</span>` +
      (user ? `<a href="${commonsUrl(page)}" target="_blank" rel="noopener">${U.escapeHtml(page)} ↗</a>` : "") +
      `<button id="ls-refresh" title="Reload from Commons">↻</button></div>`;
    if (!user) html += `<div class="tk-empty">${signedIn ? "Loading…" : "Sign in to see your saved lists (they're on your user page)."}</div>`;
    else if (!lists.length) html += `<div class="tk-empty">${pageExists ? "No lists on the page yet." : "No lists saved yet."}</div>`;
    else {
      html += `<div class="tk-list">` + lists.map((l, i) =>
        `<div class="ls-row" data-i="${i}">` +
          `<div class="ls-main"><div class="tk-title">${U.escapeHtml(l.title)}</div>` +
          (l.desc ? `<div class="ls-desc">${U.escapeHtml(l.desc)}</div>` : "") + `</div>` +
          `<span class="tk-d">${U.plural(l.mids.length, "photo")}${l.date ? ` · ${l.date}` : ""}</span>` +
          `<a href="${commonsUrl(page, l.title)}" target="_blank" rel="noopener" title="See it on Commons">↗</a>` +
          `<button data-open="${i}" class="primary" title="Load these photos into the photo list">Open</button>` +
        `</div>`).join("") + `</div>`;
    }
    html += `<div class="tk-note">Each list is a section on one page in your user space, with a link that reopens the photos here (by their M-id) and a gallery of the files. Anyone can see it; you can edit it on Commons like any page.</div>`;
    $body.innerHTML = html;
  }

  async function refresh() {
    if (!LOS.auth.hasSession()) { render(); return; }
    try {
      if (!user) {
        const token = await LOS.auth.getToken();
        if (token) user = await whoAmI(token);
      }
      if (user) await readPage();
    } catch (err) {
      console.warn("Reading photo lists failed:", err);
    }
    render();
  }

  function open() {
    $p.classList.add("show");
    msg = { text: "", err: false };
    render();
    refresh();
    setTimeout(() => document.getElementById("ls-title")?.focus(), 50);
  }
  function close() { $p.classList.remove("show"); }

  function init() {
    document.getElementById("ls-close").addEventListener("click", close);
    $p.addEventListener("click", (e) => { if (e.target === $p) close(); });
    document.getElementById("tray-savelist").addEventListener("click", open);
    document.getElementById("lists-btn").addEventListener("click", open);
    $body.addEventListener("input", (e) => {
      if (e.target.id === "ls-title") draft.title = e.target.value;
      if (e.target.id === "ls-desc") draft.desc = e.target.value;
    });
    $body.addEventListener("keydown", (e) => { if (e.target.id === "ls-title" && e.key === "Enter") save(); });
    $body.addEventListener("click", (e) => {
      if (e.target.id === "ls-save") save();
      else if (e.target.id === "ls-refresh") refresh();
      else if (e.target.closest("button[data-open]")) openList(+e.target.closest("button[data-open]").getAttribute("data-open"));
    });
  }

  LOS.lists = { init, open, close, isOpen, _parse: parse, _body: sectionBody };
})();
