"""Verify the vertical navigation rules and the stage overlay on a fixed map."""
from playwright.sync_api import expect, sync_playwright
from check_preview import EDGE, load, open_view, snapshot

URL = "http://127.0.0.1:8765/"

def active(page, panel):
    assert page.locator(".workspace-tab[aria-current=page]").get_attribute("href") == "#" + panel

def verify_navigation(page, mobile):
    for panel, heading in [("map-section", "#map-title"), ("terrain", "#terrain-title"), ("routes", "#route-title")]:
        open_view(page, panel)
        page.locator(heading).click()
        active(page, panel)
    open_view(page, "overview")
    page.locator("#cover-title").click()
    active(page, "map-section")
    page.mouse.click(4, 98)
    active(page, "terrain")
    open_view(page, "overview")
    if mobile:
        page.locator("#cover-title").evaluate("""el => {
            const first = new Touch({ identifier: 1, target: el, clientX: 181, clientY: 330 });
            const last = new Touch({ identifier: 1, target: el, clientX: 180, clientY: 175 });
            el.dispatchEvent(new TouchEvent("touchstart", { bubbles: true, touches: [first] }));
            el.dispatchEvent(new TouchEvent("touchend", { bubbles: true, changedTouches: [last] }));
        }""")
        page.locator("#map-section").wait_for()
    else:
        page.locator("#cover-title").hover()
        page.mouse.wheel(200, 0)
        page.wait_for_timeout(100)
        active(page, "overview")
        page.mouse.wheel(0, 120)
        page.locator("#map-section").wait_for()
        page.locator("#map-title").hover()
        page.mouse.wheel(0, -120)
        page.locator("#overview").wait_for()
        open_view(page, "routes")
        page.locator("#workspace-main").evaluate("el => el.style.maxHeight = '350px'")
        page.locator("#route-title").hover()
        page.mouse.wheel(0, 150)
        page.wait_for_function("document.querySelector('#workspace-main').scrollTop > 0")
        active(page, "routes")
        page.locator("#workspace-main").evaluate("el => el.style.maxHeight = ''")

def verify_change(page, mobile):
    open_view(page, "axis-change")
    panel = page.locator("#axis-change")
    assert panel.get_attribute("data-stage") == "1420"
    expect(page.locator("#change-map .leaflet-tooltip")).to_have_count(2)
    assert "现状全轴参照" in page.locator("#change-legend").inner_text()
    scale = page.locator("#change-map .leaflet-control-scale-line").inner_text()
    page.locator("#change-dates button").nth(1).click()
    assert panel.get_attribute("data-stage") == "1553"
    assert "永定门" in page.locator("#change-detail h3").inner_text()
    assert "向南延伸段" in page.locator("#change-legend").inner_text()
    expect(page.locator("#change-map .leaflet-tooltip")).to_have_count(3)
    assert scale == page.locator("#change-map .leaflet-control-scale-line").inner_text()
    snapshot(page, "11-mobile-change.png" if mobile else "11-space-time-change.png", "#axis-change")
    page.locator("#change-dates button").nth(2).click()
    assert panel.get_attribute("data-stage") == "2024"
    assert "15 处" in page.locator("#change-detail").inner_text()
    assert scale == page.locator("#change-map .leaflet-control-scale-line").inner_text()
    page.locator("#change-title").click()
    active(page, "axis-change")
    assert page.evaluate("document.documentElement.scrollWidth === innerWidth")

if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=EDGE, headless=True)
        for width,height in [(1440, 900), (390, 844)]:
            page,errors,_ = load(browser, URL, width, height)
            mobile = width < 760
            verify_navigation(page, mobile)
            verify_change(page, mobile)
            assert not errors, errors
            page.close()
        browser.close()
    print("Vertical navigation, protected content, fixed-map comparison: desktop and mobile passed")


