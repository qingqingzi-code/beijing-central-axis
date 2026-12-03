"""Verify the local map-scale tour and its handoff to the interactive map."""
from playwright.sync_api import expect, sync_playwright
from check_preview import EDGE, load, snapshot

URL = "http://127.0.0.1:8765/"


def verify_location(browser, width, height):
    page, errors, _ = load(browser, URL, width, height)
    dialog = page.locator("#location-dialog")
    launch = page.locator("#location-open")
    toggle = page.locator("#location-toggle")
    stage = dialog.locator("[data-location-current]")
    steps = dialog.locator("[data-location-step]")
    credit = page.locator("#location-credit")

    page.locator("[data-region=\"south\"]").click()
    launch.click()
    expect(dialog).to_be_visible()
    expect(toggle).to_have_text("暂停")
    toggle.click()
    expect(credit).to_contain_text("GS(2016)2923号")
    for index, height_px, approval in [(0, 604, "GS(2016)2923号"), (1, 669, "京S(2021)023号")]:
        steps.nth(index).click()
        expect(credit).to_contain_text(approval)
        assert stage.locator("img").evaluate("async img => { await img.decode(); return [img.naturalWidth, img.naturalHeight]; }") == [800, height_px]
        page.wait_for_function("document.querySelector('[data-location-current]').getAnimations().length === 0")
        image = stage.locator("img").bounding_box()
        viewport = dialog.locator(".location-viewport").bounding_box()
        assert image["x"] >= viewport["x"] and image["y"] >= viewport["y"]
        assert image["x"] + image["width"] <= viewport["x"] + viewport["width"] + 1
        assert image["y"] + image["height"] <= viewport["y"] + viewport["height"] + 1
        assert abs(image["width"] / image["height"] - 800 / height_px) < 0.01
        if index == 0:
            snapshot(page, "12-location-china.png" if width > 760 else "12-mobile-location.png")

    steps.nth(2).click()
    expect(stage.locator("canvas")).to_be_visible()
    expect(stage.locator(".leaflet-control-scale-line")).to_be_visible()
    page.keyboard.press("Escape")
    expect(dialog).to_be_hidden()
    expect(page.locator("[data-region=\"south\"]")).to_have_attribute("aria-pressed", "true")
    launch.click()
    page.locator("#location-skip").click()
    expect(dialog).to_be_hidden()
    expect(page.locator("#map .axis-marker")).to_have_count(15)
    overview_zoom = page.locator("#map").get_attribute("data-zoom")

    launch.click()
    expect(steps.nth(1)).to_have_attribute("aria-pressed", "true", timeout=4000)
    expect(steps.nth(2)).to_have_attribute("aria-pressed", "true", timeout=4000)
    expect(dialog).to_be_hidden(timeout=4000)
    expect(page.locator("#map")).to_have_attribute("data-zoom", overview_zoom)
    expect(page.locator("#map .axis-marker")).to_have_count(15)

    page.emulate_media(reduced_motion="reduce")
    launch.click()
    expect(steps.nth(0)).to_have_attribute("aria-pressed", "true")
    expect(toggle).to_have_text("播放")
    steps.nth(3).click()
    expect(dialog).to_be_hidden()
    expect(page.locator("#map")).to_have_attribute("data-zoom", overview_zoom)
    launch.click()
    page.locator("#location-terrain").click()
    expect(dialog).to_be_hidden()
    expect(page.locator("#terrain")).to_be_visible()
    assert not errors, errors
    page.close()


if __name__ == "__main__":
    with sync_playwright() as playwright:
        browser = playwright.chromium.launch(executable_path=EDGE, headless=True)
        for size in [(1440, 900), (390, 844)]:
            verify_location(browser, *size)
        browser.close()
    print("Location tour passed on desktop and mobile")
