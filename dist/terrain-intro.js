export function initTerrainIntro({ read, reducedMotion, prepare, land }) {
  const overlay = read("terrain-intro");
  const video = read("terrain-intro-video");
  const live = read("terrain-live");
  const place = read("terrain-intro-place");
  const replay = read("terrain-intro-replay");
  const skip = read("terrain-intro-skip");
  let playback = 0;
  let watchdog;
  let fade;

  function progress(time) {
    const label = time < 1.05 ? "地球全景" : time < 2.5 ? "东亚 · 华北" : "定位北京";
    if (place.textContent !== label) place.textContent = label;
    overlay.style.setProperty("--progress", video.duration ? time / video.duration : 0);
  }

  function dismiss() {
    if (overlay.hidden) return;
    const hadFocus = overlay.contains(document.activeElement);
    playback++;
    clearTimeout(watchdog);
    video.pause();
    overlay.hidden = true;
    live.inert = false;
    if (!fade) land();
    fade?.cancel();
    fade = null;
    if (hadFocus && !replay.closest("section").hidden) replay.focus({ preventScroll: true });
  }

  function startPlayback() {
    if (document.hidden) return;
    const attempt = ++playback;
    video.muted = true;
    watchdog = setTimeout(dismiss, 8000);
    video.play().catch(() => { if (attempt === playback) dismiss(); });
  }

  function play(focusSkip = false) {
    if (!overlay.hidden) return;
    prepare();
    overlay.hidden = false;
    live.inert = true;
    if (focusSkip) skip.focus({ preventScroll: true });
    video.currentTime = 0;
    progress(0);
    startPlayback();
  }

  video.addEventListener("timeupdate", () => {
    if (!overlay.hidden) progress(video.currentTime);
  });
  video.addEventListener("ended", () => {
    if (overlay.hidden || !video.ended) return;
    if (reducedMotion.matches) {
      dismiss();
      return;
    }
    progress(video.duration);
    place.textContent = "北京老城";
    land();
    fade = overlay.animate([{ opacity: 1 }, { opacity: 0 }], {
      duration: 580, easing: "ease-in-out", fill: "forwards"
    });
    fade.addEventListener("finish", dismiss, { once: true });
  });
  video.addEventListener("error", dismiss);
  document.addEventListener("visibilitychange", () => {
    if (overlay.hidden || fade) return;
    clearTimeout(watchdog);
    if (document.hidden) {
      playback++;
      video.pause();
    } else {
      startPlayback();
    }
  });
  skip.addEventListener("click", dismiss);
  replay.addEventListener("click", () => play(true));
  overlay.addEventListener("keydown", (event) => {
    if (event.key === "Escape") dismiss();
  });
  overlay.closest("section").addEventListener("click", (event) => {
    if (event.target.closest(".terrain-inspector, .profile")) dismiss();
  }, { capture: true });
  reducedMotion.addEventListener("change", ({ matches }) => { if (matches) dismiss(); });
  return { play, dismiss };
}
