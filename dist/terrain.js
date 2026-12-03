import { initTerrainIntro } from "./terrain-intro.js";

const radians = (degrees) => degrees * Math.PI / 180;
const clamp = (value, low, high) => Math.max(low, Math.min(high, value));
const mix = (a, b, ratio) => a + (b - a) * ratio;
const TAU = 2 * Math.PI;
const OBLIQUE = { yaw: -0.47, pitch: 0.70, offset: 0 };
const TOP = { yaw: 0, pitch: Math.PI / 2, offset: 0 };

function terrainCoordinates(grid) {
  const [west, south, east, north] = grid.bounds;
  const midLongitude = (east + west) / 2;
  const midLatitude = (north + south) / 2;
  const longitudeScale = 111.195 * Math.cos(radians(midLatitude));
  const inside = ([lon, lat]) => lon >= west && lon <= east && lat >= south && lat <= north;
  const flat = ([lon, lat]) => [(lon - midLongitude) * longitudeScale, (midLatitude - lat) * 111.195];
  const heightAt = ([lon, lat]) => {
    const col = clamp((lon - west) / (east - west) * (grid.columns - 1), 0, grid.columns - 1);
    const row = clamp((north - lat) / (north - south) * (grid.rows - 1), 0, grid.rows - 1);
    const left = Math.floor(col);
    const top = Math.floor(row);
    const right = Math.min(left + 1, grid.columns - 1);
    const bottom = Math.min(top + 1, grid.rows - 1);
    const height = (x, y) => grid.elevation[y * grid.columns + x];
    return mix(mix(height(left, top), height(right, top), col - left),
               mix(height(left, bottom), height(right, bottom), col - left), row - top);
  };
  return { inside, flat, heightAt, west, south, east, north };
}

function meshData(grid, geo, basemap) {
  function sampleIndices(count) {
    const indices = [];
    for (let index = 0; index < count - 1; index += 2) indices.push(index);
    indices.push(count - 1);
    return indices;
  }
  const rows = sampleIndices(grid.rows);
  const columns = sampleIndices(grid.columns);
  const vertices = rows.flatMap((row) => columns.map((col) => {
    const location = [
      mix(geo.west, geo.east, col / (grid.columns - 1)),
      mix(geo.north, geo.south, row / (grid.rows - 1))
    ];
    return [...geo.flat(location), grid.elevation[row * grid.columns + col]];
  }));
  const faces = [];
  for (let row = 0; row < rows.length - 1; row++) {
    for (let col = 0; col < columns.length - 1; col++) {
      const topLeft = row * columns.length + col;
      const corners = [topLeft, topLeft + 1, topLeft + columns.length + 1, topLeft + columns.length];
      const elevations = corners.map((index) => vertices[index][2]);
      const mean = elevations.reduce((sum, z) => sum + z, 0) / 4;
      const shading = clamp((elevations[0] + elevations[3] - elevations[1] - elevations[2]) * 0.40
        + (elevations[0] + elevations[1] - elevations[2] - elevations[3]) * 0.22, -12, 12);
      const level = (mean - grid.min) / (grid.max - grid.min);
      const brightness = clamp(45 + level * 26 + shading, 35, 78);
      faces.push({ corners, color: "hsl(" + (58 - level * 25) + " 26% " + brightness + "%)" });
    }
  }
  const last = vertices.length - 1;
  const border = [0, columns.length - 1, last, last - columns.length + 1].map((index) => vertices[index]);

  function area(ring) {
    let total = 0;
    for (let index = 1; index < ring.length; index++) {
      const [x1, y1] = ring[index - 1];
      const [x2, y2] = ring[index];
      total += x1 * y2 - y1 * x2;
    }
    return Math.abs(total) * 0.5;
  }
  const lakeRings = basemap.features.flatMap(({ properties, geometry }) => {
    if (properties.kind !== "water") return [];
    const polygons = geometry.type === "MultiPolygon" ? geometry.coordinates : [geometry.coordinates];
    return polygons.map((polygon) => polygon[0]).filter((ring) => ring.length >= 5 && ring.every(geo.inside));
  }).map((ring) => {
    const points = ring.map((item) => [...geo.flat(item), geo.heightAt(item)]);
    return { points, area: area(points) };
  }).filter((lake) => lake.area > 0.006).sort((a, b) => b.area - a.area).slice(0, 17);

  return { vertices, faces, border, water: lakeRings.map(({ points }) => points) };
}

