/* Line of Sight tool — touch: the gestures of the phone layout.

   Mechanics only; js/phone.js decides where they go and what they do.
   Everything uses pointer events, so a finger and a mouse both work (a narrow
   desktop window gets the phone layout too).

     joystick(el, map)     drag: the map pans that way, faster the further you
                           drag, up to a maximum speed. Tap: zoom in a step;
                           three steps, the fourth tap returns to the zoom you
                           started from.
     zoomBar(el, map)      slide up or down to zoom; the thumb shows the zoom.
     holdSwipe(mapEl, …)   press and hold on the map, then swipe left or right.
     swipe(el, …)          a horizontal flick (next / previous photo).
     pinch(wrap, img)      pinch to zoom a photo, drag to move it, tap to zoom
                           back out.

   Each returns a function that removes it again. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});

  const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
  const now = () => (window.performance ? performance.now() : Date.now());
  /** When the finger went down or up, not when the page got round to it: a busy
      page (a map drawing) must not turn a quick tap into a long press. */
  const stamp = (e) => (e && e.timeStamp ? e.timeStamp : now());

  /** Listen with an AbortController; returns {on, off}. */
  function scope() {
    const ac = new AbortController();
    return {
      on(target, ev, fn, opts) { target.addEventListener(ev, fn, Object.assign({ signal: ac.signal }, opts || {})); },
      off() { ac.abort(); },
    };
  }

  // ---- Joystick --------------------------------------------------------------------------
  const JOY = { radius: 34, dead: 6, maxSpeed: 620, tapMs: 500, zoomStep: 1.25, steps: 3 };

  function joystick(el, map, opts = {}) {
    const o = Object.assign({}, JOY, opts);
    const knob = el.querySelector("i");
    const s = scope();
    let id = null, x0 = 0, y0 = 0, t0 = 0, moved = false, vx = 0, vy = 0, raf = 0, last = 0;
    // The tap cycle: zoom in three times, then back.
    let step = 0, baseZoom = null, expect = null;

    function frame(t) {
      raf = 0;
      if (id === null) return;
      const dt = Math.min(0.05, (t - last) / 1000);
      last = t;
      if (vx || vy) map.panBy([vx * dt, vy * dt], { animate: false });
      raf = requestAnimationFrame(frame);
    }
    function setKnob(dx, dy) { if (knob) knob.style.transform = `translate(${dx}px, ${dy}px)`; }

    function tap() {
      const z = map.getZoom();
      // Zoomed some other way since the last tap: start a new cycle from here.
      if (expect === null || Math.abs(z - expect) > 0.3) { step = 0; baseZoom = z; }
      step++;
      let target;
      if (step > o.steps) { target = baseZoom; step = 0; }
      else target = Math.min(map.getMaxZoom(), baseZoom + step * o.zoomStep);
      expect = target;
      el.setAttribute("data-step", String(step));
      map.easeTo({ zoom: target, duration: 280 });
      if (opts.onTap) opts.onTap(step, target);
    }

    s.on(el, "pointerdown", (e) => {
      if (id !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = stamp(e); moved = false; vx = vy = 0;
      try { el.setPointerCapture(id); } catch { /* not capturable */ }
      el.classList.add("on");
      e.preventDefault();
    });
    s.on(el, "pointermove", (e) => {
      if (e.pointerId !== id) return;
      let dx = e.clientX - x0, dy = e.clientY - y0;
      const len = Math.hypot(dx, dy);
      if (len > o.dead) moved = true;
      if (!moved) return;
      const k = len > o.radius ? o.radius / len : 1;
      dx *= k; dy *= k;
      setKnob(dx, dy);
      // Speed grows with the distance (a little more than linear), capped.
      const f = Math.pow(Math.min(len, o.radius) / o.radius, 1.6);
      const ux = len ? (e.clientX - x0) / len : 0, uy = len ? (e.clientY - y0) / len : 0;
      vx = ux * f * o.maxSpeed; vy = uy * f * o.maxSpeed;
      if (!raf) { last = now(); raf = requestAnimationFrame(frame); }
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      const wasTap = !moved && stamp(e) - t0 < o.tapMs && e.type === "pointerup";
      id = null; vx = vy = 0;
      if (raf) { cancelAnimationFrame(raf); raf = 0; }
      setKnob(0, 0);
      el.classList.remove("on");
      if (wasTap) tap();
    };
    s.on(el, "pointerup", end);
    s.on(el, "pointercancel", end);
    s.on(el, "contextmenu", (e) => e.preventDefault());
    el.setAttribute("data-step", "0");
    return () => { if (raf) cancelAnimationFrame(raf); s.off(); };
  }

  // ---- Zoom bar ----------------------------------------------------------------------------
  function zoomBar(el, map) {
    const thumb = el.querySelector("i");
    const s = scope();
    const PX_PER_LEVEL = 46;
    let id = null, y0 = 0, z0 = 0, moved = false;
    const lo = () => Math.max(map.getMinZoom(), 2), hi = () => Math.min(map.getMaxZoom(), 21);
    function show() {
      if (!thumb) return;
      const f = clamp((map.getZoom() - lo()) / (hi() - lo()), 0, 1);
      thumb.style.top = `${(1 - f) * 100}%`;
    }
    s.on(el, "pointerdown", (e) => {
      if (id !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
      id = e.pointerId; y0 = e.clientY; z0 = map.getZoom(); moved = false;
      try { el.setPointerCapture(id); } catch { /* not capturable */ }
      el.classList.add("on");
      map.stop();
      e.preventDefault();
    });
    s.on(el, "pointermove", (e) => {
      if (e.pointerId !== id) return;
      const dy = y0 - e.clientY; // up = zoom in
      if (Math.abs(dy) > 5) moved = true;
      if (moved) map.setZoom(clamp(z0 + dy / PX_PER_LEVEL, lo(), hi()));
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      el.classList.remove("on");
      if (!moved && e.type === "pointerup") {
        // A tap: one level in (upper half) or out (lower half).
        const r = el.getBoundingClientRect();
        map.easeTo({ zoom: clamp(map.getZoom() + (e.clientY < r.top + r.height / 2 ? 1 : -1), lo(), hi()), duration: 250 });
      }
    };
    s.on(el, "pointerup", end);
    s.on(el, "pointercancel", end);
    s.on(el, "contextmenu", (e) => e.preventDefault());
    map.on("zoom", show);
    show();
    return () => { map.off("zoom", show); s.off(); };
  }

  // ---- Hold and swipe ------------------------------------------------------------------------
  /** Press and hold on the map; then left or right picks a side.
      opts: begin({x, y}) → false refuses; move(side, dx); end(side, {x, y});
            cancel(). side is "left", "right" or null (released in the middle). */
  const HOLD = { ms: 380, slop: 10, side: 44 };

  function holdSwipe(mapEl, map, opts) {
    const s = scope();
    let id = null, x0 = 0, y0 = 0, t0 = 0, timer = 0, active = false, side = null, lastType = "mouse", swallowUntil = 0;
    const handlers = () => [map.dragPan, map.touchZoomRotate, map.touchPitch, map.dragRotate].filter(Boolean);
    let disabled = [];

    function freezeMap() {
      disabled = handlers().filter((h) => h.isEnabled && h.isEnabled());
      disabled.forEach((h) => h.disable());
    }
    function thawMap() { disabled.forEach((h) => h.enable()); disabled = []; }
    function reset() {
      if (timer) { clearTimeout(timer); timer = 0; }
      if (active) thawMap();
      id = null; active = false; side = null;
    }

    s.on(mapEl, "pointerdown", (e) => {
      lastType = e.pointerType || "mouse";
      if (id !== null) { // a second finger: this is a pinch, not a hold
        if (active && opts.cancel) opts.cancel();
        reset();
        return;
      }
      if (e.pointerType === "mouse" && e.button !== 0) return;
      if (e.target.closest && !e.target.closest(".mapboxgl-canvas-container")) return; // a control on the map
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = stamp(e); side = null;
      timer = setTimeout(() => {
        timer = 0;
        if (id === null) return;
        const r = mapEl.getBoundingClientRect();
        if (opts.begin && opts.begin({ x: x0 - r.left, y: y0 - r.top, clientX: x0, clientY: y0 }) === false) { id = null; return; }
        active = true;
        freezeMap();
        try { if (navigator.vibrate) navigator.vibrate(12); } catch { /* no vibration */ }
      }, HOLD.ms);
    }, { capture: true });

    s.on(window, "pointermove", (e) => {
      if (e.pointerId !== id) return;
      const dx = e.clientX - x0, dy = e.clientY - y0;
      if (!active) {
        if (Math.hypot(dx, dy) > HOLD.slop) reset(); // it is a pan
        return;
      }
      // The finger had already moved away before the hold time was up, but the
      // page was too busy to see it in time: it was a pan, not a hold.
      if (stamp(e) - t0 < HOLD.ms && Math.hypot(dx, dy) > HOLD.slop) {
        if (opts.cancel) opts.cancel();
        reset();
        return;
      }
      const next = dx <= -HOLD.side ? "left" : dx >= HOLD.side ? "right" : null;
      side = next;
      if (opts.move) opts.move(side, dx, dy);
    }, { capture: true });

    const up = (e) => {
      if (e.pointerId !== id) return;
      if (!active) { reset(); return; }
      const r = mapEl.getBoundingClientRect();
      const chosen = e.type === "pointerup" ? side : null;
      reset();
      swallowUntil = now() + 500;
      if (e.type === "pointerup" && opts.end) opts.end(chosen, { x: x0 - r.left, y: y0 - r.top });
      else if (opts.cancel) opts.cancel();
    };
    s.on(window, "pointerup", up, { capture: true });
    s.on(window, "pointercancel", up, { capture: true });

    // After a hold: no click, no long-press menu, no synthesized mouse events.
    s.on(mapEl, "click", (e) => {
      if (now() < swallowUntil) { e.stopPropagation(); e.preventDefault(); swallowUntil = 0; }
    }, { capture: true });
    s.on(mapEl, "touchend", (e) => { if (now() < swallowUntil && e.cancelable) e.preventDefault(); }, { capture: true, passive: false });
    s.on(mapEl, "contextmenu", (e) => {
      if (lastType !== "mouse" || active || now() < swallowUntil) { e.preventDefault(); e.stopPropagation(); }
    }, { capture: true });

    return () => { reset(); s.off(); };
  }

  // ---- Swipe ---------------------------------------------------------------------------------
  /** A horizontal flick on `el`: opts.left() / opts.right(); opts.drag(dx)
      follows the finger (dx 0 when it ends). Stops the click that would follow. */
  function swipe(el, opts) {
    const s = scope();
    let id = null, x0 = 0, y0 = 0, t0 = 0, dx = 0, horiz = false, block = 0;
    s.on(el, "pointerdown", (e) => {
      if (id !== null || (e.pointerType === "mouse" && e.button !== 0)) return;
      id = e.pointerId; x0 = e.clientX; y0 = e.clientY; t0 = stamp(e); dx = 0; horiz = false;
    });
    s.on(el, "pointermove", (e) => {
      if (e.pointerId !== id) return;
      dx = e.clientX - x0;
      const dy = e.clientY - y0;
      if (!horiz && Math.abs(dx) > 10 && Math.abs(dx) > Math.abs(dy) * 1.5) {
        horiz = true;
        try { el.setPointerCapture(id); } catch { /* not capturable */ }
      }
      if (horiz && opts.drag) opts.drag(dx);
    });
    const end = (e) => {
      if (e.pointerId !== id) return;
      id = null;
      if (opts.drag) opts.drag(0);
      if (!horiz) return;
      block = now() + 400;
      if (e.type !== "pointerup") return;
      const fast = stamp(e) - t0 < 700;
      if (Math.abs(dx) > (fast ? 44 : 90)) (dx < 0 ? opts.left : opts.right)?.();
    };
    s.on(el, "pointerup", end);
    s.on(el, "pointercancel", end);
    s.on(el, "click", (e) => { if (now() < block) { e.stopPropagation(); e.preventDefault(); block = 0; } }, { capture: true });
    return () => s.off();
  }

  // ---- Pinch to zoom a photo -------------------------------------------------------------------
  function pinch(wrap, img) {
    const s = scope();
    const pts = new Map();
    let scale = 1, tx = 0, ty = 0, start = null, moved = false, block = 0;
    function apply() {
      const r = wrap.getBoundingClientRect();
      const mx = (r.width * (scale - 1)) / 2, my = (r.height * (scale - 1)) / 2;
      tx = clamp(tx, -mx, mx); ty = clamp(ty, -my, my);
      img.style.transform = scale === 1 ? "" : `translate(${tx}px, ${ty}px) scale(${scale})`;
      wrap.classList.toggle("zoomed", scale > 1);
    }
    function reset() { scale = 1; tx = ty = 0; apply(); }
    const two = () => { const [a, b] = [...pts.values()]; return { d: Math.hypot(a.x - b.x, a.y - b.y), cx: (a.x + b.x) / 2, cy: (a.y + b.y) / 2 }; };

    s.on(wrap, "pointerdown", (e) => {
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      try { wrap.setPointerCapture(e.pointerId); } catch { /* not capturable */ }
      moved = false;
      if (pts.size === 2) { const t = two(); start = { d: t.d, scale, cx: t.cx, cy: t.cy, tx, ty }; }
      else if (pts.size === 1) start = { x: e.clientX, y: e.clientY, tx, ty };
    });
    s.on(wrap, "pointermove", (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.set(e.pointerId, { x: e.clientX, y: e.clientY });
      if (pts.size === 2 && start && start.d) {
        const t = two();
        scale = clamp(start.scale * (t.d / start.d), 1, 6);
        tx = start.tx + (t.cx - start.cx); ty = start.ty + (t.cy - start.cy);
        moved = true;
        apply();
      } else if (pts.size === 1 && start && scale > 1) {
        const dx = e.clientX - start.x, dy = e.clientY - start.y;
        if (Math.hypot(dx, dy) > 6) moved = true;
        tx = start.tx + dx; ty = start.ty + dy;
        apply();
      }
    });
    const end = (e) => {
      if (!pts.has(e.pointerId)) return;
      pts.delete(e.pointerId);
      if (moved) block = now() + 400;
      if (pts.size === 1) { const p = [...pts.values()][0]; start = { x: p.x, y: p.y, tx, ty }; }
      if (pts.size === 0) {
        // A tap on a zoomed photo zooms back out (a tap on an unzoomed one is a normal click).
        if (!moved && e.type === "pointerup" && scale > 1) { reset(); block = now() + 400; }
        if (scale < 1.05) reset();
      }
    };
    s.on(wrap, "pointerup", end);
    s.on(wrap, "pointercancel", end);
    // A gesture is not a click on the photo; while zoomed a tap does not open it either.
    s.on(wrap, "click", (e) => {
      if (now() < block || scale > 1) { e.stopPropagation(); e.preventDefault(); }
    }, { capture: true });
    return Object.assign(() => { reset(); s.off(); }, { reset });
  }

  LOS.touch = { joystick, zoomBar, holdSwipe, swipe, pinch, HOLD, JOY };
})();
