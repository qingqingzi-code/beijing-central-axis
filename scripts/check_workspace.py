"""Check the local workspace layout and transitions between the six panels."""
import json
from playwright.sync_api import sync_playwright
from check_preview import EDGE, load, open_view

URL = "http://127.0.0.1:8765/"
VIEWS = ("overview", "map-section", "terrain", "axis-change", "routes", "sources")

def verify(page):
    nav = page.locator(".workspace-nav")
    start_y = nav.bounding_box()["y"]
    for panel in VIEWS[1:]:
        open_view(page, panel)
        assert page.locator(".workspace-tab[aria-current='page']").get_attribute("href") == "#" + panel
        for other in VIEWS:
            assert page.locator("#" + other).is_visible() == (panel == other)
        page.locator("#workspace-main").evaluate("node => node.scrollTop = 600")
        assert page.evaluate("window.scrollY") == 0
        assert abs(nav.bounding_box()["y"] - start_y) < 2
    page.go_back()
    page.locator("#routes").wait_for()
    page.go_forward()
    page.locator("#sources").wait_for()
    open_view(page, "map-section")
    assert page.locator(".axis-marker").count() == 15
    assert page.locator("#workspace-main").evaluate("node => node.scrollTop") == 0
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")

if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=EDGE, headless=True)
        for width, height in [(1440, 900), (390, 844)]:
            page, errors, _ = load(browser, URL, width, height)
            verify(page)
            assert not errors, errors
            page.close()
        tab = browser.new_page(viewport={"width": 1440, "height": 900})
        assert tab.goto(URL + "#terrain").ok
        tab.locator("#terrain-stop h3").wait_for()
        tab.locator("#terrain-stop button").click()
        assert tab.locator("#details h3").inner_text() == "景山"
        assert tab.locator(".axis-marker").count() == 15
        assert float(tab.locator("#map").get_attribute("data-zoom")) >= 16
        browser.close()
    print(json.dumps({"six_views": "pass", "desktop": "pass", "mobile": "pass",
                      "direct_link": "pass", "history": "pass"}, ensure_ascii=False))