function axisProfile(axis, geo) {
  const line = [];
  const positions = new Map();
  let distance = 0;
  positions.set(axis[0].id, 0);
  for (let index = 1; index < axis.length; index++) {
    const [first, next] = [axis[index - 1], axis[index]];
    const start = geo.flat(first.coordinates);
    const end = geo.flat(next.coordinates);
    const length = Math.hypot(end[0] - start[0], end[1] - start[1]);
    const count = Math.max(2, Math.ceil(length / 0.04));
    for (let step = 0; step < count; step++) {
      const fraction = step / count;
      const point = first.coordinates.map((value, dimension) => mix(value, next.coordinates[dimension], fraction));
      line.push({ distance: distance + fraction * length, elevation: geo.heightAt(point) });
    }
    distance += length;
    positions.set(next.id, distance);
  }
  line.push({ distance, elevation: geo.heightAt(axis.at(-1).coordinates) });
  return { line, distance, positions };
}

function drawingSurface(canvas) {
  const context = canvas.getContext("2d");
  const width = Math.round(canvas.clientWidth);
  const height = Math.round(canvas.clientHeight);
  const density = Math.min(window.devicePixelRatio || 1, 2);
  if (canvas.width !== Math.round(width * density) || canvas.height !== Math.round(height * density)) {
    canvas.width = Math.round(width * density);
    canvas.height = Math.round(height * density);
  }
  context.setTransform(density, 0, 0, density, 0, 0);
  context.clearRect(0, 0, width, height);
  return { context, width, height };
}

function trace(context, path, close = true) {
  context.beginPath();
  context.moveTo(path[0][0], path[0][1]);
  for (const [x, y] of path.slice(1)) context.lineTo(x, y);
  if (close) context.closePath();
}

function makeProjection(camera, grid, exaggeration, mesh, width, height) {
  const cosYaw = Math.cos(camera.yaw);
  const sinYaw = Math.sin(camera.yaw);
  const cosPitch = Math.cos(camera.pitch);
  const sinPitch = Math.sin(camera.pitch);
  function raw([x, y, meters]) {
    const z = (meters - grid.min) * exaggeration / 1000;
    const u = x * cosYaw - y * sinYaw;
    const v = x * sinYaw + y * cosYaw;
    const depth = v * cosPitch + z * sinPitch;
    const perspective = 1 / (1 - depth * cosPitch / 23);
    return [u * perspective, (v * sinPitch - z * cosPitch) * perspective, depth];
  }
  const outline = mesh.border.flatMap(([x, y]) => [raw([x, y, grid.min]), raw([x, y, grid.max])]);
  const xBounds = outline.map((point) => point[0]);
  const yBounds = outline.map((point) => point[1]);
  const maxX = Math.max(...xBounds);
  const minX = Math.min(...xBounds);
  const maxY = Math.max(...yBounds);
  const minY = Math.min(...yBounds);
  const padding = width < 530 ? 28 : 65;
  const scale = Math.min((width - padding * 2) / (maxX - minX), (height - 113) / (maxY - minY));
  const centerX = width / 2 - (minX + maxX) * scale / 2;
  const centerY = height / 2 + 10 - (minY + maxY) * scale / 2 + camera.offset;
  return (point) => {
    const [x, y, depth] = raw(point);
    return [centerX + x * scale, centerY + y * scale, depth];
  };
}

function compass(context, width, height, project) {
  const south = project([0, 0, 40]);
  const north = project([0, -1, 40]);
  const length = Math.hypot(north[0] - south[0], north[1] - south[1]) || 1;
  const dx = (north[0] - south[0]) / length;
  const dy = (north[1] - south[1]) / length;
  const x = width - 42;
  const y = height - 48;
  const tip = [x + 14 * dx, y + 14 * dy];
  trace(context, [[x - 7 * dx, y - 7 * dy], tip], false);
  context.lineWidth = 2;
  context.strokeStyle = "#f1dfbb";
  context.stroke();
  trace(context, [tip, [tip[0] - 7 * dx + 4 * dy, tip[1] - 7 * dy - 4 * dx],
    [tip[0] - 7 * dx - 4 * dy, tip[1] - 7 * dy + 4 * dx]]);
  context.fillStyle = "#f1dfbb";
  context.fill();
  context.font = "700 12px Arial, sans-serif";
  context.textAlign = "center";
  context.fillText("N", x + 27 * dx, y + 27 * dy + 4);
}

