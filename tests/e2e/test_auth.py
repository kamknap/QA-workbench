import re

from playwright.sync_api import Page, expect

from conftest import E2E_EMAIL, E2E_PASSWORD


def test_protected_route_redirects_to_login(anonymous: None, page: Page) -> None:
    page.goto("/bug-report")
    expect(page).to_have_url(re.compile(r"/login$"))
    expect(page.get_by_role("heading", name="Sign in")).to_be_visible()


def test_wrong_password_shows_error(anonymous: None, page: Page) -> None:
    page.goto("/login")
    page.get_by_label("Email").fill(E2E_EMAIL)
    page.get_by_label("Password").fill("not-the-password")
    page.get_by_test_id("sign-in").click()
    expect(page.get_by_role("alert")).to_have_text("Wrong email or password.")
    expect(page).to_have_url(re.compile(r"/login$"))


def test_sign_in_returns_to_requested_page_and_sign_out(anonymous: None, page: Page) -> None:
    page.goto("/requirements")
    page.get_by_label("Email").fill(E2E_EMAIL)
    page.get_by_label("Password").fill(E2E_PASSWORD)
    page.get_by_test_id("sign-in").click()
    expect(page).to_have_url(re.compile(r"/requirements$"))

    page.goto("/settings")
    page.get_by_test_id("settings-sign-out").click()
    expect(page).to_have_url(re.compile(r"/login$"))
    # The session is gone, not only hidden.
    page.goto("/settings")
    expect(page).to_have_url(re.compile(r"/login$"))
