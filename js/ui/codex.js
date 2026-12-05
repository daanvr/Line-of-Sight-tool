/* Line of Sight tool — the Codex design.

   Built on Wikimedia's design system, Codex 2.8.0 (vendored under
   css/codex/): its design tokens, its component styles and its icons. Where
   Codex has a CSS-only component (button, tabs, message, info chip, radio,
   toggle switch, accordion, text input) the markup below is that component;
   where it only ships a Vue component (dialog, toast, toggle button) the
   markup is what the Vue component renders, on the same class names.

     header             name (serif) · version · place search · Design ·
                        Help · account · menu for the rare things
     sidebar, 4 tabs    List   add photos, filters, the photos, progress
                        Photo  the selected photo, its two locations as
                               labelled fields with a status chip each
                        Map    display level, basemap, layers, filters
                        Edits  unpublished changes, autosave, failed saves
     toolbar            Select area · Move points · Camera · Subject ·
                        Undo · Redo · the one primary button: Publish
     map                Display level group, zoom, show selected

   Dynamics that differ from the other designs:
     - master and detail in one sidebar: a click on a photo opens the Photo
       tab, "Back to list" returns
     - review, then publish: Publish opens a dialog that lists every change
       (an experienced user can switch the review off)
     - instructions are messages, feedback is a toast at the bottom centre  */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});
  const U = LOS.util;
  const $ = (id) => document.getElementById(id);

  // ---- The Codex style sheets: fetched the first time this design is needed ------------
  const SHEETS = ["css/codex/codex-design-tokens.css", "css/codex/codex.style.css"];
  function ensureCss(onReady) {
    let waiting = 0;
    // Before the tool's own sheets, so css/ui-codex.css can place and adjust.
    const anchor = document.querySelector('link[rel="stylesheet"][href*="css/app.css"]');
    for (const href of SHEETS) {
      if (document.querySelector(`link[data-codex="${href}"]`)) continue;
      const l = document.createElement("link");
      l.rel = "stylesheet";
      l.href = `${href}?v=2.8.0`;
      l.setAttribute("data-codex", href);
      waiting++;
      l.onload = l.onerror = () => { if (--waiting === 0 && onReady) onReady(); };
      if (anchor) anchor.parentNode.insertBefore(l, anchor);
      else document.head.appendChild(l);
    }
    if (!waiting && onReady) onReady();
  }
  // Booting straight into Codex: start the download while the scripts load.
  if (document.documentElement.getAttribute("data-ui") === "codex") ensureCss();

  // ---- Icons: Codex's own, as its Icon component renders them ----------------------------
  const PATHS = LOS.codexIcons || {};
  const ico = (name, size) =>
    `<span class="cdx-icon cdx-icon--${size || "medium"}"><svg xmlns="http://www.w3.org/2000/svg" width="20" height="20" viewBox="0 0 20 20" aria-hidden="true"><g>${PATHS[name] || ""}</g></svg></span>`;
  const icons = {};
  for (const k of Object.keys(PATHS)) icons[k] = ico(k, "small");

  // ---- Markup helpers: Codex components -----------------------------------------------------
  const esc = (s) => U.escapeHtml(String(s));
  /** cdx-button. o: {action, weight, size, icon, iconOnly, title, attrs, cls} */
  function button(label, o = {}) {
    const c = ["cdx-button", `cdx-button--action-${o.action || "default"}`, `cdx-button--weight-${o.weight || "normal"}`, `cdx-button--size-${o.size || "medium"}`];
    if (o.iconOnly) c.push("cdx-button--icon-only");
    if (o.cls) c.push(o.cls);
    const tip = o.title || (o.iconOnly ? label : "");
    return `<button type="button" class="${c.join(" ")}" ${o.attrs || ""}${o.iconOnly ? ` aria-label="${esc(label)}"` : ""}${tip ? ` title="${esc(tip)}"` : ""}>` +
      `${o.icon ? ico(o.icon) : ""}${o.iconOnly ? "" : `<span class="cx-lbl">${label}</span>`}</button>`;
  }
  /** cdx-toggle-button (aria-pressed is kept in sync by js/ui.js). */
  function toggle(label, o = {}) {
    const c = ["cdx-toggle-button", "cdx-toggle-button--framed", "cdx-toggle-button--toggled-off"];
    if (o.iconOnly) c.push("cdx-toggle-button--icon-only");
    if (o.cls) c.push(o.cls);
    const tip = o.title || (o.iconOnly ? label : "");
    return `<button type="button" class="${c.join(" ")}" aria-pressed="false" ${o.attrs || ""}${o.iconOnly ? ` aria-label="${esc(label)}"` : ""}${tip ? ` title="${esc(tip)}"` : ""}>` +
      `${o.icon ? ico(o.icon) : ""}${o.iconOnly ? "" : `<span class="cx-lbl">${label}</span>`}</button>`;
  }
  let uid = 0;
  /** cdx-toggle-switch bound to a setting. */
  function switchRow(pref, label, desc) {
    const id = `cx-sw-${++uid}`;
    return `<span class="cdx-toggle-switch cdx-toggle-switch--align-switch"><input id="${id}" class="cdx-toggle-switch__input" type="checkbox" role="switch" data-pref="${pref}">` +
      '<span class="cdx-toggle-switch__switch"><span class="cdx-toggle-switch__switch__grip"></span></span>' +
      `<div class="cdx-toggle-switch__label cdx-label"><label for="${id}" class="cdx-label__label"><span class="cdx-label__label__text">${label}</span></label>` +
      `${desc ? `<span class="cdx-label__description">${desc}</span>` : ""}</div></span>`;
  }
  /** cdx-radio bound to a setting. */
  function radioRow(pref, value, label, desc) {
    const id = `cx-rd-${++uid}`;
    return `<div class="cdx-radio"><div class="cdx-radio__wrapper"><input id="${id}" class="cdx-radio__input" type="radio" name="cx-${pref}" value="${value}" data-pref="${pref}">` +
      `<span class="cdx-radio__icon"></span><div class="cdx-radio__label cdx-label"><label for="${id}" class="cdx-label__label"><span class="cdx-label__label__text">${label}</span></label>` +
      `${desc ? `<span class="cdx-label__description">${desc}</span>` : ""}</div></div></div>`;
  }
  /** cdx-message. kind: notice | warning | error | success */
  const message = (kind, html, extra = "") =>
    `<div class="cdx-message cdx-message--block cdx-message--${kind}" ${kind === "error" ? 'role="alert"' : 'aria-live="polite"'}><span class="cdx-message__icon"></span><div class="cdx-message__content">${html}</div>${extra}</div>`;
  /** cdx-info-chip. kind: notice | success | warning | error */
  const chip = (kind, text) =>
    `<span class="cdx-info-chip cdx-info-chip--${kind}"><span class="cdx-info-chip__icon"></span><span class="cdx-info-chip__text">${esc(text)}</span></span>`;
  const accordion = (title, desc, bodyAttrs) =>
    `<details class="cdx-accordion"><summary><h3 class="cdx-accordion__header"><span class="cdx-accordion__header__title">${title}</span>` +
    `${desc ? `<span class="cdx-accordion__header__description">${desc}</span>` : ""}</h3></summary><div class="cdx-accordion__content" ${bodyAttrs || ""}></div></details>`;

  // ---- State -------------------------------------------------------------------------------------
  const TABS = [["list", "List"], ["photo", "Photo"], ["map", "Map"], ["edits", "Edits"]];
  let app = null, tab = "list", review = null, toasts = null;

  function showTab(name) {
    if (!app || !TABS.some((t) => t[0] === name)) return;
    tab = name;
    for (const [id] of TABS) {
      const on = id === name;
      const b = app.querySelector(`#cx-tab-${id}`), p = app.querySelector(`#cx-panel-${id}`);
      b.setAttribute("aria-selected", on ? "true" : "false");
      b.tabIndex = on ? 0 : -1;
      p.hidden = !on;
    }
  }
  const cycleTab = (d) => showTab(TABS[(TABS.findIndex((t) => t[0] === tab) + d + TABS.length) % TABS.length][0]);

  // ---- Markup of the page ---------------------------------------------------------------------------
  function appHtml() {
    const D = LOS.ui.DESIGNS;
    return '<div id="cx-app">' +
      '<header id="cx-head">' +
        '<div class="cx-brand"><span class="cx-title">Line of Sight</span><span class="cx-sub">photos on Wikimedia Commons, on the map</span><span class="cx-ver"></span></div>' +
        '<div class="cx-search"></div>' +
        '<div class="cx-hright">' +
          '<div class="cx-anchor">' + button("Design", { weight: "quiet", icon: "appearance", attrs: 'data-pop="pop-design"', title: "Switch between the three designs of this tool" }) +
            '<div id="pop-design" class="pop menu cx-pop"><div class="cx-pophead">Design</div>' +
              D.map((d) => `<button type="button" class="cx-mi" data-cmd="design.set" data-arg="${d.id}"><span class="cx-mi-t"><b>${d.label}</b><span>${esc(d.blurb)}</span></span>${ico("check")}</button>`).join("") +
            "</div></div>" +
          button("Help", { weight: "quiet", icon: "help", attrs: 'data-cmd="help.keys"', title: "Keyboard shortcuts and how this design works (?)" }) +
          button("Sign in", { weight: "quiet", icon: "login", attrs: 'id="cx-account" data-cmd="cx.account"' }) +
          '<div class="cx-anchor">' + button("More", { weight: "quiet", icon: "more", iconOnly: true, attrs: 'data-pop="pop-more"', title: "Saved lists, wishes, versions, settings" }) +
            '<div id="pop-more" class="pop menu cx-pop">' +
              `<button type="button" class="cx-mi" data-cmd="lists.open">${ico("star")}<span class="cx-mi-t"><b>Saved photo lists</b></span></button>` +
              `<button type="button" class="cx-mi" data-cmd="tickets.open">${ico("wish")}<span class="cx-mi-t"><b>Wishes and feedback</b></span></button>` +
              `<button type="button" class="cx-mi" data-cmd="versions.open">${ico("history")}<span class="cx-mi-t"><b>Versions and what's new</b></span></button>` +
              `<button type="button" class="cx-mi" data-cmd="help.intro">${ico("info")}<span class="cx-mi-t"><b>Show the introduction again</b></span></button>` +
              '<div class="cx-pophead">Settings</div>' +
              '<div class="cx-switches">' +
                switchRow("reviewSkip", "Publish without the review step") +
                switchRow("autoNext", "Go to the next photo once one is complete") +
                switchRow("game", "Animations, progress and rewards") +
              "</div>" +
            "</div></div>" +
        "</div>" +
      "</header>" +
      '<div id="cx-body">' +
        '<aside id="cx-side" aria-label="Sidebar">' +
          '<div class="cdx-tabs" id="cx-tabs">' +
            '<div class="cdx-tabs__header"><div class="cdx-tabs__list" role="tablist" aria-label="Sidebar">' +
              TABS.map(([id, label]) => `<button type="button" class="cdx-tabs__list__item" role="tab" id="cx-tab-${id}" aria-controls="cx-panel-${id}" aria-selected="false" data-cx-tab="${id}">${label}${id === "edits" ? '<span class="cx-count" id="cx-edits-n"></span>' : ""}</button>`).join("") +
            "</div></div>" +
            '<div class="cdx-tabs__content">' +
              '<section id="cx-panel-list" class="cdx-tab" role="tabpanel" aria-labelledby="cx-tab-list" tabindex="-1"></section>' +
              '<section id="cx-panel-photo" class="cdx-tab" role="tabpanel" aria-labelledby="cx-tab-photo" tabindex="-1" hidden>' +
                '<div class="cx-back">' + button("Back to list", { weight: "quiet", icon: "arrowPrev", attrs: 'data-cx-tab="list"' }) + "</div>" +
              "</section>" +
              '<section id="cx-panel-map" class="cdx-tab" role="tabpanel" aria-labelledby="cx-tab-map" tabindex="-1" hidden>' +
                '<fieldset class="cx-field"><legend class="cdx-label"><span class="cdx-label__label"><span class="cdx-label__label__text">Display level</span></span>' +
                  '<span class="cdx-label__description">How much the map shows besides the photo you work on. Keys 1, 2, 3.</span></legend>' +
                  radioRow("clutter", "focus", "Focus", "Only the selected photo and unpublished changes.") +
                  radioRow("clutter", "quiet", "Quiet", "The other photos small and faint.") +
                  radioRow("clutter", "explore", "Explore", "Every photo, full size.") +
                "</fieldset>" +
                '<div class="cx-switches">' +
                  switchRow("quietInteractive", "Other photos react to the mouse", "In the Quiet level. Key I.") +
                  switchRow("hoverPreview", "Preview a photo on hover", "Key P.") +
                "</div>" +
                '<div class="cx-sects" id="cx-sects"></div>' +
                accordion("Filters", "Line-of-sight length, direction", 'id="cx-filters"') +
              "</section>" +
              '<section id="cx-panel-edits" class="cdx-tab" role="tabpanel" aria-labelledby="cx-tab-edits" tabindex="-1" hidden>' +
                '<p class="cx-lead">Changes you made stay here until you publish them to Wikimedia Commons.</p>' +
              "</section>" +
            "</div>" +
          "</div>" +
        "</aside>" +
        '<main id="cx-main">' +
          '<div id="cx-tools" role="toolbar" aria-label="Tools">' +
            '<div class="cx-tgroup">' +
              toggle("Select area", { icon: "area", attrs: 'data-cmd="select.area"', title: "Select the photos inside an area you draw on the map" }) +
              toggle("Move points", { icon: "move", attrs: 'data-cmd="edit.toggle"', title: "Drag camera and subject points on the map (⇧E)" }) +
            "</div>" +
            '<div class="cx-tgroup">' +
              button("Camera", { icon: "camera", attrs: 'data-cmd="place.camera"', title: "Place the camera location of the selected photo: then click the map (Q)" }) +
              button("Subject", { icon: "subject", attrs: 'data-cmd="place.object"', title: "Place the subject location of the selected photo: then click the map (E)" }) +
            "</div>" +
            '<span class="cx-grow"></span>' +
            '<div class="cx-tgroup">' +
              button("Undo", { weight: "quiet", icon: "undo", attrs: 'data-cmd="edit.undo"', title: "Undo (A or ⌘Z)" }) +
              button("Redo", { weight: "quiet", icon: "redo", attrs: 'data-cmd="edit.redo"', title: "Redo (D or ⇧⌘Z)" }) +
            "</div>" +
            button("Publish changes", { action: "progressive", weight: "primary", attrs: 'id="cx-publish" data-cmd="save" disabled', title: "Review your changes and publish them to Wikimedia Commons" }) +
          "</div>" +
          '<div id="cx-notices"><div id="cx-hint"></div><div id="cx-fail"></div></div>' +
          '<div id="cx-stage">' +
            '<div id="cx-display" role="group" aria-label="Display level">' +
              '<span class="cx-dlabel">Display</span>' +
              '<div class="cdx-toggle-button-group">' +
                toggle("Focus", { attrs: 'data-cmd="clutter.set" data-arg="focus"', title: "Only the selected photo (1)" }) +
                toggle("Quiet", { attrs: 'data-cmd="clutter.set" data-arg="quiet"', title: "The other photos small and faint (2)" }) +
                toggle("Explore", { attrs: 'data-cmd="clutter.set" data-arg="explore"', title: "Every photo (3)" }) +
              "</div>" +
              toggle("Others react to the mouse", { icon: "cursor", iconOnly: true, cls: "cx-qi", attrs: 'data-cmd="quiet.interactive"', title: "Quiet level: the other photos react to the mouse (I)" }) +
            "</div>" +
            '<div id="cx-nav"><div class="cx-navslot"></div>' +
              button("Show the selected photo on the map", { icon: "locate", iconOnly: true, attrs: 'data-cmd="locate.fly"', title: "Show the selected photo on the map (F)" }) +
            "</div>" +
          "</div>" +
          '<footer id="cx-foot"><div class="cx-status"></div><span class="cx-grow"></span><div class="cx-anchor cx-chipslot"></div></footer>' +
        "</main>" +
      "</div>" +
    "</div>";
  }

  // ---- Review, then publish -----------------------------------------------------------------------
  function changeLines(rec) {
    const out = [];
    for (const [kind, now, was] of [["Camera location", rec.cam, rec.origCam], ["Subject location", rec.obj, rec.origObj]]) {
      if (!LOS.store.posChanged(now, was)) continue;
      let what;
      if (now && was) what = `moved ${U.fmtDist(U.distance(was[0], was[1], now[0], now[1]))}`;
      else if (now) what = "added";
      else what = "removed";
      out.push(`<li><span class="cx-rk">${kind}</span> ${what}${now ? ` <span class="cx-rc">${now[1].toFixed(5)}, ${now[0].toFixed(5)}</span>` : ""}</li>`);
    }
    return out.join("");
  }

  function openReview() {
    if (!review) return;
    const dirty = LOS.store.dirtyRecs();
    if (!dirty.length) { LOS.ui.toast("There is nothing to publish yet"); return; }
    LOS.ui.closePops();
    const signedIn = LOS.save.hasToken();
    const n = dirty.length;
    review.querySelector(".cdx-dialog__header__subtitle").textContent =
      `${U.plural(n, "photo")} on Wikimedia Commons will be changed under your account.`;
    review.querySelector("#cx-review-list").innerHTML = dirty.map((rec) =>
      `<li class="cx-ritem"><img alt="" src="${esc(LOS.images.thumbUrl(rec.title, 120))}" loading="lazy"><div><div class="cx-rt">${esc(U.prettyTitle(rec.title))}</div><ul>${changeLines(rec)}</ul></div></li>`).join("");
    review.querySelector("#cx-review-note").innerHTML = message("notice",
      "Each photo is saved as one edit: the location templates in its description and the matching structured data." +
      (signedIn ? "" : " <strong>You are not signed in:</strong> Publish opens the Wikimedia sign-in first."));
    review.querySelector("[data-cx='publish'] .cx-lbl").textContent = `Publish ${U.plural(n, "change")}`;
    review.querySelector("#cx-review-skip").checked = false;
    review.classList.add("show");
    review.querySelector("[data-cx='publish']").focus();
  }
  function closeReview() {
    if (!review || !review.classList.contains("show")) return false;
    review.classList.remove("show");
    return true;
  }

  // ---- Toasts: Codex puts them at the bottom centre, one message each ---------------------------
  function toast(text, { kind = "info", ms = 3200 } = {}) {
    if (!toasts) return;
    // This design says "publish"; the rewards toast of the core says "saved".
    text = String(text).replace(/^Saved (.+?) · (\d+) saved from this browser$/, "Published $1 to Wikimedia Commons · $2 from this browser");
    const stack = toasts.firstElementChild;
    while (stack.children.length >= 3) stack.firstElementChild.remove();
    const k = kind === "ok" ? "success" : kind === "warn" ? "warning" : kind === "error" ? "error" : "notice";
    const el = document.createElement("div");
    el.className = "cdx-toast";
    el.setAttribute("role", "status");
    el.innerHTML = `<div class="cdx-message cdx-message--block cdx-message--${k} cdx-toast__message"><span class="cdx-message__icon"></span><div class="cdx-message__content"></div></div>`;
    el.querySelector(".cdx-message__content").textContent = text;
    stack.appendChild(el);
    setTimeout(() => el.classList.add("out"), ms);
    setTimeout(() => el.remove(), ms + 300);
  }

  /** What Codex needs on a desktop and on a phone alike: its words, the
      review dialog and the toasts. */
  function mountCommon(ctx) {
    const body = document.body;
    // The shared edit bar says "save"; this design says "publish" everywhere.
    const WORDS = [
      [/^unsaved — click Save$/, "not published yet: choose Publish"],
      [/^saving…$/, "publishing…"],
      [/^autosave in (\d+) s$/, "published automatically in $1 s"],
      [/^Saving needs a Wikimedia account sign-in$/, "Publishing needs a Wikimedia account: you sign in when you publish."],
      [/^Saving failed — will retry$/, "Publishing failed. It is tried again."],
      // …and the status line.
      [/ — remember to save$/, ": not published yet"],
      [/click Save (once )?to sign in/, "choose Publish $1to sign in"],
      [/use Save to retry/, "choose Publish to retry"],
      [/see ⚠ failed for the coordinates/, "the Edits tab has the coordinates"],
      [/Details & coordinates: ⚠ failed/, "The Edits tab has the details"],
      [/^Autosave (is on|keeps failing|failed)/, "Automatic publishing $1"],
      [/^Autosave: /, "Automatic publishing: "],
      [/^Autosaved /, "Published automatically: "],
      [/^Autosaving /, "Publishing automatically: "],
      [/^Saving /, "Publishing "],
      [/^Saved (\d+ photos?) \(wikitext \+ SDC\)/, "Published $1 to Wikimedia Commons"],
    ];
    const reword = (el) => {
      let t = el.textContent;
      WORDS.forEach(([re, to]) => { t = t.replace(re, to); });
      if (el.getAttribute("data-cx-text") !== t) el.setAttribute("data-cx-text", t);
    };
    const said = [$("edit-remind"), $("edit-note"), $("status-text")];
    const mo2 = new MutationObserver(() => said.forEach(reword));
    said.forEach((el) => { reword(el); mo2.observe(el, { childList: true, characterData: true, subtree: true }); });
    ctx.cleanup(() => { mo2.disconnect(); said.forEach((el) => el.removeAttribute("data-cx-text")); });

    // ---- The review dialog (what Codex's Dialog component renders) ------------------------------
    review = ctx.add(body, ctx.el(
      '<div id="cx-review" class="cdx-dialog-backdrop cx-dialog">' +
        '<div class="cdx-dialog cdx-dialog--dividers" role="dialog" aria-modal="true" aria-labelledby="cx-review-title">' +
          '<header class="cdx-dialog__header cdx-dialog__header--default"><div class="cdx-dialog__header__title-group">' +
            '<h2 id="cx-review-title" class="cdx-dialog__header__title">Review your changes</h2><p class="cdx-dialog__header__subtitle"></p></div>' +
            button("Close", { weight: "quiet", icon: "close", iconOnly: true, cls: "cdx-dialog__header__close-button", attrs: 'data-cx="cancel"' }) +
          "</header>" +
          '<div class="cdx-dialog__body"><ul id="cx-review-list"></ul><div id="cx-review-note"></div>' +
            '<div class="cdx-checkbox"><div class="cdx-checkbox__wrapper"><input id="cx-review-skip" class="cdx-checkbox__input" type="checkbox"><span class="cdx-checkbox__icon"></span>' +
            '<div class="cdx-checkbox__label cdx-label"><label for="cx-review-skip" class="cdx-label__label"><span class="cdx-label__label__text">Don\'t show this review again</span></label>' +
            '<span class="cdx-label__description">Publish then saves at once. You can switch the review back on in the menu.</span></div></div></div>' +
          "</div>" +
          '<footer class="cdx-dialog__footer cdx-dialog__footer--default"><div class="cdx-dialog__footer__actions">' +
            button("Publish", { action: "progressive", weight: "primary", cls: "cdx-dialog__footer__primary-action", attrs: 'data-cx="publish"' }) +
            button("Cancel", { cls: "cdx-dialog__footer__default-action", attrs: 'data-cx="cancel"' }) +
          "</div></footer>" +
        "</div>" +
      "</div>"));
    ctx.cleanup(() => { review = null; });
    ctx.on(review, "mousedown", (e) => { if (e.target === review) closeReview(); });
    ctx.on(review, "click", (e) => {
      const b = e.target.closest("[data-cx]");
      if (!b) return;
      if (b.getAttribute("data-cx") === "publish") {
        if (review.querySelector("#cx-review-skip").checked) LOS.prefs.set("reviewSkip", true);
        closeReview();
        LOS.save.saveEdits();
      } else closeReview();
    });

    toasts = ctx.add(body, ctx.el('<div id="cx-toasts" class="cdx-toast-container" aria-live="polite"><div class="cdx-toast-container__stack"></div></div>'));
    ctx.cleanup(() => { toasts = null; });
  }

  /** On a phone: the shared phone layout (js/phone.js), the Codex way: light,
      everything labelled, 44 px buttons, and the review before publishing. */
  function mountPhone(ctx) {
    ensureCss(() => LOS.mapView.map?.resize());
    const B = (label, o = {}) => {
      const go = /\bgo\b/.test(o.cls || ""), save = /\bph-save\b/.test(o.cls || "");
      return button(label, {
        icon: o.icon, iconOnly: !label, title: o.title,
        action: go || save ? "progressive" : "default", weight: go || save ? "primary" : "normal",
        cls: `ph-b ${o.cls || ""}`,
        attrs: `${o.cmd ? `data-cmd="${o.cmd}"` : ""}${o.arg ? ` data-arg="${o.arg}"` : ""}${o.attrs ? ` ${o.attrs}` : ""}`,
      });
    };
    LOS.phone.mount(ctx, {
      id: "codex",
      head: "Line of Sight",
      defaults: { cross: true, hold: false, joy: false, zoombar: true },
      button: B,
      actLabels: true, saveLabel: "Publish", editsTitle: "Unpublished changes",
      moreSettings: '<label class="ph-row"><span class="ph-rt"><b>Publish without the review step</b></span><input type="checkbox" class="ph-sw" data-pref="reviewSkip"></label>',
      key: (e) => (e.key === "Escape" ? closeReview() : !!(review && review.classList.contains("show"))),
    });
    mountCommon(ctx);
    ctx.bus("save:done", (r) => {
      // With the rewards on, their toast already says it (and counts).
      if (r.saved && !r.failed && !r.auto && !LOS.prefs.get("game")) toast(`Published ${U.plural(r.saved, "photo")} to Wikimedia Commons`, { kind: "ok" });
    });
  }

  // ---- Mount ------------------------------------------------------------------------------------------
  function mount(ctx) {
    if (LOS.ui.isPhone()) { mountPhone(ctx); return; }
    const body = document.body;
    const S = LOS.panel.sections;
    ensureCss(() => { applyLayout(); });

    LOS.ui.cmd("cx.account", {
      label: "Sign in or out", group: "Settings",
      run: () => { if (LOS.save.hasToken()) $("auth-btn")?.click(); else LOS.auth.login().then(() => LOS.edit.updateEditUI()); },
    });
    LOS.ui.cmd("cx.tab", { label: "Sidebar: next tab", key: "T", group: "Panels", run: () => cycleTab(1) });

    app = ctx.add(body, ctx.el(appHtml()), body.firstChild);
    ctx.cleanup(() => { app = null; });
    const q = (sel) => app.querySelector(sel);

    // The map becomes the main cell.
    const stage = q("#cx-stage");
    ctx.move($("map"), stage, stage.firstChild);
    ctx.move(LOS.mapView.navEl, q(".cx-navslot"));
    ctx.move($("preview"), stage);

    // The intro card joins the page, so the header's menus can lie over it.
    if ($("coach")) ctx.move($("coach"), app);

    // ---- Header --------------------------------------------------------------------------------------
    ctx.move($("ver-badge"), q(".cx-ver"));
    ctx.move(LOS.mapView.geocoderEl, q(".cx-search"));

    // ---- List tab: the photo list --------------------------------------------------------------------
    const tray = $("tray");
    ctx.move(tray, q("#cx-panel-list"));
    ctx.add(tray, ctx.el(
      '<div class="cx-add"><div class="cx-addrow">' +
        button("Select an area", { icon: "area", attrs: 'data-cmd="select.area"', title: "Draw an area on the map: every photo inside is added" }) +
        button("Saved lists", { icon: "star", attrs: 'data-cmd="lists.open"', title: "Open a photo list you saved on Commons" }) +
      "</div></div>"), $("tray-progress"));
    ctx.add(tray, ctx.el(
      '<div class="cx-empty">' + message("notice",
        "<strong>No photos in the list yet.</strong> Search a category above, select an area on the map, or open a saved list. The photos you add are the ones you work on.") +
      "</div>"), $("tray-items"));
    ctx.attr($("cat-search"), "placeholder", "Add photos from a category");
    const glyph = (el, name, title) => {
      if (!el) return;
      const old = el.innerHTML, oldTitle = el.getAttribute("title");
      el.innerHTML = ico(name);
      if (title) el.setAttribute("title", title);
      ctx.cleanup(() => { el.innerHTML = old; if (title) { if (oldTitle === null) el.removeAttribute("title"); else el.setAttribute("title", oldTitle); } });
    };
    glyph($("tray-locate"), "locate"); glyph($("tray-gallery"), "gallery"); glyph($("tray-hidden-btn"), "eye");
    glyph($("tray-close"), "trash", "Remove all photos from the list");
    glyph($("modal-close"), "close");
    // A click on a photo row opens its detail (the Photo tab).
    ctx.on($("tray-items"), "click", (e) => {
      if (!e.target.closest(".titem") || e.target.closest("button, a, input")) return;
      setTimeout(() => showTab("photo"), 0);
    });

    // ---- Photo tab: the selected photo -------------------------------------------------------------
    ctx.move(LOS.inspector.el(), q("#cx-panel-photo"));

    // ---- Map tab ---------------------------------------------------------------------------------------
    const sects = q("#cx-sects");
    ctx.move(S.basemap, sects);
    ctx.move(S.layers, sects);
    ctx.move(S.selection, sects);
    ctx.move(S.filters, q("#cx-filters"));
    const fdesc = q("#cx-panel-map .cdx-accordion__header__description");
    const filt = (on) => { fdesc.textContent = on ? "Some photos are filtered out" : "Line-of-sight length, direction"; fdesc.classList.toggle("on", !!on); };
    filt(LOS.panel.filtersActive());
    ctx.bus("filters:changed", filt);

    // ---- Edits tab -------------------------------------------------------------------------------------
    const pe = q("#cx-panel-edits");
    ctx.move($("editbar"), pe);
    ctx.move($("savefail"), pe);
    ctx.move($("editlist"), pe);
    const opts = $("editlist-opts");
    ctx.move(document.querySelector("#editbar label.show-edits"), opts);
    ctx.move($("autosave"), opts);
    // Say it in full here (the shared labels are terse for Classic's small bar).
    const relabel = (el, text) => {
      const node = el && [...el.childNodes].find((n) => n.nodeType === 3 && n.textContent.trim());
      if (!node) return;
      const old = node.textContent;
      node.textContent = text;
      ctx.cleanup(() => { node.textContent = old; });
    };
    relabel(document.querySelector("label.show-edits"), " Show changes on the map");
    relabel($("autosave"), " Publish automatically after ");
    relabel(document.querySelector("#editlist .ehead span"), "Unpublished changes");
    // Anything that asks for the edit list or the failed saves gets the tab.
    ctx.bus("edit:list", (on) => { if (on) showTab("edits"); });
    const mo = new MutationObserver(() => { if ($("savefail").classList.contains("show")) showTab("edits"); });
    mo.observe($("savefail"), { attributes: true, attributeFilter: ["class"] });
    ctx.cleanup(() => mo.disconnect());

    // ---- Footer: status and the session chip ---------------------------------------------------------
    ctx.move($("status"), q(".cx-status"));
    ctx.move($("game-chip"), q(".cx-chipslot"));
    ctx.move($("pop-game"), q(".cx-chipslot"));
    ctx.move($("ver-notice"), q("#cx-notices"));

    // ---- Tabs --------------------------------------------------------------------------------------------
    ctx.on(app, "click", (e) => {
      const t = e.target.closest("[data-cx-tab]");
      if (t) showTab(t.getAttribute("data-cx-tab"));
    });
    ctx.on(q(".cdx-tabs__list"), "keydown", (e) => {
      if (e.key !== "ArrowRight" && e.key !== "ArrowLeft") return;
      e.preventDefault(); e.stopPropagation();
      cycleTab(e.key === "ArrowRight" ? 1 : -1);
      q(`#cx-tab-${tab}`).focus();
    });
    showTab(LOS.tray.getSelectedUrl() ? "photo" : "list");
    ctx.bus("tray:filled", () => showTab("list"));

    // ---- Instructions and errors are messages under the toolbar ----------------------------------
    const hint = q("#cx-hint"), fail = q("#cx-fail");
    let userMove = LOS.edit.isActive() && !LOS.edit.isPlacing();
    function showHint() {
      let html = "";
      const pk = LOS.edit.placingKind();
      if (pk) html = `<strong>${pk === "camera" ? "Camera" : "Subject"} location.</strong> Click the map where the ${pk === "camera" ? "photographer stood" : "subject of the photo is"}.`;
      else if (LOS.select.isActive()) html = "<strong>Select an area.</strong> Click the map to add corners; double-click to finish. Every photo inside is added to the list.";
      else if (LOS.edit.isActive() && userMove) html = "<strong>Move points.</strong> Drag a camera or subject point to its right place. Nothing is published until you choose Publish.";
      hint.innerHTML = html ? message("notice", html, button("Cancel", { weight: "quiet", attrs: 'data-cmd="tool.browse"', title: "Stop this tool (Esc)" })) : "";
      applyLayout();
    }
    // Placing a location switches edit mode on too (so the new point can be
    // dragged right away). Only the Move points tool the user chose gets the
    // message: decide once the call that switched it on has finished.
    ctx.bus("edit:mode", (on) => {
      if (!on) { userMove = false; showHint(); return; }
      Promise.resolve().then(() => { if (!LOS.edit.isPlacing()) userMove = true; showHint(); });
    });
    ["placing", "select:mode"].forEach((ev) => ctx.bus(ev, showHint));
    ctx.bus("save:done", (r) => {
      if (r.failed) {
        fail.innerHTML = message("error", `<strong>Publishing failed for ${U.plural(r.failed, "photo")}.</strong> Your changes are kept. The Edits tab has the reason for each.`,
          button("Show details", { weight: "quiet", attrs: 'data-cx-tab="edits"' }));
        LOS.savelog?.show();
      } else {
        fail.innerHTML = "";
        if (r.saved && !r.auto && !LOS.prefs.get("game")) toast(`Published ${U.plural(r.saved, "photo")} to Wikimedia Commons`, { kind: "ok" });
      }
      applyLayout();
    });

    // ---- State that the Codex classes mirror ---------------------------------------------------------
    const pub = q("#cx-publish");
    const refresh = () => {
      if (!app) return;
      app.querySelectorAll(".cdx-toggle-button[data-cmd]").forEach((b) => {
        const on = b.classList.contains("active");
        b.classList.toggle("cdx-toggle-button--toggled-on", on);
        b.classList.toggle("cdx-toggle-button--toggled-off", !on);
      });
      app.querySelectorAll(".cdx-button[data-cmd^='place.']").forEach((b) => b.classList.toggle("cdx-button--is-active", b.classList.contains("active")));
      // Publish: the one primary button.
      const dirty = LOS.store.dirtyRecs().length, saving = LOS.save.isSaving();
      pub.disabled = !dirty || saving;
      pub.querySelector(".cx-lbl").textContent = saving ? "Publishing…" : dirty ? `Publish ${U.plural(dirty, "change")}…` : "Publish changes";
      const n = LOS.edit.appliedCount();
      const cnt = q("#cx-edits-n");
      cnt.textContent = n ? String(n) : "";
      cnt.classList.toggle("on", !!n);
      if (!dirty && !LOS.save.isFailed() && fail.innerHTML && !LOS.savelog?.count()) { fail.innerHTML = ""; }
      // Account.
      const acc = q("#cx-account");
      const authed = LOS.save.hasToken();
      const who = LOS.auth.username();
      acc.querySelector(".cx-lbl").textContent = authed ? (who || "Signed in") : "Sign in";
      acc.title = authed ? (LOS.auth.isOverride() ? "Signed in with a development token" : `Signed in${who ? ` as ${who}` : ""}: click to sign out`) : "Sign in with your Wikimedia account (needed to publish)";
      acc.querySelector(".cdx-icon").outerHTML = ico(authed ? "user" : "login");
      app.classList.toggle("cx-noedits", !n && !LOS.savelog?.count());
      app.classList.toggle("cx-nolist", !LOS.tray.isOpen() || (!LOS.tray.progress().total && !LOS.tray.visibleUrls().length));
    };
    ctx.bus("ui:sync", refresh);
    ctx.bus("edit:changed", () => LOS.ui.sync());


    mountCommon(ctx);

    ctx.on(window, "resize", U.debounce(applyLayout, 150));
    showHint();
    refresh();
    applyLayout();
  }

  /** Labels fold to icons when the main column gets narrow; the map follows. */
  function applyLayout() {
    if (!app) return;
    const w = app.querySelector("#cx-main").getBoundingClientRect().width;
    app.classList.toggle("cx-compact", w < 840);
    app.classList.toggle("cx-tiny", w < 560);
    LOS.mapView.map?.resize();
  }

  // The selected photo's two locations, as labelled fields with a status chip.
  function locHtml(kind, rec) {
    const cam = kind === "camera";
    const pos = cam ? rec.cam : rec.obj;
    const edited = !!pos && LOS.store.posChanged(pos, cam ? rec.origCam : rec.origObj);
    const status = !pos ? chip("warning", "Missing") : edited ? chip("notice", "Unpublished change") : chip("success", "Set");
    return `<div class="cx-loc ${cam ? "cam" : "obj"}"><div class="cx-loc-h"><span class="cx-loc-ic">${ico(cam ? "camera" : "subject")}</span>` +
      `<span class="cdx-label__label__text">${cam ? "Camera location" : "Subject location"}</span>${status}</div>` +
      `<p class="cx-loc-d">${cam ? "Where the photographer stood." : "What the photo shows: where it is."}</p>` +
      button(pos ? "Move on the map" : "Place on the map", {
        action: pos ? "default" : "progressive", cls: "insp-loc",
        attrs: `data-cmd="${cam ? "place.camera" : "place.object"}"`,
        title: `${pos ? "Move" : "Place"} the ${cam ? "camera" : "subject"} location: then click the map (${cam ? "Q" : "E"})`,
      }) + "</div>";
  }

  LOS.ui.register("codex", {
    summary: "Wikimedia's Codex design system: a header, a sidebar with four tabs (List, Photo, Map, Edits) and a labelled toolbar above the map. A click on a photo opens its detail; publishing shows a review of every change first.",
    mount,
    icons,
    toast,
    noPinnedPreview: true,
    insp: {
      btn: "cdx-button cdx-button--action-default cdx-button--weight-normal cdx-button--size-medium",
      quiet: "cdx-button--weight-quiet",
      locHtml,
    },
    insets() { return { top: 24, right: 64, bottom: 64, left: 24 }; },
    policy: {
      photoClick(p) { LOS.tray.selectPhoto(p.url, { preview: true, scroll: true }); showTab("photo"); },
      escList() { return false; }, // the list is a tab; Esc does not empty it
      save() { if (LOS.prefs.get("reviewSkip")) LOS.save.saveEdits(); else openReview(); },
      key(e) {
        if (e.key === "Escape") return closeReview();
        if (review && review.classList.contains("show")) return true; // the dialog is modal
        if (e.key === "t" || e.key === "T") { cycleTab(e.shiftKey ? -1 : 1); return true; }
        return false;
      },
    },
    keys: [
      ["Sidebar", [
        ["T", "Next tab of the sidebar: List, Photo, Map, Edits (⇧T goes back)."],
        ["Esc", "Stops a tool or closes a dialog; it never empties the list."],
      ]],
    ],
    introPhone: [
      ["The Codex design",
        "Built with <b>Codex</b>, the design system of Wikimedia. The photo you work on is on top, the map below, and every button says what it does."],
      ["Place with the cross",
        "Move the map until the cross is on the spot, then choose <b>Camera here</b> or <b>Subject here</b>. Slide the bar on the right edge to zoom."],
      ["Review, then publish",
        "<b>Publish</b> lists every change before anything is saved to Commons."],
      ["The other screens",
        "<b>List</b> holds your photos, <b>Photo</b> shows one large, <b>Gallery</b> its related photos. Map settings, your changes and the other designs are under <b>More</b>."],
    ],
    intro: [
      ["The Codex design",
        "Built with <b>Codex</b>, the design system of Wikimedia. Everything is labelled: tools sit in the bar above the map, the sidebar has four tabs."],
      ["List and Photo",
        "<b>List</b> holds the photos you work on. Click one, on the map or in the list, and <b>Photo</b> shows it with its camera and subject location. The map stays where it is."],
      ["Place the two locations",
        "<b>Camera</b> and <b>Subject</b> in the bar (or <kbd>Q</kbd> and <kbd>E</kbd>), then a click on the map. <kbd>N</kbd> goes to the next photo that still needs one."],
      ["Review, then publish",
        "<b>Publish changes</b> lists every change before anything is saved to Commons. <b>Map</b> has the display level and layers, <b>Edits</b> your unpublished changes. <kbd>?</kbd> lists every key."],
    ],
  });
})();