function drawScene(surface, grid, mesh, camera, exaggeration, points, axis, selected) {
  const { context, width, height } = surface;
  if (width < 100 || height < 120) return [];
  const project = makeProjection(camera, grid, exaggeration, mesh, width, height);

  const foundation = grid.min - 160 / exaggeration;
  const floor = mesh.border.map(([x, y]) => project([x, y, foundation]));
  const rim = mesh.border.map(project);
  trace(context, floor);
  context.fillStyle = "#122225";
  context.fill();
  for (let index = 0; index < floor.length; index++) {
    const next = (index + 1) % floor.length;
    trace(context, [floor[index], floor[next], rim[next], rim[index]]);
    context.fillStyle = index % 2 ? "#54635a" : "#3f554e";
    context.fill();
  }

  const projected = mesh.vertices.map(project);
  const planned = mesh.faces.map((face) => {
    const corners = face.corners.map((index) => projected[index]);
    return { corners, color: face.color, depth: corners.reduce((sum, point) => sum + point[2], 0) };
  });
  planned.sort((a, b) => a.depth - b.depth);
  for (const { corners, color } of planned) {
    trace(context, corners);
    context.fillStyle = color;
    context.strokeStyle = color;
    context.lineWidth = 0.85;
    context.fill();
    context.stroke();
  }

  context.globalAlpha = 0.77;
  context.fillStyle = "#6c9c9f";
  for (const ring of mesh.water) {
    trace(context, ring.map(project));
    context.fill();
  }
  context.globalAlpha = 1;

  const route = axis.map(({ world }) => project(world));
  trace(context, route, false);
  context.strokeStyle = "#ffefc7";
  context.lineJoin = "round";
  context.lineWidth = 4.6;
  context.stroke();
  context.lineWidth = 2.2;
  context.setLineDash([6, 4]);
  context.strokeStyle = "#8b3329";
  context.stroke();
  context.setLineDash([]);

  const markers = points.map((point) => ({ point, xy: project(point.world) }));
  const ordered = markers.slice().sort((a,b) => Number(a.point.id === selected) - Number(b.point.id === selected));
  for (const { point, xy: [x, y] } of ordered) {
    const active = point.id === selected;
    context.beginPath();
    context.arc(x, y, active ? 6.4 : 3.4, 0, TAU);
    context.fillStyle = active ? "#8b3329" : "#2c4541";
    context.fill();
    context.lineWidth = active ? 2.2 : 1.05;
    context.strokeStyle = "#f7e0b8";
    context.stroke();
    if (active || point.id === 1 || point.id === 15) {
      context.font = active ? "700 15px Microsoft YaHei, sans-serif" : "700 12px Microsoft YaHei, sans-serif";
      const label = point.name;
      const labelWidth = context.measureText(label).width + 13;
      const labelX = clamp(x + 8, 4, width - labelWidth - 5);
      const labelY = Math.max(49, y - 22);
      context.fillStyle = active ? "#86382c" : "#203739";
      context.fillRect(labelX, labelY, labelWidth, 24);
      context.fillStyle = "#fff5dc";
      context.textAlign = "left";
      context.fillText(label, labelX + 6, labelY + 16);
    }
  }
  compass(context, width, height, project);
  return markers;
}

