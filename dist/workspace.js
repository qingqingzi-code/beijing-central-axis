"use strict";

(() => {
  const main = document.getElementById("workspace-main");
  const tabs = Array.from(document.querySelectorAll(".workspace-tab"));
  const panels = new Map(tabs.map((tab) => [tab.hash.slice(1), document.querySelector(tab.hash)]));
  const defaultView = tabs[0].hash.slice(1);
  let current = null;
  let ignoreClickUntil = 0;

  function show(view, options = {}) {
    if (!panels.has(view)) return;
    const next = panels.get(view);
    const changed = view !== current;
    current = view;
    for (const [id, panel] of panels) panel.hidden = id !== view;
    for (const tab of tabs) {
      if (tab.hash === "#" + view) tab.setAttribute("aria-current", "page");
      else tab.removeAttribute("aria-current");
    }
    if (options.updateUrl && location.hash !== "#" + view) {
      history.pushState(null, "", "#" + view);
    }
    if (changed || options.start) main.scrollTop = 0;
    if (options.focus && changed) {
      const heading = next.querySelector("h2");
      heading.setAttribute("tabindex", "-1");
      heading.focus({ preventScroll: true });
    }
    const terrainEntry = view === "terrain" && options.userEntry;
    if (view === "terrain" && (changed || terrainEntry)) {
      next.dataset.entry = terrainEntry ? "click" : "navigation";
    }
    if (changed || terrainEntry) document.dispatchEvent(new CustomEvent("axis:view-shown", { detail: view }));
  }

  function restore() {
    const legacy = { "field-notes": "map-section", history: "overview" };
    const hash = location.hash.slice(1);
    const requested = legacy[hash] ?? hash;
    show(panels.has(requested) ? requested : defaultView);
  }
  window.addEventListener("popstate", restore);
  window.addEventListener("hashchange", restore);

  document.addEventListener("click", (event) => {
    const anchor = event.target.closest('a[href^="#"]');
    if (!anchor || !panels.has(anchor.hash.slice(1)) || event.defaultPrevented ||
        event.button !== 0 || event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;
    event.preventDefault();
    show(anchor.hash.slice(1), { updateUrl: true, focus: !anchor.classList.contains("workspace-tab"), userEntry: true });
  });

  document.addEventListener("axis:view", ({ detail }) => {
    show(detail, { updateUrl: true, focus: true, start: true });
  });

  const views = [...panels.keys()];
  const board = "[data-content-panel]";
  const swipeBlocked = ".leaflet-container, canvas, input, select, textarea, [data-keep-view]";
  const clickBlocked = swipeBlocked + ", " + board + ", a, button, summary, label, [role=button]";
  const threshold = 64;
  let touchStart = null;
  let wheelGesture = null;

  function step(direction) {
    const view = views[views.indexOf(current) + direction];
    if (!view) return false;
    show(view, { updateUrl: true, focus: true });
    return true;
  }

  function canReadFurther(target, direction) {
    if (!target.closest(board)) return false;
    for (let node = target; node && main.contains(node); node = node.parentElement) {
      const scrollable = node === main || /^(auto|scroll)$/.test(getComputedStyle(node).overflowY);
      if (!scrollable || node.scrollHeight - node.clientHeight < 3) continue;
      if (direction > 0 && node.scrollHeight - node.clientHeight - node.scrollTop > 3) return true;
      if (direction < 0 && node.scrollTop > 3) return true;
    }
    return false;
  }

  document.addEventListener("click", (event) => {
    if (event.defaultPrevented || event.button !== 0 || event.metaKey || event.ctrlKey || event.altKey ||
        event.shiftKey || performance.now() < ignoreClickUntil || document.querySelector("dialog[open]") ||
        !event.target.closest(".workspace-main, .workspace-header") ||
        event.target.closest(clickBlocked) ||
        window.getSelection()?.type === "Range") return;
    step(1);
  });

  main.addEventListener("touchstart", (event) => {
    if (event.touches.length !== 1 || event.target.closest(swipeBlocked)) {
      touchStart = null;
      return;
    }
    const touch = event.touches[0];
    touchStart = {
      x: touch.clientX, y: touch.clientY,
      downReads: canReadFurther(event.target, 1), upReads: canReadFurther(event.target, -1)
    };
  }, { passive: true });
  main.addEventListener("touchcancel", () => { touchStart = null; }, { passive: true });
  main.addEventListener("touchend", (event) => {
    if (!touchStart || event.touches.length) return;
    const start = touchStart;
    touchStart = null;
    const touch = event.changedTouches[0];
    const dx = start.x - touch.clientX;
    const dy = start.y - touch.clientY;
    if (Math.abs(dy) < threshold || Math.abs(dy) <= Math.abs(dx) * 1.45) return;
    if (dy > 0 ? start.downReads : start.upReads) return;
    if (step(Math.sign(dy))) ignoreClickUntil = performance.now() + 350;
  }, { passive: true });

  main.addEventListener("wheel", (event) => {
    if (event.ctrlKey || event.target.closest(swipeBlocked) ||
        Math.abs(event.deltaY) <= Math.abs(event.deltaX)) return;
    const now = performance.now();
    const direction = Math.sign(event.deltaY);
    if (!wheelGesture || now - wheelGesture.time > 245 || wheelGesture.direction !== direction) {
      wheelGesture = { direction, time: now, total: 0, reading: canReadFurther(event.target, direction), turned: false };
    }
    wheelGesture.time = now;
    if (wheelGesture.reading) return;
    if (event.cancelable) event.preventDefault();
    if (wheelGesture.turned) return;
    const scale = event.deltaMode === 1 ? 16 : event.deltaMode === 2 ? main.clientHeight : 1;
    wheelGesture.total += Math.abs(event.deltaY * scale);
    if (wheelGesture.total >= threshold) wheelGesture.turned = step(direction);
  }, { passive: false });


  restore();
})();




