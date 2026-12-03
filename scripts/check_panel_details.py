"""Acceptance checks for cover, swipe, in-page routes, and map photo previews."""
from playwright.sync_api import sync_playwright
from check_preview import EDGE, load, open_view, snapshot

URL = "http://127.0.0.1:8765/"

def verify(page, mobile):
    open_view(page, "overview")
    assert page.locator("#overview .cover-hero").is_visible()
    assert page.locator(".workspace-nav a").count() == 6
    page.locator("#cover-title").click()
    page.locator("#map-section").wait_for()
    open_view(page, "overview")
    page.locator("#overview").get_by_text("打开遗产地图", exact=True).click()
    page.locator("#map-section").wait_for()
    mode = page.locator("#map-photo")
    assert page.locator("#workspace-main").evaluate("el => getComputedStyle(el).scrollbarWidth") == "none"
    if not mobile:
        page.locator(".axis-marker[aria-label='景山']").hover()
        assert mode.get_attribute("data-point") == "3"
        assert mode.locator("img").evaluate("img => img.decode().then(() => img.naturalWidth > 0)")
        page.locator("#map-title").hover()
        mode.wait_for(state="hidden")
    marker = page.locator(".axis-marker[aria-label='景山']")
    if mobile:
        marker.tap()
    else:
        marker.click()
    assert mode.is_visible()
    assert mode.get_attribute("data-point") == "3"

    open_view(page, "overview")
    assert page.locator("#history-tabs button").count() == 5
    page.locator("#history-tabs").get_by_text("1553", exact=True).click()
    assert "中轴向南延伸" in page.locator("#history-detail h3").inner_text()
    assert page.locator(".workspace-tab[aria-current]").get_attribute("href") == "#overview"
    if not mobile:
        snapshot(page, "07-history.png", "#overview")

    open_view(page, "routes")
    page.locator("#route-cards button").first.click()
    assert page.locator("#route-overview").is_hidden()
    assert page.locator("#route-result").get_attribute("data-region") == "north"
    assert page.locator("#route-map .route-pin").count() == 2
    page.locator("#route-chips").get_by_role("button", name="南段").click()
    assert page.locator("#route-map .route-pin").count() == 5
    page.locator("#route-result-stops").get_by_role("button", name="天坛", exact=False).click()
    assert page.locator("#route-stop-detail h4").inner_text() == "天坛"
    assert page.locator(".workspace-tab[aria-current]").get_attribute("href") == "#routes"
    if not mobile:
        snapshot(page, "08-route-in-page.png", "#routes")
    page.locator("#route-close").click()
    assert page.locator("#route-overview").is_visible()
    assert page.locator("#route-result").is_hidden()
    open_view(page, "overview")
    if mobile:
        page.locator("#cover-title").evaluate("""el => {
            const start = new Touch({identifier:1, target:el, clientX:190, clientY:345});
            const end = new Touch({identifier:1, target:el, clientX:191, clientY:171});
            el.dispatchEvent(new TouchEvent("touchstart", {bubbles:true, touches:[start]}));
            el.dispatchEvent(new TouchEvent("touchend", {bubbles:true, changedTouches:[end]}));
        }""")
    else:
        page.locator("#cover-title").hover()
        page.mouse.wheel(0, 105)
    page.locator("#map-section").wait_for()
    assert page.evaluate("window.scrollY === 0 && document.documentElement.scrollWidth === innerWidth")

if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=EDGE, headless=True)
        for width, height in [(1440, 900), (390, 844)]:
            page, errors, _ = load(browser, URL, width, height)
            verify(page, width < 760)
            assert not errors, errors
            page.close()
        browser.close()
    print("Cover / gestures / timeline / in-page tours / hover and tap: desktop and mobile passed")





