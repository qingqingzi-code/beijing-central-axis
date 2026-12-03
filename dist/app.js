"use strict";

const byId = (id) => document.getElementById(id);
const compact = window.matchMedia("(max-width:680px)");
const at = ([longitude, latitude]) => L.latLng(latitude, longitude);
const toPin = (point) => at(point.coordinates);
const sourceUrl = "https://www.openstreetmap.org/copyright";

function element(tag, className, label) {
  const node = document.createElement(tag);
  if (className) node.className = className;
  if (label != null) node.textContent = label;
  return node;
}

function button(label, callback, className) {
  const result = element("button", className, label);
  result.type = "button";
  result.addEventListener("click", callback);
  return result;
}

function link(label, url) {
  const node = element("a", "official", label);
  node.href = url;
  node.target = "_blank";
  node.rel = "noopener";
  return node;
}

function makeLegendLine(label, color, shape) {
  const row = element("div", "legend-line");
  const swatch = element("span", "dot-key");
  swatch.style.setProperty("--dot", color);
  swatch.dataset.shape = shape;
  row.append(swatch, document.createTextNode(label));
  return row;
}

async function load(path) {
  const response = await fetch(path);
  if (!response.ok) throw Error("无法加载 " + path + " (" + response.status + ")");
  return response.json();
}

function createCityMap(container, basemap, axis, options = {}) {
  const mapExtent = L.latLngBounds([[39.851, 116.323], [39.963, 116.462]]);
  const map = L.map(container, {
    minZoom: 12.7, maxZoom: 18, zoomSnap: 0.05, zoomDelta: 0.85,
    maxBounds: mapExtent.pad(0.18), maxBoundsViscosity: 0.82,
    scrollWheelZoom: false, preferCanvas: true, zoomAnimation: true,
    ...options
  });
  map.setView([39.905, 116.39], 13.5);
  map.attributionControl.setPrefix(false);
  map.attributionControl.addAttribution('<a href="' + sourceUrl + '">© OpenStreetMap 贡献者</a>');
  L.control.scale({ imperial: false, maxWidth: 100 }).addTo(map);

  const visual = {
    green: { stroke: false, fillColor: "#c7d0aa", fillOpacity: 0.63 },
    water: { color: "#9cbdc2", weight: 0.75, fillColor: "#a9c7cc", fillOpacity: 0.82 },
    stream: { color: "#9cbec6", weight: 1.4, opacity: 0.84 },
    minor: { color: "#c9bea9", weight: 0.75, opacity: 0.48 },
    street: { color: "#fffaf0", weight: 1.65, opacity: 0.94 },
    major: { color: "#d0b68d", weight: 2.3, opacity: 0.77 }
  };
  const order = Object.keys(visual);
  const contextFeatures = basemap.features.slice().sort((a, b) =>
    order.indexOf(a.properties.kind) - order.indexOf(b.properties.kind)
  );
  L.geoJSON(contextFeatures, {
    style: (feature) => visual[feature.properties.kind],
    interactive: false,
    smoothFactor: 1.35
  }).addTo(map);

  if (axis.length > 1) {
    L.polyline(axis, { color: "#fff9ed", weight: 7, opacity: 0.89, interactive: false }).addTo(map);
    L.polyline(axis, { color: "#963b2f", weight: 2.7, dashArray: "6 6", opacity: 0.96, interactive: false }).addTo(map);
  }
  return map;
}

function spreadMarkers(map, locatedMarkers, guide) {
  guide.clearLayers();
  const occupied = [];
  const choices = [[0,0],[32,0],[-32,0],[0,32],[0,-32],[32,25],[-32,25],[32,-25],[-32,-25],[63,0],[-63,0],[62,30],[-62,30]];
  for (const [marker, actual] of locatedMarkers) {
    const pixel = map.latLngToLayerPoint(actual);
    const nearest = choices.map(([x,y]) => pixel.add([x,y])).find((candidate) =>
      occupied.every((prior) => candidate.distanceTo(prior) >= 29)) || pixel;
    const shifted = map.layerPointToLatLng(nearest);
    occupied.push(nearest);
    marker.setLatLng(shifted);
    if (!pixel.equals(nearest)) {
      L.polyline([actual, shifted], { color: "#695344", weight: 1.3, interactive: false }).addTo(guide);
      L.circleMarker(actual, { radius: 3.5, color: "#faf5e9", weight: 1, fillColor: "#695344", fillOpacity: 1, interactive: false }).addTo(guide);
    }
  }
}

