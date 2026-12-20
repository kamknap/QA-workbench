import pytest
from playwright.sync_api import Page, expect


@pytest.mark.mobile
def test_navigation_drawer_on_phone(page: Page, project: dict) -> None:
    page.goto(f"/projects/{project['id']}")
    expect(page.get_by_label("Name", exact=True)).to_be_visible()
    page.get_by_role("button", name="Open navigation").click()
    drawer = page.get_by_test_id("nav-drawer")
    expect(drawer).to_be_visible()
    drawer.get_by_test_id("nav-requirements").click()
    expect(page.get_by_role("heading", name="Requirements")).to_be_visible()
    # Content fits a 390 px screen without horizontal scrolling.
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
