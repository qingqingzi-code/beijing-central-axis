"""Browser acceptance checks for the globe-to-terrain entrance."""
import argparse

from playwright.sync_api import expect, sync_playwright
from check_preview import EDGE, load, open_view, snapshot


def check_intro(browser, url, width, height, capture):
    page, errors, _ = load(browser, url, width, height)
    intro = page.locator("#terrain-intro")
    globe = page.locator("#terrain-intro-video")
    caption = page.locator("#terrain-intro-place")
    skip = page.locator("#terrain-intro-skip")
    replay = page.locator("#terrain-intro-replay")
    live = page.locator("#terrain-live")
    caption.evaluate("""el => {
        window.seenTerrainCaptions = [];
        const observer = new MutationObserver(() => window.seenTerrainCaptions.push(el.textContent));
        observer.observe(el, { childList: true });
    }""")

    open_view(page, "terrain")
    expect(intro).to_be_visible()
    expect(caption).to_have_text("地球全景")
    assert live.evaluate("el => el.inert")
    page.wait_for_function("document.querySelector('#terrain-intro-video').currentTime > 0.15")
    assert globe.evaluate("video => video.videoWidth") == 720
    expect(intro).to_be_hidden(timeout=6500)
    assert globe.evaluate("video => video.ended")
    assert page.evaluate("window.seenTerrainCaptions") == ["东亚 · 华北", "定位北京", "北京老城"]
    assert not live.evaluate("el => el.inert")
    expect(page.locator("#terrain-canvas")).to_have_attribute("data-pitch", "0.700")

    replay.click()
    expect(skip).to_be_focused()
    if capture:
        page.wait_for_function("document.querySelector('#terrain-intro-video').currentTime > 0.15")
        globe.evaluate("video => video.pause()")
        snapshot(page, "13-terrain-fly-in.png" if width > 760 else "13-mobile-terrain-fly-in.png")
    skip.click()
    expect(intro).to_be_hidden()
    expect(replay).to_be_focused()

    replay.click()
    open_view(page, "map-section")
    assert globe.evaluate("video => video.paused")
    open_view(page, "terrain")
    expect(intro).to_be_visible()
    expect(caption).to_have_text("地球全景")
    page.emulate_media(reduced_motion="reduce")
    expect(intro).to_be_hidden()
    page.reload(wait_until="domcontentloaded")
    expect(page.locator("#terrain-stop h3")).to_have_text("景山")
    expect(intro).to_be_hidden()
    expect(page.locator("#terrain-canvas")).to_have_attribute("data-pitch", "0.700")
    for entry in ["#overview .hero-actions a[href='#terrain']", ".workspace-nav a[href='#terrain']"]:
        open_view(page, "overview")
        page.locator(entry).click()
        expect(intro).to_be_visible()
        page.wait_for_function("document.querySelector('#terrain-intro-video').currentTime > 0.15")
        skip.click()
        expect(intro).to_be_hidden()
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8765/")
    parser.add_argument("--screenshots", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=EDGE, headless=True)
        for width, height in [(1440, 900), (390, 844)]:
            check_intro(browser, args.url, width, height, args.screenshots)
        browser.close()
    print("Globe fly-in and terrain handoff passed on desktop and mobile")