function drawProfile(canvas, profile, selected) {
  const { context, width, height } = drawingSurface(canvas);
  const elevations = profile.line.map((sample) => sample.elevation);
  const ceiling = Math.ceil(Math.max(...elevations) / 10) * 10;
  const floor = Math.floor(Math.min(...elevations) / 10) * 10;
  const left = 38, right = width - 36, top = 13, bottom = height - 23;
  const x = (km) => mix(left, right, km / profile.distance);
  const y = (meters) => mix(bottom, top, (meters - floor) / (ceiling - floor));
  context.font = "12px Microsoft YaHei, sans-serif";
  context.fillStyle = "#d7e2d9";
  context.textAlign = "right";
  for (let meters = floor; meters <= ceiling; meters += 10) {
    const screenY = y(meters);
    trace(context, [[left, screenY], [right, screenY]], false);
    context.strokeStyle = "#506867";
    context.lineWidth = 1;
    context.stroke();
    context.fillText(meters + " m", left - 4, screenY + 3);
  }
  context.textAlign = "center";
  for (let km = 0; km <= profile.distance - 0.4; km += 2) {
    context.fillText(km + " km", x(km), height - 6);
  }
  context.fillText(profile.distance.toFixed(1) + " km", right, height - 6);
  const curve = profile.line.map((sample) => [x(sample.distance), y(sample.elevation)]);
  trace(context, [[left, bottom], ...curve, [right, bottom]]);
  const gradient = context.createLinearGradient(0, top, 0, bottom);
  gradient.addColorStop(0, "#d8b57ba3");
  gradient.addColorStop(1, "#d8b57b20");
  context.fillStyle = gradient;
  context.fill();
  trace(context, curve, false);
  context.lineWidth = 2;
  context.strokeStyle = "#eac58b";
  context.stroke();
  const selectedDistance = profile.positions.get(selected);
  if (selectedDistance != null) {
    const sample = profile.line.reduce((nearest, sample) =>
      Math.abs(sample.distance - selectedDistance) < Math.abs(nearest.distance - selectedDistance) ? sample : nearest
    );
    const highlightX = x(selectedDistance);
    trace(context, [[highlightX, bottom], [highlightX, y(sample.elevation)]], false);
    context.lineWidth = 1.4;
    context.strokeStyle = "#fff1cd";
    context.stroke();
    context.beginPath();
    context.arc(highlightX, y(sample.elevation), 4.2, 0, TAU);
    context.fillStyle = "#fff1cd";
    context.fill();
  }
  return { left, right };
}

