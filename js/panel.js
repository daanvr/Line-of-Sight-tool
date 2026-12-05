/* Line of Sight tool — panel: the map settings, built from LOS.settings and
   kept in sync with the map through mapView.

   Four independent sections, each its own element, so a design can put them
   where they belong (Classic: popovers on the map buttons; Modern: the
   Layers popover; Codex: the Map tab):

     LOS.panel.sections.basemap    basemap + 3D terrain
     LOS.panel.sections.layers     layer visibility, with colours / sizes /
                                   opacity folded away under "Appearance"
     LOS.panel.sections.filters    line-of-sight length, has / none, facing
     LOS.panel.sections.selection  "map follows the selected photo"

   They are built once (ids stay stable) and parked in #pool until a design
   moves them. */
(function () {
  "use strict";
  const LOS = (window.LOS = window.LOS || {});

  const sections = {};

  function filtersHtml() {
    const F = LOS.settings.filters;
    const LEN_MAX = LOS.config.LEN_MAX;
    const losBtn = (v, label) =>
      `<button data-los="${v}"${F.los === v ? ' class="on"' : ""}>${label}</button>`;
    return '<div class="lbl">Filters</div>' +
      `<div class="frow"><span class="k">Length ≥</span><input type="range" id="f-minlen" min="0" max="${LEN_MAX}" step="10" value="${F.minLen}"><span class="v" id="f-minlen-v">${Math.round(F.minLen)} m</span></div>` +
      `<div class="frow"><span class="k">Length ≤</span><input type="range" id="f-maxlen" min="0" max="${LEN_MAX}" step="10" value="${F.maxLen}"><span class="v" id="f-maxlen-v">${F.maxLen >= LEN_MAX ? "∞" : `${Math.round(F.maxLen)} m`}</span></div>` +
      `<div class="row"><span class="k">Sight</span><div class="seg" id="los-seg">` +
        losBtn("all", "Any") + losBtn("los", "Has") + losBtn("nolos", "None") +
      "</div></div>" +
      `<div class="frow"><span class="k">Facing ≥</span><input type="range" id="f-bmin" min="0" max="360" step="5" value="${F.bearMin}"><span class="v" id="f-bmin-v">${Math.round(F.bearMin)}°</span></div>` +
      `<div class="frow"><span class="k">Facing ≤</span><input type="range" id="f-bmax" min="0" max="360" step="5" value="${F.bearMax}"><span class="v" id="f-bmax-v">${Math.round(F.bearMax)}°</span></div>` +
      `<div class="readout" id="f-bnote">${F.bearMin > F.bearMax ? "wraps through North (0°)" : ""}</div>` +
      '<div class="row"><button type="button" class="linkbtn" id="f-reset">Reset filters</button></div>';
  }

  const LAYER_DEFS = [
    { id: "cones",   name: "Direction cone", swatch: "cone", min: 8, max: 60, prop: "pxSize" },
    { id: "lines",   name: "Line of sight",  swatch: "los",  min: 1, max: 8,  prop: "width" },
    { id: "objects", name: "Subject",        swatch: "obj",  min: 2, max: 12, prop: "size" },
    { id: "cameras", name: "Camera",         swatch: "cam",  min: 2, max: 14, prop: "size" },
  ];

  function layersHtml() {
    const layers = LOS.settings.layers;
    // What you switch often (visibility) on top; what you set once
    // (colour, size, opacity) folded away.
    let html = '<div class="lbl">Layers</div>';
    for (const L of LAYER_DEFS) {
      const c = layers[L.id];
      html += `<label class="row"><input type="checkbox" data-layer="${L.id}" data-prop="visible"${c.visible ? " checked" : ""}>` +
        `<span class="swatch ${L.swatch}"></span><span class="name">${L.name}</span></label>`;
    }
    html += '<details class="adv"><summary>Appearance: colours, sizes, opacity</summary>';
    for (const L of LAYER_DEFS) {
      const c = layers[L.id];
      html +=
        `<div class="row"><span class="swatch ${L.swatch}"></span><span class="name">${L.name}</span>` +
          `<input type="color" data-layer="${L.id}" data-prop="color" value="${c.color}" title="Colour">` +
          `<input type="range" class="mini" data-layer="${L.id}" data-prop="${L.prop}" min="${L.min}" max="${L.max}" step="1" value="${c[L.prop]}" title="Size"></div>` +
        `<div class="row sub2"><span class="k2">opacity</span>` +
          `<input type="range" data-layer="${L.id}" data-prop="opacity" min="0" max="1" step="0.05" value="${c.opacity}"></div>`;
      if (L.id === "cones") {
        html += `<label class="row sub2"><input type="checkbox" data-layer="cones" data-prop="ramp"${c.ramp ? " checked" : ""}>` +
          '<span class="name">Distance colour ramp</span></label>';
      }
    }
    return html + "</details>";
  }

  function basemapHtml() {
    const tiles = LOS.config.BASEMAPS
      .map((b) => `<button type="button" class="bm bm-${b.id.replace(/-v\d+$/, "")}${b.id === LOS.settings.basemap ? " on" : ""}" data-basemap="${b.id}">${b.name.replace(/ \(.*\)/, "")}</button>`)
      .join("");
    return '<div class="lbl">Basemap</div>' +
      `<div class="bmgrid" id="basemap-sel">${tiles}</div>` +
      `<label class="row"><input type="checkbox" id="terrain-toggle"${LOS.settings.terrain ? " checked" : ""}><span class="name">3D terrain</span></label>`;
  }

  function selectionHtml() {
    return '<div class="lbl">Selected photo</div>' +
      '<label class="row" title="When you select a photo that is out of view, the map flies to it. Press F any time to fly there once.">' +
        '<input type="checkbox" data-pref="follow"><span class="name">Map follows the selected photo</span></label>' +
      '<div class="readout" style="padding-left:22px">F flies to the selected photo once</div>';
  }

  function section(name, html) {
    const el = document.createElement("div");
    el.className = "sect";
    el.setAttribute("data-sect", name);
    el.innerHTML = html;
    sections[name] = el;
    document.getElementById("pool").appendChild(el);
    return el;
  }

  function build() {
    const V = LOS.mapView;
    const F = LOS.settings.filters;
    const saveDebounced = LOS.persist.saveDebounced;

    // ---- Layers: visibility / colour / size / opacity / ramp (delegated) ----
    const $layers = section("layers", layersHtml());
    function onLayerControl(e) {
      const el = e.target;
      if (!el || !el.getAttribute) return;
      const layer = el.getAttribute("data-layer");
      if (!layer) return;
      const prop = el.getAttribute("data-prop");
      let val;
      if (el.type === "checkbox") val = el.checked;
      else if (el.type === "range") val = parseFloat(el.value);
      else val = el.value;
      LOS.settings.layers[layer][prop] = val;
      V.applyLayerStyle(layer);
      if (layer === "cones" && (prop === "pxSize" || prop === "ramp")) V.rebuildConesDebounced();
      saveDebounced();
    }
    $layers.addEventListener("input", onLayerControl);
    $layers.addEventListener("change", onLayerControl);

    // ---- Filters -------------------------------------------------------------
    const $filters = section("filters", filtersHtml());
    const q = (id) => $filters.querySelector(`#${id}`);
    const minS = q("f-minlen"), maxS = q("f-maxlen"), minV = q("f-minlen-v"), maxV = q("f-maxlen-v");
    const bminS = q("f-bmin"), bmaxS = q("f-bmax"), bminV = q("f-bmin-v"), bmaxV = q("f-bmax-v");
    const bnote = q("f-bnote"), seg = q("los-seg");
    function showFilters() {
      minS.value = F.minLen; maxS.value = F.maxLen; bminS.value = F.bearMin; bmaxS.value = F.bearMax;
      minV.textContent = `${Math.round(F.minLen)} m`;
      maxV.textContent = F.maxLen >= LOS.config.LEN_MAX ? "∞" : `${Math.round(F.maxLen)} m`;
      bminV.textContent = `${Math.round(F.bearMin)}°`;
      bmaxV.textContent = `${Math.round(F.bearMax)}°`;
      bnote.textContent = F.bearMin > F.bearMax ? "wraps through North (0°)" : "";
      seg.querySelectorAll("button").forEach((x) => x.classList.toggle("on", x.getAttribute("data-los") === F.los));
      LOS.bus.emit("filters:changed", filtersActive());
    }
    function onRange() {
      F.minLen = parseFloat(minS.value);
      F.maxLen = parseFloat(maxS.value);
      F.bearMin = parseFloat(bminS.value);
      F.bearMax = parseFloat(bmaxS.value);
      showFilters();
      V.applyFilters();
      saveDebounced();
    }
    [minS, maxS, bminS, bmaxS].forEach((el) => el.addEventListener("input", onRange));
    seg.addEventListener("click", (e) => {
      const b = e.target.closest("button");
      if (!b) return;
      F.los = b.getAttribute("data-los");
      showFilters();
      V.applyFilters();
      saveDebounced();
    });
    q("f-reset").addEventListener("click", () => {
      Object.assign(F, { minLen: 0, maxLen: LOS.config.LEN_MAX, los: "all", bearMin: 0, bearMax: 360 });
      showFilters();
      V.applyFilters();
      saveDebounced();
    });

    // ---- Basemap + terrain -----------------------------------------------------
    const $base = section("basemap", basemapHtml());
    $base.querySelector("#basemap-sel").addEventListener("click", (e) => {
      const b = e.target.closest("button[data-basemap]");
      if (!b) return;
      V.switchBasemap(b.getAttribute("data-basemap"));
      $base.querySelectorAll("button[data-basemap]").forEach((x) => x.classList.toggle("on", x === b));
      saveDebounced();
    });
    $base.querySelector("#terrain-toggle").addEventListener("change", (e) => {
      LOS.settings.terrain = e.target.checked;
      V.applyTerrain();
      saveDebounced();
    });

    // ---- Selected photo (the checkbox is a data-pref control: js/ui.js) --------
    section("selection", selectionHtml());
    showFilters();
  }

  /** Is any map filter narrowing what is shown? (designs badge their button) */
  function filtersActive() {
    const F = LOS.settings.filters;
    return F.minLen > 0 || F.maxLen < LOS.config.LEN_MAX || F.los !== "all" || F.bearMin > 0 || F.bearMax < 360;
  }

  LOS.panel = { build, sections, filtersActive, setCollapsed() { /* 1.5.0 API, no longer needed */ } };
})();
