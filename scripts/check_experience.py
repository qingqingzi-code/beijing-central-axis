"""Acceptance tests for the 3D terrain, gallery, timeline, and tour guide."""
import argparse
import json
from pathlib import Path
from playwright.sync_api import sync_playwright
from check_preview import EDGE, load, open_view, snapshot

ROOT = Path(__file__).resolve().parents[1]

def check_data():
    data = ROOT / "dist" / "data"
    terrain = json.loads((data / "terrain.json").read_text(encoding="utf-8"))
    assert len(terrain["elevation"]) == terrain["rows"] * terrain["columns"]
    assert min(terrain["elevation"]) == terrain["min"]
    assert max(terrain["elevation"]) == terrain["max"]
    experience = json.loads((data / "experience.json").read_text(encoding="utf-8"))
    assets = ROOT / "dist" / "assets"
    assert len(experience["photos"]) == 7
    for photo in experience["photos"]:
        assert (assets / photo["asset"]).stat().st_size > 0
        assert (assets / photo["thumb"]).stat().st_size > 0
        assert photo["source"].startswith("https://commons.wikimedia.org/")
    return terrain

def terrain_checks(page, capture, phone):
    open_view(page, "terrain")
    canvas = page.locator("#terrain-canvas")
    page.locator("#terrain-stop h3").wait_for()
    page.locator("#terrain-intro").wait_for(state="hidden")
    page.wait_for_function("document.querySelector('#terrain-canvas').dataset.yaw != null")
    assert page.locator("#terrain-stop h3").inner_text() == "景山"
    assert canvas.evaluate("""canvas => {
        const pixels = canvas.getContext("2d").getImageData(0, 0, canvas.width, canvas.height).data;
        return pixels.some((value, i) => i % 4 === 3 && value > 0);
    }""")
    if capture:
        screenshot = "06-mobile-terrain.png" if phone else "04-terrain-study.png"
        snapshot(page, screenshot, "#terrain")
    page.locator("#terrain-top").click()
    page.wait_for_function("Number(document.querySelector('#terrain-canvas').dataset.pitch) > 1.55")
    page.locator("#terrain-reset").click()
    page.wait_for_function("Math.abs(Number(document.querySelector('#terrain-canvas').dataset.yaw) + .47) < .01")
    canvas.focus()
    canvas.press("ArrowRight")
    page.wait_for_function("Number(document.querySelector('#terrain-canvas').dataset.yaw) > -.34")
    if not phone:
        canvas.scroll_into_view_if_needed()
        box = canvas.bounding_box()
        x, y = box["x"] + box["width"] * 0.48, box["y"] + box["height"] * 0.45
        page.mouse.move(x, y)
        page.mouse.down()
        page.mouse.move(x + 43, y - 17, steps=6)
        page.mouse.up()
        page.wait_for_function("Number(document.querySelector('#terrain-canvas').dataset.yaw) > -.04")
    slider = page.locator("#terrain-exaggerate")
    slider.focus()
    slider.press("End")
    assert page.locator("#terrain-exaggeration").inner_text() == "×24"
    page.locator("#terrain-play").click()
    assert page.locator("#terrain-stop h3").inner_text() == "钟鼓楼"
    if not phone:
        page.wait_for_function("document.querySelector('#terrain').dataset.selected === '2'")
    page.locator("#terrain-play").click()
    assert page.locator("#terrain-play").get_attribute("aria-pressed") == "false"
    page.locator("#terrain-places").get_by_role("button", name="天坛", exact=True).click()
    assert page.locator("#terrain-stop h3").inner_text() == "天坛"
    page.locator("#terrain-stop button").click()
    assert page.locator("#details h3").inner_text() == "天坛"

def gallery_checks(page, capture):
    open_view(page, "map-section")
    page.locator("#reset").click()
    marker = page.locator(".axis-marker[aria-label='故宫']")
    if page.viewport_size["width"] < 760:
        marker.tap()
    else:
        marker.hover()
    card = page.locator(".map-photo-open")
    card.wait_for()
    card.click()
    modal = page.locator("#site-photo-dialog")
    modal.wait_for()
    assert page.locator("#site-photo-title").inner_text() == "从景山南望宫城"
    assert "屋顶" in page.locator("#site-photo-copy").inner_text()
    assert page.locator("#site-photo-image").evaluate("img => img.decode().then(() => img.naturalWidth > 0)")
    if capture:
        snapshot(page, "05-gallery.png")
    page.locator("#site-photo-zoom").click()
    assert modal.evaluate("el => el.classList.contains('photo-zoomed')")
    assert page.locator("#site-photo-copy").is_hidden()
    page.locator("#site-photo-image-button").click()
    assert page.locator("#site-photo-copy").is_visible()
    page.locator("#site-photo-close").click()
    assert modal.is_hidden()
    assert page.locator(".workspace-tab[aria-current]").get_attribute("href") == "#map-section"
    page.locator(".site-button[data-point='15']").click()
    page.locator("#details .photo-detail-link").click()
    page.locator("#site-photo-choices").get_by_role("button",name="2009",exact=False).click()
    assert "2009" in page.locator("#site-photo-kicker").inner_text()
    page.keyboard.press("Escape")
    assert modal.is_hidden()


def planner_checks(page):
    open_view(page, "overview")
    page.locator("#history-tabs").get_by_text("1553", exact=True).click()
    assert "中轴向南延伸" in page.locator("#history-detail h3").inner_text()
    page.locator("#history-detail").get_by_role("button",name="在地图看对应地标").click()
    assert page.locator("#details h3").inner_text() == "永定门"
    open_view(page, "routes")
    page.locator("#route-practice details").nth(1).locator("summary").click()
    page.locator("#route-practice .route-stops").nth(1).get_by_text("景山", exact=True).click()
    assert page.locator("#route-stop-detail h4").inner_text() == "景山"
    page.locator("#route-close").click()
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8765/")
    parser.add_argument("--screenshots", action="store_true")
    args = parser.parse_args()
    terrain = check_data()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=EDGE, headless=True)
        for width, height in [(1440, 1050), (390, 844)]:
            page, errors, _ = load(browser, args.url, width, height)
            phone = width < 680
            if phone:
                page.emulate_media(reduced_motion="reduce")
            terrain_checks(page, args.screenshots, phone)
            gallery_checks(page, args.screenshots and not phone)
            planner_checks(page)
            assert not errors, errors
            page.close()
        browser.close()
    print(json.dumps({"desktop": "pass", "mobile_390x844": "pass", "console_error_count": 0,
                      "elevation_samples": len(terrain["elevation"]), "photos": 7}, ensure_ascii=False))







