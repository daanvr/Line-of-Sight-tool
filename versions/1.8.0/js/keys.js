/* Line of Sight tool — keys: the global keyboard router.
   Capture phase so tray navigation can beat Mapbox's own arrow-key panning;
   keys are only consumed when a handler actually used them. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});

  function isTyping(e) {
    const tag = e.target && e.target.tagName;
    return tag === "INPUT" || tag === "TEXTAREA" || (e.target && e.target.isContentEditable);
  }

  function onKeyDown(e) {
    if (isTyping(e)) return;

    // A design may claim modifier combinations (Modern: ⌘K, the command palette).
    if ((e.metaKey || e.ctrlKey) && LOS.ui.policy("keyMeta", e)) { e.preventDefault(); return; }

    if ((e.metaKey || e.ctrlKey) && (e.key === "z" || e.key === "Z")) {
      if (LOS.edit.editCount()) {
        e.preventDefault();
        if (e.shiftKey) LOS.edit.redo();
        else LOS.edit.undo();
      }
      return;
    }
    if (e.metaKey || e.ctrlKey || e.altKey) return; // never shadow browser shortcuts

    const k = e.key;
    if (k === "h" || k === "H") { LOS.viewer.handleHKey(e); return; }
    if (k === " ") {
      e.preventDefault();
      if (!e.repeat) LOS.viewer.toggleModalView();
      return;
    }
    if (k === "Escape") {
      if (LOS.help.closeAny()) return;
      if (LOS.ui.closePops()) return;
      if (LOS.ui.policy("key", e)) return; // a design's own layers (palette, dialogs)
      if (LOS.edit.isPlacing()) { LOS.edit.cancelPlacing(); return; }
      if (LOS.versionUI.isOpen()) { LOS.versionUI.close(); return; }
      if (LOS.tickets.isOpen()) { LOS.tickets.close(); return; }
      if (LOS.lists.isOpen()) { LOS.lists.close(); return; }
      if (LOS.select.isActive()) { LOS.select.exit(); LOS.status.set("Selection cancelled", false); return; }
      if (LOS.ctxmenu.isOpen()) { LOS.ctxmenu.hide(); return; }
      if (LOS.viewer.isModalOpen()) { LOS.viewer.closeModal(); return; }
      if (LOS.gallery.isOpen()) { LOS.gallery.close(); return; }
      if (LOS.categories.isResultsOpen()) { LOS.categories.closeResults(); return; }
      if (LOS.edit.isListShown()) { LOS.edit.hideList(); return; }
      if (LOS.tray.getSelectedUrl()) {
        LOS.tray.deselectPhoto();
        LOS.status.set("Selection cleared — ↑/↓ resume where it was", false);
        return;
      }
      if (LOS.tray.isOpen()) { LOS.ui.policy("escList"); return; }
      return;
    }

    // Overlays that take the keyboard for themselves.
    if (LOS.tickets.isOpen() || LOS.versionUI.isOpen() || LOS.lists.isOpen()) return;
    if (k === "?") { LOS.help.toggle(); return; }
    if (LOS.help.isOpen()) return;
    // Design-specific keys come first, so a design can replace a shared one.
    if (LOS.ui.policy("key", e)) { e.preventDefault(); return; }
    if (LOS.gallery.isOpen() && !LOS.viewer.isModalOpen()) {
      // Hover a photo, then Q/E (C/O) place its locations; F shows it on the map.
      if (k === "c" || k === "C" || k === "q" || k === "Q") LOS.gallery.placeKey("camera");
      else if (k === "o" || k === "O" || k === "e") LOS.gallery.placeKey("object");
      else if (k === "f" || k === "F") LOS.gallery.locateKey();
      return;
    }

    // ↑/↓ (and W/S) also work while a photo is open big — the big image
    // follows the selection through the list. With no list, W/S step back
    // and forth through the photos selected before (selection history).
    if (["ArrowUp", "w", "W", "ArrowDown", "s", "S"].includes(k)) {
      const dir = k === "ArrowDown" || k === "s" || k === "S" ? 1 : -1;
      if (LOS.tray.trayNav(dir)) {
        e.preventDefault();
        e.stopPropagation();
        if (LOS.viewer.isModalOpen()) {
          const url = LOS.tray.getSelectedUrl(); // follow the selection, never a hover
          const rec = url && LOS.store.get(url);
          if (rec) LOS.viewer.openModal({ url: rec.url, title: rec.title });
        }
      } else if (k !== "ArrowUp" && k !== "ArrowDown" && LOS.history.step(dir)) {
        e.preventDefault();
        e.stopPropagation();
      }
      return;
    }
    if (k === "f" || k === "F") { LOS.locate.flyTo(); return; } // show the selected photo on the map

    // Map clutter level, hover preview — these also work behind an open photo.
    if (k === "1") { LOS.ui.run("clutter.focus"); return; }
    if (k === "2") { LOS.ui.run("clutter.quiet"); return; }
    if (k === "3") { LOS.ui.run("clutter.explore"); return; }
    if (k === "i" || k === "I") { LOS.ui.run("quiet.interactive"); return; }
    if (k === "p" || k === "P") { LOS.ui.run("hover.toggle"); return; }
    if (k === "n") { LOS.ui.run("next.todo"); followBig(); return; }
    if (k === "N") { LOS.ui.run("prev.todo"); followBig(); return; }
    if (k === "g" || k === "G") { LOS.ui.run("gallery.related"); return; }

    if (LOS.viewer.isModalOpen()) return; // map keys are inert behind the photo
    if (k === "E") { LOS.edit.toggleEditMode(); return; } // ⇧E — manual edit-mode toggle
    if (k === "c" || k === "C" || k === "q" || k === "Q") { LOS.edit.placeSelected("camera"); return; }
    if (k === "o" || k === "O" || k === "e") { LOS.edit.placeSelected("object"); return; }
    if (k === "a" || k === "A") { LOS.edit.undo(); return; }
    if (k === "d" || k === "D") { LOS.edit.redo(); return; }
  }

  /** N / ⇧N while a photo is open big: the big photo follows the selection. */
  function followBig() {
    if (!LOS.viewer.isModalOpen()) return;
    const url = LOS.tray.getSelectedUrl();
    const rec = url && LOS.store.get(url);
    if (rec && LOS.viewer.getModalState().url !== rec.url) LOS.viewer.openModal({ url: rec.url, title: rec.title });
  }

  function init() {
    document.addEventListener("keydown", onKeyDown, true);
    document.addEventListener("keyup", (e) => {
      if (e.key === "h" || e.key === "H") LOS.viewer.onHKeyUp();
    });
    // Key released outside the window (Alt-Tab while holding H) must not leave
    // the view stuck in its peeked state.
    window.addEventListener("blur", LOS.viewer.onHKeyUp);
  }

  LOS.keys = { init };
})();