function bindPointClick(marker, select) {
  let lastTouch = -Infinity;
  marker.on("click", () => {
    if (performance.now() - lastTouch > 450) select();
  });
  marker.on("add", () => {
    const node = marker.getElement();
    let rest = null;
    node.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "touch") rest = { id: event.pointerId, x: event.clientX, y: event.clientY };
    });
    node.addEventListener("pointercancel", () => { rest = null; });
    node.addEventListener("pointerup", (event) => {
      if (!rest || rest.id !== event.pointerId) return;
      const distance = Math.hypot(event.clientX - rest.x, event.clientY - rest.y);
      rest = null;
      if (distance <= 10) {
        lastTouch = performance.now();
        select();
      }
    });
  });
}


function initChangeMap(stages, basemap, axisOrder, pointsById, groups) {
  const panel = byId("axis-change");
  const controls = byId("change-dates");
  const detail = byId("change-detail");
  const legend = byId("change-legend");
  const coordinates = axisOrder.map((id) => toPin(pointsById.get(id)));
  const southernGate = axisOrder.indexOf(11);
  const northernLine = coordinates.slice(0, southernGate + 1);
  const addedLine = coordinates.slice(southernGate);
  const colors = { reference: "#766e65", axis: "#8c3027", extension: "#1c635a" };
  let map;
  let drawn;
  let current = 0;

  function lineRow(label, tone) {
    const row = element("div", "change-legend-row");
    const swatch = element("span", "change-line " + tone);
    swatch.style.setProperty("--stroke", colors[tone]);
    row.append(swatch, document.createTextNode(label));
    return row;
  }

  function draw(index) {
    const stage = stages[index];
    current = index;
    panel.dataset.stage = stage.year;
    for (const [i, control] of Array.from(controls.children).entries()) {
      control.setAttribute("aria-pressed", String(i === index));
    }
    detail.replaceChildren(
      element("p", "eyebrow red", stage.tab),
      element("h3", "", stage.title),
      element("p", "change-extent", stage.extent),
      element("p", "", stage.body),
      link(stage.sourceLabel, stage.source)
    );
    legend.replaceChildren(lineRow(stage.year === "1553" ? "原内城轴线" : "该阶段的轴线范围", "axis"));
    if (stage.year === "1420") legend.append(lineRow("现状全轴参照", "reference"));
    if (stage.year === "1553") legend.append(lineRow("向南延伸段", "extension"));
    if (stage.year === "2024") legend.append(element("div", "change-legend-row", "圆点 · 遗产代表位置"));

    if (!map) return;
    drawn.clearLayers();
    const stroke = (points, color, dashArray) => {
      L.polyline(points, { color: "#fff6e8", weight: 7, interactive: false }).addTo(drawn);
      L.polyline(points, { color, weight: 4, dashArray, interactive: false }).addTo(drawn);
    };
    stroke(stage.year === "2024" ? coordinates : northernLine, colors.axis);
    if (stage.year === "1420") stroke(addedLine, colors.reference, "5 7");
    if (stage.year === "1553") stroke(addedLine, colors.extension);
    for (const id of stage.points) {
      const point = pointsById.get(id);
      const named = stage.labels.includes(id);
      const end = stage.end === id;
      const dot = L.circleMarker(toPin(point), {
        radius: end ? 7 : named ? 5.5 : 4.5, color: "#fff9f0", weight: 1.5,
        fillColor: end && stage.year === "1553" ? colors.extension : groups[point.group].color,
        fillOpacity: 1
      }).addTo(drawn);
      if (named) {
        const label = id === 1 && stage.year !== "2024" ? "钟鼓楼一带" : point.name;
        dot.bindTooltip(label, { permanent: true, direction: "right", offset: [8, 0], className: "change-label" });
      }
      dot.bindPopup(point.name);
    }
  }

  function show() {
    if (!map) {
      map = createCityMap("change-map", basemap, []);
      drawn = L.layerGroup().addTo(map);
      map.fitBounds(L.latLngBounds(coordinates), { padding: [60, 35], maxZoom: 15, animate: false });
      draw(current);
    } else {
      map.invalidateSize({ animate: false, pan: false });
    }
  }

  stages.forEach((stage, index) => controls.append(button(stage.tab, () => draw(index))));
  draw(0);
  document.addEventListener("axis:view-shown", ({ detail }) => {
    if (detail === "axis-change") show();
  });
  if (!panel.hidden) show();
}


