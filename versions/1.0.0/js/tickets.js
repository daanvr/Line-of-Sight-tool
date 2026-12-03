/* Line of Sight tool — tickets: a simple wish list, stored on Commons.

   Every wish is a wiki page:  User:Daanvr/Line of Sight tool/Tickets/<n>
   — anyone can read it, discuss it there, or edit it; this panel just makes
   it one click to file a wish, follow its status, and comment. Writes go
   through the action API as the signed-in user (the same OAuth sign-in as
   saving locations); reads are anonymous.

   Creating a NEW page needs the OAuth "create pages" grant. A consumer that
   only has "edit existing pages" can't create the subpage — then the wish
   is added as a new section of the root page (Tickets) instead, which only
   needs an edit. Both kinds show up in the list the same way.

   Page format (human-readable on the wiki, parseable here):

     == <title> ==
     <!-- los-ticket status: open -->
     '''Status: open''' · filed by ~~~ · 2026-12-03 · via the Line of Sight tool
     <description>
     === Discussion ===
     * <comment> — ~~~~                                                     */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;
  const C = LOS.config;

  const $t = document.getElementById("tickets");
  const $body = document.getElementById("tk-body");

  let tickets = [];        // parsed tickets
  let rootExists = null;   // does the root page exist?
  let rootText = "";       // its wikitext (inbox sections live here)
  let rootRev = 0;
  let view = "list";       // list | new | detail
  let current = null;      // the ticket shown in detail
  let listFilter = "open"; // open | done | all
  let loading = false;
  let token = 0;

  const ROOT = () => C.TICKETS_ROOT;
  const isOpen = () => $t.classList.contains("show");
  const commonsUrl = (title, frag) => `https://commons.wikimedia.org/wiki/${encodeURIComponent(title.replace(/ /g, "_")).replace(/%2F/g, "/").replace(/%3A/g, ":")}${frag ? `#${encodeURIComponent(frag.replace(/ /g, "_"))}` : ""}`;
  const isAdmin = () => C.TICKET_ADMINS.includes(LOS.auth.username() || "");
  const DONE = new Set(["done", "declined"]);

  // ---- Parsing ----------------------------------------------------------------------
  const MARKER = /<!--\s*los-ticket\s+status:\s*([^>]*?)\s*-->/i;
  const H2 = /^==(?!=)\s*(.*?)\s*==\s*$/gm;

  /** Split wikitext into level-2 blocks: [{title, start, end, text}]. */
  function blocks(text) {
    const out = [];
    const heads = [];
    let m;
    H2.lastIndex = 0;
    while ((m = H2.exec(text))) heads.push({ title: m[1], start: m.index });
    heads.forEach((h, i) => {
      const end = i + 1 < heads.length ? heads[i + 1].start : text.length;
      out.push({ title: h.title, start: h.start, end, text: text.slice(h.start, end) });
    });
    return out;
  }

  function parseBlock(b) {
    const mk = MARKER.exec(b.text);
    if (!mk) return null;
    const after = b.text.slice(mk.index + mk[0].length);
    const discIdx = after.search(/^===\s*Discussion\s*===\s*$/im);
    const head = discIdx === -1 ? after : after.slice(0, discIdx);
    const disc = discIdx === -1 ? "" : after.slice(discIdx);
    const statusLine = (/^'''Status:.*$/m.exec(head) || [""])[0];
    const author = (/\[\[\s*User\s*:\s*([^|\]]+)/i.exec(statusLine) || [])[1] || "";
    const date = (/\d{4}-\d{2}-\d{2}/.exec(statusLine) || [""])[0];
    const desc = head.replace(statusLine, "").trim();
    const comments = (disc.match(/^[*:#]/gm) || []).length;
    return { title: b.title, status: mk[1].toLowerCase(), author, date, desc, comments };
  }

  async function fetchAll() {
    const prefix = ROOT().replace(/^User:/, "") + "/";
    const [subs, root] = await Promise.all([
      LOS.api.apiGETAll({
        generator: "allpages", gapnamespace: "2", gapprefix: prefix, gaplimit: "max",
        prop: "revisions", rvprop: "content|timestamp|ids", rvslots: "main", formatversion: "2",
      }),
      LOS.api.apiGET({ titles: ROOT(), prop: "revisions", rvprop: "content|timestamp|ids", rvslots: "main", formatversion: "2" }),
    ]);
    const list = [];
    for (const pg of subs.pages) {
      const rev = pg.revisions?.[0];
      const text = rev?.slots?.main?.content;
      if (!text) continue;
      const n = pg.title.slice(ROOT().length + 1);
      const b = blocks(text).find((x) => MARKER.test(x.text));
      const t = b && parseBlock(b);
      if (!t) continue;
      list.push({ ...t, id: n, num: parseInt(n, 10) || 0, page: pg.title, kind: "page", updated: rev.timestamp });
    }
    const rp = Object.values(root?.query?.pages || {})[0] || {};
    rootExists = !rp.missing;
    const rrev = rp.revisions?.[0];
    rootText = rrev?.slots?.main?.content || "";
    rootRev = rrev?.revid || 0;
    let k = 0;
    for (const b of blocks(rootText)) {
      const t = parseBlock(b);
      if (!t) continue;
      k++;
      list.push({ ...t, id: `i${k}`, num: 0, page: ROOT(), kind: "section", anchor: b.title, updated: rrev.timestamp });
    }
    list.sort((a, b) => (b.num - a.num) || String(b.date).localeCompare(String(a.date)));
    tickets = list;
  }

  // ---- Writing ----------------------------------------------------------------------
  const today = () => new Date().toISOString().slice(0, 10);
  /** User text → safe inside our block: no headings that would split it,
      no fake markers. */
  function clean(text) {
    return String(text).replace(/los-ticket/gi, "los ticket").replace(/^(=+)/gm, "<nowiki>$1</nowiki>").trim();
  }
  function blockText(title, desc) {
    return `== ${clean(title).replace(/\n/g, " ")} ==\n` +
      "<!-- los-ticket status: open -->\n" +
      `'''Status: open''' · filed by ~~~ · ${today()} · via the [${C.TOOL_URL} Line of Sight tool] v${LOS.version.VERSION}\n\n` +
      `${clean(desc) || "''(no description)''"}\n\n` +
      "=== Discussion ===\n";
  }

  async function freshText(title) {
    const j = await LOS.api.apiGET({ titles: title, prop: "revisions", rvprop: "content|ids", rvslots: "main", formatversion: "2", curtimestamp: "1" });
    const pg = Object.values(j?.query?.pages || {})[0] || {};
    const rev = pg.revisions?.[0];
    return { text: rev?.slots?.main?.content || "", revid: rev?.revid || 0 };
  }

  /** Replace the ticket's block inside a page's text via `fn(blockText)`. */
  function editBlock(text, t, fn) {
    const bs = blocks(text).filter((b) => MARKER.test(b.text));
    const b = t.kind === "page" ? bs[0] : bs.find((x) => x.title === t.anchor);
    if (!b) throw new Error("couldn't find the wish on its page — it may have been edited");
    return text.slice(0, b.start) + fn(b.text) + text.slice(b.end);
  }

  async function createTicket(title, desc, tok) {
    const nums = tickets.filter((t) => t.kind === "page").map((t) => t.num);
    let n = (nums.length ? Math.max(...nums) : 0) + 1;
    const text = blockText(title, desc);
    let firstErr = null;
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        await LOS.save.actionPost({ action: "edit", title: `${ROOT()}/${n}`, text, createonly: "1", summary: `New wish #${n}: ${title}` }, tok);
        return { page: `${ROOT()}/${n}`, kind: "page" };
      } catch (err) {
        if (err.code === "articleexists") { n++; continue; }
        firstErr = err;
        break;
      }
    }
    // No permission to create pages → add it as a section of the root page.
    const sectionText = text.replace(/^==.*==\n/, "");
    try {
      await LOS.save.actionPost({
        action: "edit", title: ROOT(), section: "new", sectiontitle: clean(title).replace(/\n/g, " "),
        text: sectionText, nocreate: "1", summary: `New wish: ${title}`,
      }, tok);
      return { page: ROOT(), kind: "section" };
    } catch (err2) {
      const why = err2.code === "missingtitle"
        ? `the wish-list page ${ROOT()} doesn't exist on Commons yet — use “Create it on Commons” in the list first`
        : err2.message;
      throw new Error(`couldn't save the wish (${firstErr ? firstErr.message + "; " : ""}${why})`);
    }
  }

  async function addComment(t, text, tok) {
    const line = `* ${clean(text).replace(/\s*\n+\s*/g, " <br />")} — ~~~~`;
    const { text: page, revid } = await freshText(t.page);
    const next = editBlock(page, t, (blk) => {
      const body = blk.replace(/\s*$/, "");
      const hasDisc = /^===\s*Discussion\s*===\s*$/im.test(body);
      return `${body}\n${hasDisc ? "" : "=== Discussion ===\n"}${line}\n\n`;
    });
    await LOS.save.actionPost({ action: "edit", title: t.page, text: next, baserevid: String(revid), summary: `Comment on wish ${t.kind === "page" ? `#${t.id}` : `“${t.title}”`}` }, tok);
  }

  async function setStatus(t, status, tok) {
    const { text: page, revid } = await freshText(t.page);
    const next = editBlock(page, t, (blk) => blk
      .replace(MARKER, `<!-- los-ticket status: ${status} -->`)
      .replace(/^'''Status:\s*[^']*'''/m, `'''Status: ${status}'''`)
      .replace(/\s*$/, "") + `\n* ''Status changed to '''${status}'''.'' — ~~~~\n\n`);
    await LOS.save.actionPost({ action: "edit", title: t.page, text: next, baserevid: String(revid), summary: `Wish ${t.kind === "page" ? `#${t.id}` : `“${t.title}”`}: status → ${status}` }, tok);
  }

  /** One-click "create the wish-list page" on Commons (opens the editor with
      the intro text filled in) — needed once, before wishes can land there
      while the OAuth consumer can't create pages itself. */
  function createRootUrl() {
    const text = `This page collects '''wishes and feedback''' for the [${C.TOOL_URL} Line of Sight tool].\n\n` +
      "File a wish from inside the tool (💡 ''Wishes & feedback'') or add a section below. " +
      "Wishes filed from the tool are their own subpages (listed here) or new sections on this page.\n\n" +
      `== Wish pages ==\n{{Special:PrefixIndex/${ROOT()}/}}\n`;
    return `https://commons.wikimedia.org/w/index.php?${new URLSearchParams({
      title: ROOT(), action: "edit", preloadtext: text, summary: "Wish list for the Line of Sight tool",
    })}`;
  }

  // ---- Rendering ----------------------------------------------------------------------
  const pill = (s) => `<span class="tk-pill tk-${s.replace(/\s+/g, "-")}">${U.escapeHtml(s)}</span>`;

  function renderList() {
    const shownT = tickets.filter((t) => listFilter === "all" || (listFilter === "done" ? DONE.has(t.status) : !DONE.has(t.status)));
    const cnt = (f) => tickets.filter((t) => f === "all" || (f === "done" ? DONE.has(t.status) : !DONE.has(t.status))).length;
    const seg = (v, label) => `<button data-lf="${v}" class="${listFilter === v ? "on" : ""}">${label} <i>${cnt(v)}</i></button>`;
    let html = `<div class="tk-bar"><button id="tk-new" class="primary">＋ New wish</button>` +
      `<div class="tk-seg">${seg("open", "Open")}${seg("done", "Done")}${seg("all", "All")}</div>` +
      `<button id="tk-refresh" title="Reload from Commons">↻</button></div>`;
    if (loading && !tickets.length) html += '<div class="tk-empty">Loading wishes from Commons…</div>';
    else if (!shownT.length) {
      html += `<div class="tk-empty">${tickets.length ? "Nothing here." : "No wishes yet — be the first!"}</div>`;
    } else {
      html += '<div class="tk-list">' + shownT.map((t) =>
        `<div class="tk-row" data-id="${U.escapeHtml(t.id)}">${pill(t.status)}` +
        `<span class="tk-id">${t.kind === "page" ? `#${U.escapeHtml(t.id)}` : "inbox"}</span>` +
        `<span class="tk-title">${U.escapeHtml(t.title)}</span>` +
        `<span class="tk-c" title="${U.plural(t.comments, "comment")}">💬 ${t.comments}</span>` +
        `<span class="tk-d">${U.escapeHtml(t.date)}</span></div>`).join("") + "</div>";
    }
    if (rootExists === false) {
      html += `<div class="tk-note tk-warn">The wish-list page doesn't exist on Commons yet, and this tool can't create new pages (its sign-in can only edit existing ones). ` +
        `<a href="${createRootUrl()}" target="_blank" rel="noopener">Create it on Commons ↗</a> (one click: the text is filled in — just save), then wishes can be posted from here.</div>`;
    }
    html += `<div class="tk-note">Wishes are public wiki pages on Wikimedia Commons under <a href="${commonsUrl(ROOT())}" target="_blank" rel="noopener">${U.escapeHtml(ROOT())}</a> — you can also read and discuss them there.</div>`;
    $body.innerHTML = html;
  }

  function renderNew(err) {
    $body.innerHTML =
      `<div class="tk-bar"><button id="tk-back">‹ Back</button><b>New wish</b></div>` +
      `<label class="tk-lbl">What would you like?</label>` +
      `<input id="tk-title" maxlength="120" placeholder="Short title, e.g. “Show photo dates on the map”">` +
      `<label class="tk-lbl">Details <span class="tk-muted">(optional — why, how, an example…; wiki markup works)</span></label>` +
      `<textarea id="tk-desc" rows="7" placeholder="Describe the wish"></textarea>` +
      (err ? `<div class="tk-err">${U.escapeHtml(err)}</div>` : "") +
      `<div class="tk-bar"><button id="tk-submit" class="primary">Post wish</button>` +
      `<span class="tk-muted">Posted publicly on Commons with your Wikimedia account (you'll be asked to sign in).</span></div>`;
    document.getElementById("tk-title").focus();
  }

  async function renderDetail(t) {
    const tk = ++token;
    const admin = isAdmin();
    const statusUi = admin
      ? `<select id="tk-status">${C.TICKET_STATUSES.map((s) => `<option${s === t.status ? " selected" : ""}>${s}</option>`).join("")}</select>`
      : pill(t.status);
    const link = commonsUrl(t.page, t.kind === "section" ? t.anchor : null);
    $body.innerHTML =
      `<div class="tk-bar"><button id="tk-back">‹ All wishes</button>` +
      `<a href="${link}" target="_blank" rel="noopener">Open on Commons ↗</a></div>` +
      `<div class="tk-dh"><span class="tk-id">${t.kind === "page" ? `#${U.escapeHtml(t.id)}` : "inbox"}</span><h3>${U.escapeHtml(t.title)}</h3></div>` +
      `<div class="tk-meta">${statusUi} · filed by ${U.escapeHtml(t.author || "?")} · ${U.escapeHtml(t.date)}</div>` +
      `<div class="tk-html" id="tk-html"><div class="tk-muted">Loading…</div></div>` +
      `<label class="tk-lbl">Add a comment</label>` +
      `<textarea id="tk-comment" rows="3" placeholder="Your comment (signed with your Wikimedia account)"></textarea>` +
      `<div class="tk-bar"><button id="tk-post" class="primary">Post comment</button><span class="tk-muted" id="tk-msg"></span></div>`;
    try {
      const { text } = await freshText(t.page);
      const bs = blocks(text).filter((b) => MARKER.test(b.text));
      const b = t.kind === "page" ? bs[0] : bs.find((x) => x.title === t.anchor);
      // Render without the title heading (shown above already).
      const wt = b ? b.text.replace(/^==.*==\s*\n/, "") : "";
      const body = new URLSearchParams({
        action: "parse", format: "json", formatversion: "2", text: wt, title: t.page,
        prop: "text", contentmodel: "wikitext", disableeditsection: "1", disablelimitreport: "1", pst: "1",
      });
      const j = await fetch(`${C.COMMONS_API}?origin=*`, { method: "POST", body }).then((r) => r.json());
      if (tk !== token) return;
      let html = U.sanitizeHtml(j?.parse?.text || "");
      html = html.replace(/(href|src)="\/(?!\/)/g, '$1="https://commons.wikimedia.org/');
      document.getElementById("tk-html").innerHTML = html || '<div class="tk-muted">(empty)</div>';
    } catch {
      if (tk === token) document.getElementById("tk-html").innerHTML = '<div class="tk-err">Couldn’t load the wish.</div>';
    }
  }

  function render() {
    if (view === "list") renderList();
    else if (view === "new") renderNew();
    else if (view === "detail" && current) renderDetail(current);
  }

  async function reload(thenView) {
    loading = true;
    if (view === "list") renderList();
    try { await fetchAll(); }
    catch (err) { console.warn("Tickets load failed:", err); }
    loading = false;
    if (thenView) thenView();
    else if (view === "list") renderList();
  }

  // ---- Wiring -----------------------------------------------------------------------
  function open() {
    $t.classList.add("show");
    view = "list";
    render();
    reload();
  }
  function close() { $t.classList.remove("show"); token++; }

  function msg(text, isErr) {
    const el = document.getElementById("tk-msg");
    if (el) { el.textContent = text; el.classList.toggle("tk-err", !!isErr); }
  }

  function wire() {
    document.getElementById("tickets-btn").addEventListener("click", () => (isOpen() ? close() : open()));
    document.getElementById("tk-close").addEventListener("click", close);
    $t.addEventListener("click", (e) => { if (e.target === $t) close(); });

    $body.addEventListener("click", async (e) => {
      const id = e.target.id;
      const lf = e.target.closest("button[data-lf]");
      if (lf) { listFilter = lf.getAttribute("data-lf"); renderList(); return; }
      if (id === "tk-new") { view = "new"; renderNew(); return; }
      if (id === "tk-refresh") { reload(); return; }
      if (id === "tk-back") { view = "list"; renderList(); return; }
      const row = e.target.closest(".tk-row");
      if (row) {
        current = tickets.find((t) => t.id === row.getAttribute("data-id"));
        if (current) { view = "detail"; renderDetail(current); }
        return;
      }
      if (id === "tk-submit") {
        const title = document.getElementById("tk-title").value.trim();
        const desc = document.getElementById("tk-desc").value;
        if (!title) { document.getElementById("tk-title").focus(); return; }
        const btn = e.target;
        const tokP = LOS.save.ensureToken(); // straight from the click: the sign-in popup may open
        btn.disabled = true; btn.textContent = "Posting…";
        try {
          const tok = await tokP;
          if (!tok) throw new Error("not signed in");
          if (rootExists === null) await fetchAll();
          const res = await createTicket(title, desc, tok);
          LOS.status.set(res.kind === "page" ? "Wish posted ✓" : "Wish posted to the wish list page ✓", false);
          await reload(() => {
            current = tickets.find((t) => t.title === title.replace(/\n/g, " ")) || null;
            if (current) { view = "detail"; renderDetail(current); } else { view = "list"; renderList(); }
          });
        } catch (err) {
          btn.disabled = false; btn.textContent = "Post wish";
          const keepT = title, keepD = desc;
          renderNew(err.message);
          document.getElementById("tk-title").value = keepT;
          document.getElementById("tk-desc").value = keepD;
        }
        return;
      }
      if (id === "tk-post" && current) {
        const text = document.getElementById("tk-comment").value.trim();
        if (!text) return;
        const tokP = LOS.save.ensureToken();
        e.target.disabled = true;
        msg("Posting…");
        try {
          const tok = await tokP;
          if (!tok) throw new Error("not signed in");
          await addComment(current, text, tok);
          const keep = current;
          await reload(() => { current = tickets.find((t) => t.page === keep.page && t.title === keep.title) || keep; renderDetail(current); });
        } catch (err) {
          e.target.disabled = false;
          msg(`Couldn't post: ${err.message}`, true);
        }
      }
    });

    $body.addEventListener("change", async (e) => {
      if (e.target.id !== "tk-status" || !current) return;
      const status = e.target.value;
      const tokP = LOS.save.ensureToken();
      try {
        const tok = await tokP;
        if (!tok) throw new Error("not signed in");
        await setStatus(current, status, tok);
        const keep = current;
        await reload(() => { current = tickets.find((t) => t.page === keep.page && t.title === keep.title) || keep; renderDetail(current); });
        LOS.status.set(`Wish status → ${status} ✓`, false);
      } catch (err) {
        msg(`Couldn't change the status: ${err.message}`, true);
      }
    });
  }

  function init() { wire(); }

  LOS.tickets = { init, open, close, isOpen, _parse: { blocks, parseBlock } };
})();
