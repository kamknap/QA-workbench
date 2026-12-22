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


@pytest.mark.mobile
def test_bugs_show_as_cards_on_phone(page: Page, project: dict, user) -> None:
    user.insert("bug_reports", {"project_id": project["id"], "key": "BUG-1", "title": "Checkout button hidden"})
    page.goto("/bugs")
    cards = page.get_by_test_id("bug-cards")
    expect(cards).to_be_visible()
    expect(page.get_by_test_id("bug-table")).to_be_hidden()
    cards.get_by_role("button", name="BUG-1 Checkout button hidden").click()
    expect(page.get_by_test_id("bug-sheet")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth") <= 390


@pytest.mark.mobile
def test_test_cases_show_as_cards_on_phone(page: Page, project: dict, user) -> None:
    user.insert(
        "test_cases",
        {"project_id": project["id"], "key": "TC-001", "title": "Sign in works", "steps": [{"action": "a", "data": "", "expected": "b"}]},
    )
    page.goto("/test-cases")
    cards = page.get_by_test_id("tc-cards")
    expect(cards).to_be_visible()
    expect(page.get_by_test_id("tc-table")).to_be_hidden()
    cards.get_by_role("button", name="TC-001 Sign in works").click()
    expect(page.get_by_test_id("test-case-sheet")).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth") <= 390


@pytest.mark.mobile
def test_test_code_stacks_on_phone(page: Page, project: dict) -> None:
    page.goto("/code")
    page.get_by_role("tab", name="Scenario text").click()
    page.get_by_test_id("code-scenario").fill("Open the home page and sign in.")
    page.get_by_test_id("code-generate").click()
    expect(page.get_by_test_id("code-result")).to_be_visible()
    # Long code lines scroll inside the code view, not the page.
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
