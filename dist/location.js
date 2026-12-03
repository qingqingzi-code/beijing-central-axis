function initLocationTour({ openOldCity, showOldCity, landOnAxis }) {
  const dialog = document.getElementById("location-dialog");
  const open = document.getElementById("location-open");
  const toggle = document.getElementById("location-toggle");
  const description = document.getElementById("location-description");
  const credit = document.getElementById("location-credit");
  const scenes = [...dialog.querySelectorAll("[data-location-scene]")];
  const steps = [...dialog.querySelectorAll("[data-location-step]")];
  const standardMaps = "https://beijing.tianditu.gov.cn/bzdt/";
  const reducedMotion = matchMedia("(prefers-reduced-motion: reduce)");
  const stages = [
    {
      description: "先在中国全图上找到华北地区的北京市。",
      credit: "中国标准地图 · GS(2016)2923号",
      source: standardMaps,
      duration: 2600
    },
    {
      description: "从北京市全域看向中心城区，定位北京老城。",
      credit: "北京市标准地图 · 京S(2021)023号",
      source: standardMaps,
      duration: 2350
    },
    {
      description: "中轴线纵贯老城，北起钟鼓楼，南至永定门。",
      credit: "老城底图 · © OpenStreetMap 贡献者",
      source: "https://www.openstreetmap.org/copyright",
      duration: 2000
    }
  ];
  let step = 0;
  let timer;
  let playing = false;
  let oldCity;
  let currentScene;
  let transitions = [];

  function pause() {
    clearTimeout(timer);
    playing = false;
    toggle.textContent = "播放";
  }

  function finish(animate) {
    pause();
    dialog.close();
    landOnAxis(animate && !reducedMotion.matches);
  }

  function queueNext() {
    clearTimeout(timer);
    if (!playing) return;
    timer = setTimeout(() => {
      if (!dialog.open) return;
      if (step === stages.length - 1) finish(true);
      else show(step + 1);
    }, stages[step].duration);
  }

  function show(index) {
    step = index;
    const stage = stages[index];
    const scene = scenes[index];
    const outgoing = !reducedMotion.matches && currentScene !== scene ? currentScene : null;
    transitions.forEach((animation) => animation.cancel());
    transitions = [];
    scenes.forEach((item) => {
      item.hidden = item !== scene && item !== outgoing;
      item.setAttribute("aria-hidden", String(item !== scene));
      item.toggleAttribute("data-location-current", item === scene);
    });
    currentScene = scene;
    steps.forEach((button, i) => button.setAttribute("aria-pressed", String(i === index)));
    description.textContent = stage.description;
    credit.textContent = stage.credit;
    credit.href = stage.source;
    if (index === 2) {
      oldCity ??= openOldCity();
      showOldCity(oldCity);
    }
    if (!reducedMotion.matches) {
      const timing = { duration: 680, easing: "cubic-bezier(0.2, 0.65, 0.25, 1)" };
      transitions.push(scene.animate([
        { opacity: 0, transform: index === 2 ? "none" : "scale(0.86)" },
        { opacity: 1, transform: "none" }
      ], timing));
      if (outgoing) {
        const exit = outgoing.animate([{ opacity: 1 }, { opacity: 0 }], timing);
        exit.addEventListener("finish", () => {
          if (currentScene !== outgoing) outgoing.hidden = true;
        });
        transitions.push(exit);
      }
    }
    queueNext();
  }

  function play() {
    playing = true;
    toggle.textContent = "暂停";
    queueNext();
  }

  open.addEventListener("click", () => {
    dialog.showModal();
    show(0);
    if (!reducedMotion.matches) play();
  });
  toggle.addEventListener("click", () => { if (playing) pause(); else play(); });
  steps.forEach((button, index) => button.addEventListener("click", () => {
    if (index === stages.length) finish(false);
    else {
      pause();
      show(index);
    }
  }));
  document.getElementById("location-close").addEventListener("click", () => dialog.close());
  document.getElementById("location-skip").addEventListener("click", () => finish(false));
  document.getElementById("location-terrain").addEventListener("click", () => {
    dialog.close();
    document.dispatchEvent(new CustomEvent("axis:view", { detail: "terrain" }));
  });
  dialog.addEventListener("close", () => {
    if (dialog.open) return;
    pause();
    transitions.forEach((animation) => animation.cancel());
    currentScene = null;
  });
  open.disabled = false;
}