function routeExplorer(heritage, tours, pointsById, openMap, photos) {
  const { regions } = heritage;
  const list = byId("route-overview");
  const result = byId("route-result");
  const main = byId("workspace-main");
  const title = byId("route-result-title");
  const stopPanel = byId("route-stop-detail");
  const stopList = byId("route-result-stops");
  const chipList = byId("route-chips");
  const closeButton = byId("route-close");
  const chips = new Map();
  const pins = new Map();
  const stopButtons = new Map();
  let map;
  let layer;
  let routeGuides;
  let opener;
  let savedScroll;

  function select(id) {
    const point = pointsById.get(id);
    for (const [pointId, pin] of pins) {
      pin.getElement().classList.toggle("route-pin-active", pointId === id);
      pin.getElement().setAttribute("aria-pressed", String(pointId === id));
    }
    for (const [pointId, control] of stopButtons) control.setAttribute("aria-pressed", String(pointId === id));
    stopPanel.replaceChildren(element("h4", "", point.name));
    const photo = photos.get(id);
    if (photo) stopPanel.append(photoFigure(photo, point.name, "route-stop-photo"));
    stopPanel.append(
      element("p", "", point.story),
      element("p", "visit-note", point.tip),
      link(point.linkLabel, point.link)
    );
    const pin = pins.get(id);
    if (pin && !map.getBounds().contains(pin.getLatLng())) map.panTo(pin.getLatLng(), { animate: false });
  }

  function layoutPins() {
    spreadMarkers(map, [...pins].map(([id, pin]) => [pin, toPin(pointsById.get(id))]), routeGuides);
  }

  function open(regionId, id, trigger) {
    const region = regions.find((item) => item.id === regionId);
    if (!region) return;
    const itinerary = tours[regionId];
    const steps = itinerary?.steps ?? region.stops;
    if (result.hidden) {
      opener = trigger;
      savedScroll = main.scrollTop;
    }
    list.hidden = true;
    result.hidden = false;
    title.textContent = region.title;
    byId("route-result-summary").textContent = region.time + " · " + region.sequence;
    for (const [key, chip] of chips) chip.setAttribute("aria-pressed", String(key === regionId));
    if (!map) {
      map = openMap("route-map");
      routeGuides = L.layerGroup().addTo(map);
      layer = L.layerGroup().addTo(map);
      map.on("zoomend moveend", layoutPins);
    }
    pins.clear();
    stopButtons.clear();
    layer.clearLayers();
    stopList.replaceChildren();
    steps.forEach((pointId, index) => {
      const point = pointsById.get(pointId);
      const pin = L.marker(toPin(point), {
        title: point.name, autoPanOnFocus: false,
        icon: L.divIcon({ className: "route-pin", html: String(index + 1), iconSize: [29, 29], iconAnchor: [14, 14] })
      });
      bindPointClick(pin, () => select(pointId));
      pin.addTo(layer);
      pins.set(pointId, pin);
      const control = button(String(index + 1) + " " + point.name, () => select(pointId));
      stopButtons.set(pointId, control);
      stopList.append(control);
    });
    result.dataset.region = regionId;
    map.invalidateSize({ pan: false, animate: false });
    map.fitBounds(steps.map((pointId) => toPin(pointsById.get(pointId))), { padding: [52, 55], maxZoom: 16, animate: false });
    layoutPins();
    select(steps.includes(id) ? id : steps[0]);
    main.scrollTop = 0;
    title.focus({ preventScroll: true });
  }

  function close() {
    if (result.hidden) return;
    result.hidden = true;
    list.hidden = false;
    main.scrollTop = savedScroll;
    opener?.focus({ preventScroll: true });
  }

  for (const region of regions) {
    const chip = button(region.label, () => open(region.id));
    chipList.append(chip);
    chips.set(region.id, chip);
  }
  closeButton.addEventListener("click", close);
  result.addEventListener("keydown", (event) => { if (event.key === "Escape") close(); });
  document.addEventListener("axis:view-shown", ({ detail }) => {
    if (detail === "routes" && !result.hidden) map?.invalidateSize({ pan: false, animate: false });
  });
  return open;
}

