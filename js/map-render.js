const SVG_NS = "http://www.w3.org/2000/svg";
const STATE_CLASSES = ["is-solved", "is-missed", "is-target", "is-dim"];
const MIN_ZOOM = 1;
const MAX_ZOOM = 40;
const BASE_MARKER_RADIUS = 3.5;
const DRAG_THRESHOLD_PX = 5;

function createSvgEl(tag, attrs = {}) {
  const el = document.createElementNS(SVG_NS, tag);
  for (const [k, v] of Object.entries(attrs)) {
    el.setAttribute(k, String(v));
  }
  return el;
}

function clamp(val, min, max) {
  return Math.max(min, Math.min(max, val));
}

export function createWorldMap(container, worldMap, { interactive = true, onCountryClick = null } = {}) {
  const mapW = worldMap.width;
  const mapH = worldMap.height;

  const svg = createSvgEl("svg", {
    class: interactive ? "world-map-svg is-interactive" : "world-map-svg is-mini",
    viewBox: `0 0 ${mapW} ${mapH}`,
    preserveAspectRatio: "xMidYMid meet",
    role: interactive ? "application" : "img",
    "aria-label": interactive ? "Peta dunia interaktif tanpa label" : "Peta lokasi negara",
  });

  if (!interactive) {
    svg.style.pointerEvents = "none";
  }

  // Ocean backdrop
  const ocean = createSvgEl("rect", {
    class: "map-ocean",
    x: -mapW,
    y: -mapH,
    width: mapW * 3,
    height: mapH * 3,
  });

  const otherLayer = createSvgEl("g", { class: "layer-other" });
  const landLayer = createSvgEl("g", { class: "layer-land" });
  const markerLayer = createSvgEl("g", { class: "layer-markers" });
  const ringLayer = createSvgEl("g", { class: "layer-ring" });

  for (const d of worldMap.otherLand || []) {
    otherLayer.append(
      createSvgEl("path", {
        class: "land-other",
        d,
      })
    );
  }

  const pathByCode = new Map();
  const markerByCode = new Map();
  const pulseRing = createSvgEl("circle", {
    class: "target-pulse-ring",
    cx: 0,
    cy: 0,
    r: 10,
    display: "none",
  });
  ringLayer.append(pulseRing);

  for (const [code, geom] of Object.entries(worldMap.countries)) {
    const pathEl = createSvgEl("path", {
      class: "land",
      "data-code": code,
      d: geom.d,
    });
    pathByCode.set(code, pathEl);
    landLayer.append(pathEl);

    if (geom.small) {
      const markerEl = createSvgEl("circle", {
        class: "marker",
        "data-code": code,
        cx: geom.cx,
        cy: geom.cy,
        r: BASE_MARKER_RADIUS,
      });
      markerByCode.set(code, markerEl);
      markerLayer.append(markerEl);
    }
  }

  svg.append(ocean, otherLayer, landLayer, markerLayer, ringLayer);
  container.replaceChildren(svg);

  // Current viewBox state
  let vb = { x: 0, y: 0, w: mapW, h: mapH };
  let animFrameId = null;
  let ringCode = null;
  const flashTimers = new Map();

  function getContainerAspect() {
    const rect = svg.getBoundingClientRect();
    if (rect.width > 0 && rect.height > 0) {
      return rect.width / rect.height;
    }
    return mapW / mapH;
  }

  function getZoomScale() {
    return Math.max(1, mapW / vb.w);
  }

  function updateMarkerSizes() {
    const zoom = getZoomScale();
    const r = clamp(BASE_MARKER_RADIUS / Math.sqrt(zoom), 0.75, BASE_MARKER_RADIUS * 1.15);
    for (const markerEl of markerByCode.values()) {
      markerEl.setAttribute("r", r.toFixed(2));
    }
    if (ringCode) {
      const ringR = clamp(12 / Math.sqrt(zoom), 3.5, 16);
      pulseRing.setAttribute("r", ringR.toFixed(2));
    }
  }

  function clampViewBox(next) {
    const aspect = getContainerAspect();
    const maxW = Math.max(mapW, mapH * aspect);
    const minW = mapW / MAX_ZOOM;

    let w = clamp(next.w, minW, maxW);
    let h = w / aspect;

    // Ensure at zoom 1 we comfortably cover the full map
    if (h < mapH && w >= mapW && w < mapH * aspect) {
      h = mapH;
      w = h * aspect;
    }

    const padX = Math.max(0, (w - mapW) * 0.5) + mapW * 0.1;
    const padY = Math.max(0, (h - mapH) * 0.5) + mapH * 0.1;
    const minX = -padX;
    const maxX = mapW - w + padX;
    const minY = -padY;
    const maxY = mapH - h + padY;

    const x = minX <= maxX ? clamp(next.x, minX, maxX) : (mapW - w) / 2;
    const y = minY <= maxY ? clamp(next.y, minY, maxY) : (mapH - h) / 2;

    return { x, y, w, h };
  }

  function applyViewBox(next, shouldClamp = true) {
    vb = shouldClamp ? clampViewBox(next) : next;
    svg.setAttribute(
      "viewBox",
      `${vb.x.toFixed(2)} ${vb.y.toFixed(2)} ${vb.w.toFixed(2)} ${vb.h.toFixed(2)}`
    );
    updateMarkerSizes();
  }

  function cancelAnim() {
    if (animFrameId !== null) {
      window.cancelAnimationFrame(animFrameId);
      animFrameId = null;
    }
  }

  function animateToViewBox(target, duration = 360) {
    cancelAnim();
    const clampedTarget = clampViewBox(target);
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;

    if (prefersReduced || duration <= 0) {
      applyViewBox(clampedTarget, false);
      return;
    }

    const start = { ...vb };
    const startTime = performance.now();

    function step(now) {
      const t = clamp((now - startTime) / duration, 0, 1);
      const ease = 1 - Math.pow(1 - t, 3);
      applyViewBox(
        {
          x: start.x + (clampedTarget.x - start.x) * ease,
          y: start.y + (clampedTarget.y - start.y) * ease,
          w: start.w + (clampedTarget.w - start.w) * ease,
          h: start.h + (clampedTarget.h - start.h) * ease,
        },
        false
      );
      if (t < 1) {
        animFrameId = window.requestAnimationFrame(step);
      } else {
        animFrameId = null;
      }
    }

    animFrameId = window.requestAnimationFrame(step);
  }

  function getFitViewBox() {
    const aspect = getContainerAspect();
    if (aspect >= mapW / mapH) {
      const h = mapH;
      const w = h * aspect;
      return { x: (mapW - w) / 2, y: 0, w, h };
    }
    const w = mapW;
    const h = w / aspect;
    return { x: 0, y: (mapH - h) / 2, w, h };
  }

  function zoomToBBox(bbox, { padding = 0.25, minSpan = 50, animate = true } = {}) {
    if (!bbox) return;
    const [x0, y0, x1, y1] = bbox;
    const aspect = getContainerAspect();
    let w = Math.max(x1 - x0, minSpan) * (1 + padding);
    let h = Math.max(y1 - y0, minSpan / aspect) * (1 + padding);

    if (w / h > aspect) {
      h = w / aspect;
    } else {
      w = h * aspect;
    }

    const cx = (x0 + x1) / 2;
    const cy = (y0 + y1) / 2;
    const target = { x: cx - w / 2, y: cy - h / 2, w, h };

    if (animate) animateToViewBox(target);
    else applyViewBox(target);
  }

  function zoomToCountry(code, { minSpan = 120, padding = 0.35, animate = true } = {}) {
    const geom = worldMap.countries[code];
    if (!geom) return;
    zoomToBBox(geom.bbox, { padding, minSpan, animate });
  }

  function zoomToCodes(codes, { padding = 0.16, minSpan = 80, animate = true } = {}) {
    if (!codes || codes.length === 0) {
      resetView(animate);
      return;
    }
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const code of codes) {
      const geom = worldMap.countries[code];
      if (!geom) continue;
      const [x0, y0, x1, y1] = geom.bbox;
      if (x0 < minX) minX = x0;
      if (y0 < minY) minY = y0;
      if (x1 > maxX) maxX = x1;
      if (y1 > maxY) maxY = y1;
    }

    if (!Number.isFinite(minX)) {
      resetView(animate);
      return;
    }
    zoomToBBox([minX, minY, maxX, maxY], { padding, minSpan, animate });
  }

  function resetView(animate = true) {
    const target = getFitViewBox();
    if (animate) animateToViewBox(target);
    else applyViewBox(target, false);
  }

  function zoomBy(factor, clientX = null, clientY = null) {
    cancelAnim();
    const rect = svg.getBoundingClientRect();
    let anchorX = 0.5;
    let anchorY = 0.5;
    if (clientX !== null && clientY !== null && rect.width > 0 && rect.height > 0) {
      anchorX = clamp((clientX - rect.left) / rect.width, 0, 1);
      anchorY = clamp((clientY - rect.top) / rect.height, 0, 1);
    }

    const fit = getFitViewBox();
    const nextW = clamp(vb.w / factor, mapW / MAX_ZOOM, fit.w);
    const scaleRatio = nextW / vb.w;
    const nextH = vb.h * scaleRatio;

    const svgPointX = vb.x + anchorX * vb.w;
    const svgPointY = vb.y + anchorY * vb.h;
    applyViewBox({
      x: svgPointX - anchorX * nextW,
      y: svgPointY - anchorY * nextH,
      w: nextW,
      h: nextH,
    });
  }

  function setCountryState(code, state) {
    const pathEl = pathByCode.get(code);
    const markerEl = markerByCode.get(code);
    const elements = [pathEl, markerEl].filter(Boolean);
    if (elements.length === 0) return;

    for (const el of elements) {
      el.classList.remove(...STATE_CLASSES);
      if (state) el.classList.add(`is-${state}`);
    }

    if (state === "target") {
      const geom = worldMap.countries[code];
      if (geom) {
        ringCode = code;
        pulseRing.setAttribute("cx", String(geom.cx));
        pulseRing.setAttribute("cy", String(geom.cy));
        pulseRing.setAttribute("display", "inline");
        updateMarkerSizes();
      }
    } else if (ringCode === code) {
      ringCode = null;
      pulseRing.setAttribute("display", "none");
    }
  }

  function clearStates() {
    for (const pathEl of pathByCode.values()) {
      pathEl.classList.remove(...STATE_CLASSES, "flash-wrong", "flash-correct");
    }
    for (const markerEl of markerByCode.values()) {
      markerEl.classList.remove(...STATE_CLASSES, "flash-wrong", "flash-correct");
    }
    ringCode = null;
    pulseRing.setAttribute("display", "none");
  }

  function flash(code, kind = "correct", durationMs = 700) {
    const cls = kind === "wrong" ? "flash-wrong" : "flash-correct";
    const elements = [pathByCode.get(code), markerByCode.get(code)].filter(Boolean);
    if (elements.length === 0) return;

    if (flashTimers.has(code)) {
      window.clearTimeout(flashTimers.get(code));
    }

    for (const el of elements) {
      el.classList.remove("flash-wrong", "flash-correct");
      void el.getBoundingClientRect();
      el.classList.add(cls);
    }

    const timer = window.setTimeout(() => {
      for (const el of elements) {
        el.classList.remove("flash-wrong", "flash-correct");
      }
      flashTimers.delete(code);
    }, durationMs);
    flashTimers.set(code, timer);
  }

  // Pointer & wheel interaction
  const activePointers = new Map();
  let dragStart = null;
  let hasDragged = false;
  let lastPinchDist = null;
  let resizeObserver = null;

  function clientToDeltaSvg(dxPx, dyPx) {
    const rect = svg.getBoundingClientRect();
    if (rect.width === 0 || rect.height === 0) return [0, 0];
    return [(dxPx / rect.width) * vb.w, (dyPx / rect.height) * vb.h];
  }

  function onWheel(event) {
    event.preventDefault();
    const factor = event.deltaY < 0 ? 1.22 : 1 / 1.22;
    zoomBy(factor, event.clientX, event.clientY);
  }

  function onPointerDown(event) {
    if (event.button !== 0 && event.pointerType === "mouse") return;
    cancelAnim();
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (activePointers.size === 1) {
      dragStart = {
        x: event.clientX,
        y: event.clientY,
        vbX: vb.x,
        vbY: vb.y,
        target: event.target,
      };
      hasDragged = false;
      lastPinchDist = null;
    } else if (activePointers.size === 2) {
      const [p1, p2] = [...activePointers.values()];
      lastPinchDist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      hasDragged = true;
    }

    try {
      svg.setPointerCapture(event.pointerId);
    } catch {
      // Ignore synthetic events without capture support
    }
  }

  function onPointerMove(event) {
    if (!activePointers.has(event.pointerId)) return;
    activePointers.set(event.pointerId, { x: event.clientX, y: event.clientY });

    if (activePointers.size === 2) {
      const [p1, p2] = [...activePointers.values()];
      const dist = Math.hypot(p2.x - p1.x, p2.y - p1.y);
      if (lastPinchDist && dist > 0) {
        const midX = (p1.x + p2.x) / 2;
        const midY = (p1.y + p2.y) / 2;
        zoomBy(dist / lastPinchDist, midX, midY);
      }
      lastPinchDist = dist;
      return;
    }

    if (activePointers.size === 1 && dragStart) {
      const dxPx = event.clientX - dragStart.x;
      const dyPx = event.clientY - dragStart.y;
      if (!hasDragged && Math.hypot(dxPx, dyPx) > DRAG_THRESHOLD_PX) {
        hasDragged = true;
      }
      if (hasDragged) {
        const [dx, dy] = clientToDeltaSvg(dxPx, dyPx);
        applyViewBox({
          x: dragStart.vbX - dx,
          y: dragStart.vbY - dy,
          w: vb.w,
          h: vb.h,
        });
      }
    }
  }

  function onPointerUp(event) {
    const wasSingle = activePointers.size === 1 && dragStart;
    activePointers.delete(event.pointerId);

    try {
      if (svg.hasPointerCapture(event.pointerId)) {
        svg.releasePointerCapture(event.pointerId);
      }
    } catch {
      // Ignore
    }

    if (wasSingle && !hasDragged && onCountryClick) {
      const hit = dragStart.target?.closest?.("[data-code]");
      const code = hit ? hit.getAttribute("data-code") : null;
      onCountryClick(code);
    }

    if (activePointers.size === 0) {
      dragStart = null;
      hasDragged = false;
      lastPinchDist = null;
    } else if (activePointers.size === 1) {
      const [remaining] = [...activePointers.values()];
      dragStart = { x: remaining.x, y: remaining.y, vbX: vb.x, vbY: vb.y, target: null };
      lastPinchDist = null;
      hasDragged = true;
    }
  }

  if (interactive) {
    svg.addEventListener("wheel", onWheel, { passive: false });
    svg.addEventListener("pointerdown", onPointerDown);
    svg.addEventListener("pointermove", onPointerMove);
    svg.addEventListener("pointerup", onPointerUp);
    svg.addEventListener("pointercancel", onPointerUp);

    if (typeof ResizeObserver !== "undefined") {
      resizeObserver = new ResizeObserver(() => {
        applyViewBox(vb, true);
      });
      resizeObserver.observe(container);
    }
  }

  applyViewBox(getFitViewBox(), false);

  function destroy() {
    cancelAnim();
    for (const timer of flashTimers.values()) {
      window.clearTimeout(timer);
    }
    flashTimers.clear();
    if (resizeObserver) {
      resizeObserver.disconnect();
      resizeObserver = null;
    }
    if (interactive) {
      svg.removeEventListener("wheel", onWheel);
      svg.removeEventListener("pointerdown", onPointerDown);
      svg.removeEventListener("pointermove", onPointerMove);
      svg.removeEventListener("pointerup", onPointerUp);
      svg.removeEventListener("pointercancel", onPointerUp);
    }
    svg.remove();
  }

  return {
    setCountryState,
    flash,
    clearStates,
    zoomToBBox,
    zoomToCountry,
    zoomToCodes,
    resetView,
    zoomBy,
    getElement: () => svg,
    destroy,
  };
}
