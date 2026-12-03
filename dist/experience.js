import { initTerrain } from "./terrain.js";

const read = (id) => document.getElementById(id);
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)");

async function readData(name) {
  const response = await fetch("./data/" + name);
  if (!response.ok) throw new Error(name + " returned " + response.status);
  return response.json();
}

function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text != null) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function button(text, handler, className) {
  const node = element("button", text, className);
  node.type = "button";
  node.addEventListener("click", handler);
  return node;
}

function external(text, url) {
  const node = element("a", text);
  node.href = url;
  node.target = "_blank";
  node.rel = "noopener noreferrer";
  return node;
}

function locate(id) {
  document.dispatchEvent(new CustomEvent("axis:locate", { detail: id }));
}

function history(events) {
  const tabs = read("history-tabs");
  const panel = read("history-detail");
  const perspectives = [
    "到万宁桥看玉河与地安门外大街如何相交。",
    "沿宫城主轴辨认殿宇与院落，也可对照轴线两侧的太庙和社稷坛。",
    "从永定门向北看南中轴街道，认出轴线两侧的祭坛。",
    "在天安门一带观察东西向长安街与南北轴线的交会。",
    "在遗产地图上查看完整序列，并对照两侧成对分布的祭祀场所。"
  ];
  let active = -1;
  function select(index) {
    active = active === index ? -1 : index;
    for (const [itemIndex, item] of Array.from(tabs.children).entries()) {
      item.setAttribute("aria-expanded", String(itemIndex === active));
    }
    panel.hidden = active < 0;
    if (panel.hidden) return;
    const event = events[active];
    const title = element("div", null, "history-note-head");
    title.append(element("h3", event.year + " · " + event.title),
      button("收起", () => { select(index); tabs.children[index].focus(); }));
    const actions = element("div", null, "history-note-actions");
    actions.append(button("在地图看对应地标", () => locate(event.point)), external("史料出处", event.source));
    panel.replaceChildren(title, element("p", event.story), element("p", perspectives[active]), actions);
    if (!reducedMotion.matches) {
      panel.animate([{ opacity: 0, transform: "translateY(5px)" }, { opacity: 1, transform: "none" }],
        { duration: 190, easing: "ease-out" });
    }
  }
  events.forEach((event, index) => {
    const choice = button(event.year, () => select(index));
    choice.title = event.title;
    choice.setAttribute("aria-expanded", "false");
    choice.setAttribute("aria-controls", "history-detail");
    tabs.append(choice);
  });
}

function tourNotes(heritage, tours) {
  const panel = read("route-practice");
  const byId = new Map(heritage.points.map((point) => [point.id, point]));
  panel.append(element("h3", "从哪出发，怎么取舍"));
  for (const region of heritage.regions) {
    const tour = tours[region.id];
    const item = element("details");
    const stops = element("div", null, "route-stops");
    for (const id of tour.steps) {
      stops.append(button(byId.get(id).name, (event) => {
        document.dispatchEvent(new CustomEvent("axis:route-stop", {
          detail: { region: region.id, point: id, trigger: event.currentTarget }
        }));
      }));
    }
    item.append(
      element("summary", region.label + " · " + region.title),
      element("p", "起点建议　" + tour.start),
      element("p", tour.essential),
      element("p", "替代安排　" + tour.alternate),
      stops
    );
    panel.append(item);
  }
}

Promise.all([readData("heritage.json"), readData("experience.json")]).then(([heritage, experience]) => {
  history(experience.events);
  tourNotes(heritage, experience.tours);
  return Promise.all([readData("terrain.json"), readData("old-beijing.geojson")])
    .then(([terrain, basemap]) => initTerrain({ terrain, basemap, heritage, read, element, button, locate, reducedMotion }));
}).catch((error) => {
  const state = read("terrain-status");
  state.hidden = false;
  state.textContent = "拓展资料暂时无法加载，请刷新网页。";
  console.error(error);
});




