"""Browser acceptance checks and representative screenshots for the static map."""
import argparse
import json
from pathlib import Path
import time
from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]
EDGE = r"C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe"

def snapshot(page, name, selector=None, top=0):
    if selector:
        page.evaluate("(arg) => {const main = document.querySelector('#workspace-main'); const target = document.querySelector(arg.selector); main.scrollTo({top:target.getBoundingClientRect().top - main.getBoundingClientRect().top + main.scrollTop + arg.top,behavior:'instant'})}",
                      {"selector": selector, "top": top})
    page.wait_for_timeout(180)
    page.screenshot(path=ROOT / "screenshots" / name, animations="disabled")

def open_view(page, name):
    page.locator(f".workspace-nav a[href='#{name}']").click()
    page.locator(f"#{name}").wait_for()

def load(browser, url, width, height):
    page = browser.new_page(viewport={"width": width, "height": height}, device_scale_factor=1,
                            is_mobile=width < 680, has_touch=width < 680)
    errors = []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("console", lambda msg: errors.append(msg.text) if msg.type == "error" else None)
    page.on("response", lambda response: errors.append(f"{response.status} {response.url}") if response.status >= 400 else None)
    start = time.perf_counter()
    response = page.goto(url, wait_until="networkidle")
    assert response and response.ok, response.status if response else url
    open_view(page, "map-section")
    page.locator(".site-button").first.wait_for()
    elapsed = round(time.perf_counter() - start, 2)
    assert page.locator(".axis-marker").count() == 15
    assert page.locator(".site-button").count() == 15
    assert page.locator("#author").inner_text().startswith("ShenSiyi")
    assert page.locator(".leaflet-control-scale-line").is_visible()
    assert page.locator("#map-error").is_hidden()
    return page, errors, elapsed

def desktop_checks(browser, url, capture):
    page, errors, elapsed = load(browser, url, 1440, 1050)
    if capture:
        snapshot(page, "01-desktop-overview.png")
        snapshot(page, "02-map-legend.png", "#map-section", 12)

    page.locator(".site-button[data-point='2']").click()
    assert page.locator("#details h3").inner_text() == "万宁桥"
    assert page.locator(".leaflet-popup").inner_text().startswith("万宁桥")
    assert float(page.locator("#map").get_attribute("data-zoom")) >= 16
    page.locator(".site-button[data-point='4']").click()
    assert page.locator(".leaflet-popup").inner_text().startswith("故宫")
    assert "午门" in page.locator("#details .visit-note").inner_text()
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    page.get_by_role("button", name="复制地标链接").click()
    page.get_by_text("已复制", exact=True).wait_for()
    shared = page.evaluate("navigator.clipboard.readText()")
    assert shared.endswith("?point=4#map-section")
    assert page.goto(shared).ok
    page.locator("#details h3").get_by_text("故宫", exact=True).wait_for()

    page.locator("#reset").click()
    page.locator(".axis-marker[aria-label='永定门']").click()
    assert page.locator("#details h3").inner_text() == "永定门"
    assert float(page.locator("#map").get_attribute("data-zoom")) >= 16

    page.locator("#pair-buttons button").first.click()
    assert page.locator(".axis-marker").count() == 2
    assert "直线相距约" in page.locator("#details").inner_text()
    page.locator("[data-region='north']").click()
    assert page.locator(".axis-marker").count() == 2
    page.select_option("#category", "rite")
    assert page.locator(".empty").is_visible()
    page.locator("[data-region='palace']").click()
    page.select_option("#category", "rite")
    assert page.locator(".site-button").count() == 2

    open_view(page, "routes")
    page.locator("#route-cards button").last.click()
    assert page.locator("#route-result").get_attribute("data-region") == "south"
    assert page.locator("#route-result-stops button").count() == 5
    page.locator("#route-close").click()
    open_view(page, "sources")
    assert page.locator("#sources a").first.is_visible()
    assert not errors, errors
    page.close()
    return elapsed

def mobile_checks(browser, url, capture):
    page, errors, elapsed = load(browser, url, 390, 844)
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    assert page.locator(".legend").get_attribute("open") is None
    page.locator(".legend summary").click()
    legend = page.locator(".legend").bounding_box()
    compass = page.locator("#map-section .north-mark").bounding_box()
    map_bounds = page.locator("#map").bounding_box()
    assert legend["x"] > map_bounds["x"] and legend["x"] + legend["width"] < map_bounds["x"] + map_bounds["width"]
    assert legend["y"] > compass["y"] + compass["height"]
    page.locator(".legend summary").click()
    page.locator("[data-region='palace']").click()
    assert page.locator("#details h3").inner_text() == "故宫与景山"
    page.locator("[data-point='4']").click()
    assert "午门" in page.locator("#details").inner_text()
    assert page.locator(".leaflet-popup").is_visible()
    assert page.locator("#details .official").get_attribute("href") == "https://www.dpm.org.cn/Visit.html"
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")
    if capture:
        snapshot(page, "03-mobile-detail.png", ".map-area")
    assert not errors, errors
    page.close()
    return elapsed

if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("--url", default="http://127.0.0.1:8765/")
    parser.add_argument("--screenshots", action="store_true")
    args = parser.parse_args()
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=EDGE, headless=True)
        desktop = desktop_checks(browser, args.url, args.screenshots)
        mobile = mobile_checks(browser, args.url, args.screenshots)
        browser.close()
    print(json.dumps({"desktop": "pass", "mobile_390x844": "pass", "console_error_count": 0,
                      "desktop_ready_seconds_with_network_idle": desktop,
                      "mobile_ready_seconds_with_network_idle": mobile}, ensure_ascii=False))