function photoFigure(photo, title, className) {
  const figure = element("figure", className);
  const img = element("img");
  img.src = "./assets/" + (photo.preview ?? photo.thumb);
  img.alt = photo.subject ?? photo.title ?? title;
  const caption = element("figcaption", "", photo.subject ?? title);
  const attribution = [photo.year, photo.credit, photo.licenseLabel].filter(Boolean).join(" · ");
  caption.append(link(attribution, photo.source));
  figure.append(img, caption);
  return figure;
}

function sitePhotoViewer(archive, photos, pointsById) {
  const dialog = byId("site-photo-dialog");
  const img = byId("site-photo-image");
  const zoom = byId("site-photo-zoom");
  const imageButton = byId("site-photo-image-button");
  const choices = byId("site-photo-choices");
  let returnTo = null;

  function setZoom(expanded) {
    dialog.classList.toggle("photo-zoomed", expanded);
    zoom.textContent = expanded ? "还原大小" : "放大照片";
    zoom.setAttribute("aria-pressed", String(expanded));
    imageButton.setAttribute("aria-label", zoom.textContent);
  }
  const toggleZoom = () => setZoom(!dialog.classList.contains("photo-zoomed"));
  imageButton.addEventListener("click", toggleZoom);
  zoom.addEventListener("click", toggleZoom);
  byId("site-photo-close").addEventListener("click", () => dialog.close());
  dialog.addEventListener("close", () => {
    if (returnTo?.isConnected) returnTo.focus({ preventScroll: true });
  });

  function render(point, photo) {
    img.src = "./assets/" + (photo.asset ?? photo.preview ?? photo.thumb);
    img.alt = photo.title ?? photo.subject ?? point.name;
    byId("site-photo-kicker").textContent = point.name + " · " + photo.year;
    byId("site-photo-title").textContent = img.alt;
    const caption = byId("site-photo-credit");
    caption.replaceChildren(link([photo.credit, photo.licenseLabel].filter(Boolean).join(" · ") + " · 照片原页", photo.source));
    byId("site-photo-copy").replaceChildren(
      element("h3", "", "现场看什么"),
      element("p", "", photo.story ?? point.story),
      element("h3", "", "游览提示"),
      element("p", "", point.tip)
    );
    setZoom(false);
  }

  return (id, trigger) => {
    const primary = photos.get(id);
    if (!primary) return;
    const point = pointsById.get(id);
    const alternatives = archive.filter((photo) => photo.point === id);
    returnTo = trigger;
    choices.replaceChildren();
    choices.hidden = alternatives.length < 2;
    for (const item of alternatives) {
      const control = button(item.year + " · " + item.title, () => {
        render(point, item);
        for (const other of choices.children) other.setAttribute("aria-pressed", String(other === control));
      });
      control.setAttribute("aria-pressed", String(item === primary));
      choices.append(control);
    }
    render(point, primary);
    if (!dialog.open) dialog.showModal();
  };
}


