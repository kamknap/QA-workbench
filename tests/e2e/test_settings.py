from playwright.sync_api import Page, expect


def test_connection_test_and_usage(page: Page, project: dict) -> None:
    page.goto("/settings")
    page.get_by_test_id("test-connection").click()
    expect(page.get_by_test_id("connection-status")).to_contain_text("Connected to mock")
    expect(page.get_by_test_id("mock-mode")).to_have_text("ON")
    expect(page.get_by_role("cell", name="system.ping").first).to_be_visible()