export function initTerrain({ terrain, basemap, heritage, read, element, button, locate, reducedMotion }) {
  const geo = terrainCoordinates(terrain);
  const mesh = meshData(terrain, geo, basemap);
  const points = heritage.points.map((point) => ({
    ...point,
    world: [...geo.flat(point.coordinates), geo.heightAt(point.coordinates)]
  }));
  const pointMap = new Map(points.map((point) => [point.id, point]));
  const axis = heritage.axisOrder.map((id) => pointMap.get(id));
  const profile = axisProfile(axis, geo);
  const scene = read("terrain-canvas");
  const plot = read("terrain-profile");
  const playButton = read("terrain-play");
  const sceneSection = scene.closest("section");
  const order = [1, 2, 3, 4, 11, 12, 15];
  const allControls = new Map();
  let exaggeration = Number(read("terrain-exaggerate").value);
  let selected = 3;
  let timer = null;
  let transition = null;
  let frameId = 0;
  let pointer = null;
  let camera = { ...OBLIQUE };
  let labels = [];
  let profileBounds;
  read("elevation-range").textContent = "网格高程约 " + Math.round(terrain.min) + "–" + Math.round(terrain.max) + " 米";

  function repaint() {
    if (frameId) return;
    frameId = requestAnimationFrame((time) => {
      frameId = 0;
      if (!scene.clientWidth || !scene.clientHeight) return;
      if (transition) {
        const fraction = clamp((time - transition.start) / 460, 0, 1);
        const interpolation = 1 - (1 - fraction) ** 3;
        for (const key of Object.keys(camera)) camera[key] = mix(transition.from[key], transition.to[key], interpolation);
        if (fraction >= 1) transition = null;
      }
      labels = drawScene(drawingSurface(scene), terrain, mesh, camera, exaggeration, points, axis, selected);
      profileBounds = drawProfile(plot, profile, selected);
      scene.dataset.yaw = camera.yaw.toFixed(3);
      scene.dataset.pitch = camera.pitch.toFixed(3);
      if (transition) repaint();
    });
  }

  function moveCamera(next) {
    const to = { ...camera, ...next };
    if (reducedMotion.matches) {
      transition = null;
      camera = to;
    } else {
      transition = { start: performance.now(), from: { ...camera }, to };
    }
    repaint();
  }

  function updateSelection() {
    const current = pointMap.get(selected);
    const panel = read("terrain-stop");
    panel.replaceChildren(
      element("p", current.side + " · " + heritage.groups[current.group].short, "stop-kicker"),
      element("h3", current.name),
      element("p", current.story),
      element("p", "点位附近网格约 " + Math.round(current.world[2]) + " 米"),
      button("在二维地图定位", () => locate(current.id), "terr-locate")
    );
    for (const [id, control] of allControls) control.setAttribute("aria-pressed", String(selected === id));
    sceneSection.dataset.selected = selected;
  }

  function choose(id, fly = true) {
    selected = id;
    updateSelection();
    if (fly) {
      const point = pointMap.get(id);
      moveCamera({
        yaw: OBLIQUE.yaw + clamp(point.world[1] / 13, -0.3, 0.3),
        pitch: OBLIQUE.pitch,
        offset: clamp(-point.world[1] * 4, -17, 17)
      });
    } else {
      repaint();
    }
  }

  function stop() {
    clearInterval(timer);
    timer = null;
    playButton.textContent = "沿线巡览";
    playButton.setAttribute("aria-pressed", "false");
  }

  const intro = initTerrainIntro({
    read, reducedMotion,
    prepare() {
      stop();
      transition = null;
      camera = { ...TOP };
      repaint();
    },
    land() { moveCamera(OBLIQUE); }
  });

  for (const id of order) {
    const control = button(pointMap.get(id).name, () => { stop(); choose(id); });
    allControls.set(id, control);
    read("terrain-places").append(control);
  }

  read("terrain-top").addEventListener("click", () => { stop(); moveCamera(TOP); });
  read("terrain-reset").addEventListener("click", () => { stop(); moveCamera(OBLIQUE); });
  playButton.addEventListener("click", () => {
    if (timer) {
      stop();
      return;
    }
    let next = 0;
    choose(order[next++]);
    playButton.setAttribute("aria-pressed", "true");
    playButton.textContent = "暂停巡览";
    timer = setInterval(() => {
      if (next === order.length) stop();
      else choose(order[next++]);
    }, 2300);
  });
  read("terrain-exaggerate").addEventListener("input", (event) => {
    exaggeration = Number(event.target.value);
    read("terrain-exaggeration").value = "×" + exaggeration;
    repaint();
  });
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) stop();
  });

  scene.addEventListener("pointerdown", (event) => {
    if (event.button !== 0) return;
    pointer = { id: event.pointerId, x: event.clientX, y: event.clientY, moved: false };
    scene.setPointerCapture(event.pointerId);
  });
  scene.addEventListener("pointermove", (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    const dx = event.clientX - pointer.x;
    const dy = event.clientY - pointer.y;
    if (!pointer.moved && Math.hypot(dx, dy) < 4) return;
    stop();
    transition = null;
    pointer = { id: pointer.id, x: event.clientX, y: event.clientY, moved: true };
    camera.yaw += dx * 0.009;
    camera.pitch = clamp(camera.pitch + dy * 0.007, 0.32, Math.PI / 2);
    repaint();
  });
  scene.addEventListener("pointerup", (event) => {
    if (!pointer || pointer.id !== event.pointerId) return;
    if (!pointer.moved) {
      const rect = scene.getBoundingClientRect();
      const x = event.clientX - rect.left;
      const y = event.clientY - rect.top;
      const nearby = labels.map(({ point, xy }) => ({ point, distance: Math.hypot(x - xy[0], y - xy[1]) }))
        .sort((a, b) => a.distance - b.distance)[0];
      if (nearby?.distance < 15) {
        stop();
        choose(nearby.point.id, false);
      }
    }
    pointer = null;
  });
  scene.addEventListener("pointercancel", () => { pointer = null; });
  scene.addEventListener("keydown", (event) => {
    const delta = { ArrowLeft: [-0.15, 0], ArrowRight: [0.15, 0], ArrowUp: [0, 0.12], ArrowDown: [0, -0.12] }[event.key];
    if (!delta) return;
    event.preventDefault();
    stop();
    moveCamera({ yaw: camera.yaw + delta[0], pitch: clamp(camera.pitch + delta[1], 0.32, Math.PI / 2) });
  });
  plot.addEventListener("click", (event) => {
    if (!profileBounds) return;
    const { left, right } = profileBounds;
    const ratio = clamp((event.clientX - plot.getBoundingClientRect().left - left) / (right - left), 0, 1);
    const at = ratio * profile.distance;
    const nearest = order.filter((id) => profile.positions.has(id)).reduce((a, b) =>
      Math.abs(profile.positions.get(a) - at) < Math.abs(profile.positions.get(b) - at) ? a : b
    );
    stop();
    choose(nearest);
  });
  const shouldPlayIntro = () => sceneSection.dataset.entry === "click" || !reducedMotion.matches;
  document.addEventListener("axis:view-shown", ({ detail }) => {
    if (detail === "terrain") {
      repaint();
      if (shouldPlayIntro()) intro.play();
    }
    else {
      stop();
      transition = null;
      intro.dismiss();
    }
  });
  const monitor = new ResizeObserver(repaint);
  monitor.observe(scene);
  monitor.observe(plot);
  choose(3, false);
  if (!sceneSection.hidden && shouldPlayIntro()) intro.play();
}