function start(heritage, basemap, experience, previews, stages) {
  const { groups, points, regions, relationships, axisOrder } = heritage;
  const pointsById = new Map(points.map((point) => [point.id, point]));
  const overview = { id: "all", label: "全线", title: "北京中轴线" };
  const state = { region: "all", group: "all", selected: null, pairing: null };
  const markers = new Map();
  const licenseNames = { "by-sa": "CC BY-SA 4.0", by: "CC BY 4.0", "public-domain": "公有领域" };
  const archive = experience.photos.map((photo) => ({ ...photo, licenseLabel: licenseNames[photo.license] }));
  const photos = new Map();
  for (const photo of archive) if (!photos.has(photo.point)) photos.set(photo.point, photo);
  for (const photo of previews) photos.set(photo.point, photo);
  const openPhoto = sitePhotoViewer(archive, photos, pointsById);
  const photoPanel = byId("map-photo");
  let hovering = null;
  let photoTimeout;
  let lastMarkerTouch = null;

  byId("map").addEventListener("pointerup", (event) => {
    if (event.pointerType === "touch" && event.target.closest(".axis-marker")) {
      lastMarkerTouch = { x: event.clientX, y: event.clientY, time: performance.now() };
    }
  }, true);

  function placePhoto(id) {
    const marker = markers.get(id)?.getElement();
    if (!marker || matchMedia("(max-width: 760px), (pointer: coarse)").matches) {
      photoPanel.style.removeProperty("top");
      photoPanel.style.removeProperty("left");
      return;
    }
    const area = photoPanel.parentElement.getBoundingClientRect();
    const pin = marker.getBoundingClientRect();
    const width = photoPanel.offsetWidth;
    const height = photoPanel.offsetHeight;
    const right = pin.right - area.left;
    const left = pin.left - area.left - width;
    const leftLimit = 63;
    const rightLimit = Math.max(leftLimit, area.width - width - 61);
    const start = right + 5 < rightLimit ? right + 5 : left - 5;
    photoPanel.style.left = Math.max(leftLimit, Math.min(rightLimit, start)) + "px";
    photoPanel.style.top = Math.max(8, Math.min(area.height - height - 8, pin.top - area.top - 12)) + "px";
  }

  function previewSelection() {
    const id = hovering ?? state.selected;
    const photo = photos.get(id);
    photoPanel.hidden = !photo;
    if (!photo) return;
    if (photoPanel.dataset.point !== String(id)) {
      photoPanel.dataset.point = id;
      const control = button("", (event) => {
        // A synthesized click can land on the preview revealed by the marker tap.
        if (lastMarkerTouch && performance.now() - lastMarkerTouch.time < 420 &&
            Math.hypot(event.clientX - lastMarkerTouch.x, event.clientY - lastMarkerTouch.y) < 9) return;
        openPhoto(id, event.currentTarget);
      }, "map-photo-open");
      control.setAttribute("aria-label", "查看" + pointsById.get(id).name + "实景与解说");
      const image = element("img");
      image.src = "./assets/" + (photo.preview ?? photo.thumb);
      image.alt = photo.subject ?? photo.title ?? pointsById.get(id).name;
      control.append(image, element("span", "", image.alt), element("small", "", "点击查看解说与大图"));
      photoPanel.replaceChildren(control);
    }
    placePhoto(id);
  }

  function showPhoto(id) {
    clearTimeout(photoTimeout);
    hovering = id;
    previewSelection();
  }

  function schedulePhotoClose(id = hovering) {
    clearTimeout(photoTimeout);
    photoTimeout = setTimeout(() => {
      if (hovering === id) hovering = null;
      previewSelection();
    }, 280);
  }

  photoPanel.addEventListener("mouseenter", () => clearTimeout(photoTimeout));
  photoPanel.addEventListener("mouseleave", () => schedulePhotoClose());
  photoPanel.addEventListener("focusin", () => clearTimeout(photoTimeout));
  photoPanel.addEventListener("focusout", (event) => {
    if (!photoPanel.contains(event.relatedTarget)) schedulePhotoClose();
  });

  const segmentButtons = new Map();
  const compareButtons = new Map();
  const popup = L.popup({ maxWidth: 240, minWidth: 105, autoPanPadding: [35, 42], className: "heritage-popup" });
  const overviewBounds = L.latLngBounds(points.map(toPin));
  if (stages.length) initChangeMap(stages, basemap, axisOrder, pointsById, groups);
  else byId("change-detail").textContent = "时空变化资料暂时无法加载，请刷新后再试。";
  const axes = axisOrder.map((id) => toPin(pointsById.get(id)));
  const openMap = (container) => createCityMap(container, basemap, axes);
  const map = openMap("map");
  const guide = L.layerGroup().addTo(map);
  const markerLayer = L.layerGroup().addTo(map);
  const labelLayer = L.layerGroup().addTo(map);
  const labels = [
    ["什刹海", 39.936, 116.3836], ["地安门西大街",39.9304,116.3809],
    ["北海",39.9262,116.3859], ["景山前街",39.9206,116.3968],
    ["西长安街",39.9061,116.3799], ["东长安街",39.907,116.403],
    ["前门西大街",39.8969,116.3788], ["前门大街",39.8936,116.3967],
    ["天坛东路",39.8818,116.4128], ["南护城河",39.8678,116.3939],
    ["钟鼓楼",39.9431,116.383], ["天坛公园",39.8754,116.4]
  ];
  for (const [text, lat, lon] of labels) {
    const label = element("span", "", text);
    const icon = L.divIcon({ html: label, className: "map-label", iconSize: [110, 12], iconAnchor: [0, 6] });
    L.marker([lat, lon], { icon, interactive: false, keyboard: false, zIndexOffset: -350 }).addTo(labelLayer);
  }

  const fit = (bounds, maxZoom = 16) => map.fitBounds(bounds, {
    animate: false, maxZoom,
    paddingTopLeft: compact.matches ? [52, 49] : [75, 41],
    paddingBottomRight: compact.matches ? [48, 54] : [80, 42]
  });

  function filteredPoints() {
    const comparison = relationships.find(({ id }) => id === state.pairing);
    return points.filter((point) =>
      (state.region === "all" || state.region === point.region) &&
      (state.group === "all" || state.group === point.group) &&
      (!comparison || comparison.ids.includes(point.id)));
  }

  function pointShare(id) {
    const wrapper = element("div", "point-share");
    const status = element("span", "point-share-status");
    status.setAttribute("role", "status");
    const fallback = element("input", "point-share-url");
    fallback.type = "url";
    fallback.readOnly = true;
    fallback.hidden = true;
    fallback.setAttribute("aria-label", "地标链接");
    const control = button("复制地标链接", async () => {
      const url = new URL(location.href);
      url.searchParams.set("point", id);
      url.hash = "map-section";
      try {
        await navigator.clipboard.writeText(url.href);
        status.textContent = "已复制";
        fallback.hidden = true;
      } catch {
        status.textContent = "请手动复制";
        fallback.value = url.href;
        fallback.hidden = false;
        fallback.focus();
        fallback.select();
      }
    }, "photo-detail-link");
    wrapper.append(control, status, fallback);
    return wrapper;
  }

  function displayDetails() {
    const container = byId("details");
    container.replaceChildren();
    const point = pointsById.get(state.selected);
    const region = regions.find(({ id }) => id === state.region);
    const comparison = relationships.find(({ id }) => id === state.pairing);
    if (point) {
      const category = groups[point.group];
      container.append(
        element("span", "small-tag", category.label + " · " + point.side),
        element("h3", "", point.name),
        element("p", "", point.story),
        element("p", "visit-note", point.tip),
        link(point.linkLabel, point.link)
      );
    } else if (comparison) {
      const [west, east] = comparison.ids.map((id) => pointsById.get(id));
      const distance = Math.round(map.distance(toPin(west), toPin(east)) / 10) * 10;
      container.append(
        element("span", "small-tag", "轴线两侧"),
        element("h3", "", comparison.label),
        element("p", "", comparison.text),
        element("p", "visit-note", "图上两处代表点直线相距约 " + (distance < 1000 ? distance + " 米" : (distance / 1000).toFixed(2) + " 公里") + "。")
      );
    } else if (region) {
      container.append(
        element("span", "small-tag", region.label + " · " + region.time),
        element("h3", "", region.title),
        element("p", "", region.sequence),
        element("p", "visit-note", region.arrival)
      );
    } else {
      container.append(
        element("span", "small-tag", "北京老城 · 2024 年世界遗产"),
        element("h3", "", "从钟鼓楼到永定门"),
        element("p", "", "正中的轴线串起报时设施、宫苑和礼仪空间。两组坛庙分列轴线东西两侧。"),
        element("p", "", "点击地图标记或选择下方名录，查看位置、游览提示和官方参观入口。")
      );
    }
    if (point && photos.has(point.id)) {
      const photo = photos.get(point.id);
      const credit = link("实景来源 · " + photo.licenseLabel, photo.source);
      credit.className = "point-photo-source";
      container.append(credit);
    }
    if (point && photos.has(point.id)) {
      container.append(button("查看实景照片", (event) => openPhoto(point.id, event.currentTarget), "photo-detail-link"));
    }
    if (point) container.append(pointShare(point.id));
  }

  function renderList(visible) {
    const list = byId("places");
    list.replaceChildren();
    byId("count").textContent = visible.length + " / " + points.length + " 处";
    if (!visible.length) {
      list.append(element("li", "empty", "此区域没有该类遗产。请选择其他类型或区域。"));
      return;
    }
    for (const point of visible) {
      const item = element("li");
      const control = button("", () => selectPoint(point.id), "site-button");
      control.dataset.point = point.id;
      control.setAttribute("aria-current", String(state.selected === point.id));
      control.style.setProperty("--dot", groups[point.group].color);
      control.append(
        element("span", "site-number", String(point.id).padStart(2, "0")),
        element("span", "site-name", point.name),
        element("span", "site-side", point.side)
      );
      item.append(control);
      list.append(item);
    }
  }

  function makeMapMarker(point) {
    const number = element("span", "", point.id);
    number.setAttribute("aria-hidden", "true");
    number.style.pointerEvents = "none";
    const icon = L.divIcon({ html: number, className: "axis-marker marker-" + point.group, iconSize: [27, 27], iconAnchor: [13.5, 13.5] });
    const mark = L.marker(toPin(point), { title: point.name, icon, zIndexOffset: 50, autoPanOnFocus: false });
    mark.on("add", () => {
      const node = mark.getElement();
      node.style.setProperty("--dot", groups[point.group].color);
      node.setAttribute("aria-label", point.name);
      node.setAttribute("aria-pressed", "false");
    });
    mark.on("mouseover", () => showPhoto(point.id));
    mark.on("mouseout", () => schedulePhotoClose(point.id));
    mark.on("add", () => {
      mark.getElement().addEventListener("focus", () => showPhoto(point.id));
      mark.getElement().addEventListener("blur", () => schedulePhotoClose(point.id));
    });
    bindPointClick(mark, () => selectPoint(point.id));
    return mark;
  }

  function updateMarkers() {
    for (const [id, marker] of markers) {
      const node = marker.getElement();
      if (!node) continue;
      const selected = id === state.selected;
      node.classList.toggle("selected", selected);
      node.setAttribute("aria-pressed", String(selected));
      marker.setZIndexOffset(selected ? 500 : 50);
    }
  }

  // Keep buttons apart at the full extent while the small dot preserves the exact plotted position.
  function spaceMarkers() {
    const orderedIds = [...markers.keys()].sort((a, b) =>
      Number(b === state.selected) - Number(a === state.selected));
    spreadMarkers(map, orderedIds.map((id) => [markers.get(id), toPin(pointsById.get(id))]), guide);
    const pair = relationships.find(({ id }) => id === state.pairing);
    if (pair) L.polyline(pair.ids.map((id) => toPin(pointsById.get(id))), { color: "#746019", weight: 2.4, dashArray: "2 7", interactive: false }).addTo(guide);
  }

  function render() {
    const visible = filteredPoints();
    for (const [id, control] of segmentButtons) control.setAttribute("aria-pressed", String(id === state.region));
    for (const [id, control] of compareButtons) control.setAttribute("aria-pressed", String(id === state.pairing));
    byId("category").value = state.group;
    hovering = null;
    previewSelection();
    markerLayer.clearLayers();
    markers.clear();
    for (const point of visible) markers.set(point.id, makeMapMarker(point).addTo(markerLayer));
    renderList(visible);
    displayDetails();
    updateMarkers();
    spaceMarkers();
  }

  function selectPoint(id, recenter = false) {
    const point = pointsById.get(id);
    const container = element("div");
    container.append(element("strong", "", point.name), element("small", "", point.position));
    state.selected = id;
    hovering = null;
    clearTimeout(photoTimeout);
    displayDetails();
    for (const control of document.querySelectorAll(".site-button")) {
      control.setAttribute("aria-current", String(Number(control.dataset.point) === id));
    }
    if (recenter || map.getZoom() < 15.85) map.setView(toPin(point), 16, { animate: false });
    updateMarkers();
    spaceMarkers();
    popup.setLatLng(toPin(point)).setContent(container).openOn(map);
    previewSelection();
  }

  function clearSelection() {
    state.selected = null;
    hovering = null;
    previewSelection();
    map.closePopup();
  }

  function changeRegion(id) {
    clearSelection();
    state.region = id;
    state.group = "all";
    state.pairing = null;
    const bounds = id === "all" ? overviewBounds : L.latLngBounds(filteredPoints().map(toPin));
    fit(bounds, id === "all" ? 15 : 16);
    render();
  }

  function jumpToMap() {
    document.dispatchEvent(new CustomEvent("axis:view", { detail: "map-section" }));
  }

  const oldCityCenter = [39.907, 116.393];
  initLocationTour({
    openOldCity() {
      return createCityMap("location-city-map", basemap, axes, {
        zoomControl: false, dragging: false, touchZoom: false,
        doubleClickZoom: false, boxZoom: false, keyboard: false
      });
    },
    showOldCity(view) {
      view.invalidateSize({ pan: false, animate: false });
      view.fitBounds([[39.861, 116.338], [39.954, 116.449]], { animate: false, maxZoom: 13.4 });
    },
    landOnAxis(animate) {
      map.stop();
      changeRegion("all");
      const destination = map.getCenter();
      const zoom = map.getZoom();
      const wideZoom = Math.max(map.getMinZoom(), zoom - 0.85);
      if (animate && zoom > wideZoom + 0.05) {
        map.setView(oldCityCenter, wideZoom, { animate: false });
        map.flyTo(destination, zoom, { duration: 0.9 });
      }
    }
  });

  for (const region of [overview, ...regions]) {
    const control = button(region.label, () => changeRegion(region.id));
    control.dataset.region = region.id;
    segmentButtons.set(region.id, control);
    byId("segment-buttons").append(control);
  }
  for (const [key, group] of Object.entries(groups)) {
    const option = element("option", "", group.short);
    option.value = key;
    byId("category").append(option);
    byId("legend-items").append(makeLegendLine(group.short, group.color, key));
  }
  byId("category").addEventListener("change", (event) => {
    clearSelection();
    state.pairing = null;
    state.group = event.target.value;
    const visible = filteredPoints();
    if (visible.length) fit(L.latLngBounds(visible.map(toPin)));
    render();
  });
  byId("reset").addEventListener("click", () => changeRegion("all"));

  document.addEventListener("axis:locate", ({ detail }) => {
    if (!pointsById.has(detail)) return;
    jumpToMap();
    if (!filteredPoints().some((point) => point.id === detail)) changeRegion("all");
    selectPoint(detail, true);
  });

  function comparePair(pair) {
    clearSelection();
    state.pairing = pair.id;
    state.group = "all";
    state.region = "all";
    fit(L.latLngBounds(pair.ids.map((id) => toPin(pointsById.get(id)))), 16.2);
    render();
  }

  for (const pair of relationships) {
    const control = button(pair.label, () => comparePair(pair));
    compareButtons.set(pair.id, control);
    byId("pair-buttons").append(control);
  }
  const openRoute = routeExplorer(heritage, experience.tours, pointsById, openMap, photos);
  document.addEventListener("axis:route-stop", ({ detail }) => openRoute(detail.region, detail.point, detail.trigger));
  for (const region of regions) {
    const card = element("article", "route-card");
    card.style.setProperty("--accent", region.accent);
    card.append(
      element("p", "time", region.label + " · " + region.time),
      element("h3", "", region.title),
      element("p", "stops", region.sequence),
      element("p", "", region.tip),
      button("查看" + region.label, (event) => openRoute(region.id, null, event.currentTarget))
    );
    byId("route-cards").append(card);
  }

  const legend = document.querySelector(".legend");
  legend.open = !compact.matches;
  compact.addEventListener("change", (event) => { legend.open = !event.matches; });
  if (heritage.author) {
    byId("author").textContent = heritage.author + " · 中国科学院大学《现代地图学》课程实践";
    byId("map-author").textContent = heritage.author;
  }
  function onViewChange() {
    byId("map").dataset.zoom = map.getZoom();
    spaceMarkers();
    if (!photoPanel.hidden && !byId("map-section").hidden) placePhoto(hovering ?? state.selected);
  }
  map.on("zoomend moveend", onViewChange);
  let hasVisibleView = false;
  function showMap() {
    map.invalidateSize({ pan: false, animate: false });
    if (!hasVisibleView) {
      hasVisibleView = true;
      changeRegion("all");
      const pointId = Number(new URL(location.href).searchParams.get("point"));
      if (pointsById.has(pointId)) selectPoint(pointId, true);
    }
  }
  document.addEventListener("axis:view-shown", ({ detail }) => {
    if (detail === "map-section") showMap();
  });
  if (!byId("map-section").hidden) showMap();
}

const loadExperience = load("./data/experience.json").catch(() => ({ photos: [], tours: {} }));
const loadPreviews = load("./data/point-photos.json").catch(() => []);
Promise.all([load("./data/heritage.json"), load("./data/old-beijing.geojson"), loadExperience, loadPreviews, load("./data/axis-change.json").catch(() => [])])
  .then(([heritage, basemap, experience, previews, stages]) => start(heritage, basemap, experience, previews, stages))
  .catch((error) => {
    byId("map-error").hidden = false;
    console.error(error);
  });
















