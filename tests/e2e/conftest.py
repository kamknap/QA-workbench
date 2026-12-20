"""
E2E fixtures. The suite runs against BASE_URL (the built app) wired to a Supabase
stack; CI uses the local stack from `supabase start` with the users from
supabase/seed.sql and the llm function in mock mode.

Environment:
  BASE_URL            app under test (default http://127.0.0.1:4173)
  SUPABASE_URL        API of the same Supabase stack (default local stack)
  SUPABASE_ANON_KEY   publishable key of that stack (required)
  LLM_URL             llm function (default SUPABASE_URL/functions/v1/llm), in mock mode
  SUPABASE_SECRET_KEY local stack only: lets tests reset the test users' llm_usage rows,
                      so the 10-per-minute limit does not throttle the suite
  E2E_EMAIL / E2E_PASSWORD               main test user (default: local seed user)
  E2E_OTHER_EMAIL / E2E_OTHER_PASSWORD   second user for RLS checks
  PLAYWRIGHT_CHROMIUM_EXECUTABLE         optional browser binary
"""

from __future__ import annotations

import os
import uuid
from collections.abc import Iterator
from pathlib import Path

import pytest
from playwright.sync_api import APIRequestContext, Browser, Page, Playwright, expect

from support.supabase_api import SupabaseUser

BASE_URL = os.environ.get("BASE_URL", "http://127.0.0.1:4173").rstrip("/")
SUPABASE_URL = os.environ.get("SUPABASE_URL", "http://127.0.0.1:54321").rstrip("/")
SUPABASE_ANON_KEY = os.environ.get("SUPABASE_ANON_KEY", "")
# Defaults are the local-only seed users (supabase/seed.sql), not real accounts.
SUPABASE_SECRET_KEY = os.environ.get("SUPABASE_SECRET_KEY", "")
# The llm function; LLM_URL overrides it when the function runs outside the stack.
LLM_URL = os.environ.get("LLM_URL", f"{SUPABASE_URL}/functions/v1/llm")
E2E_EMAIL = os.environ.get("E2E_EMAIL", "e2e@qa-workbench.test")
E2E_PASSWORD = os.environ.get("E2E_PASSWORD", "e2e-password-1")
E2E_OTHER_EMAIL = os.environ.get("E2E_OTHER_EMAIL", "other@qa-workbench.test")
E2E_OTHER_PASSWORD = os.environ.get("E2E_OTHER_PASSWORD", "e2e-password-2")

expect.set_options(timeout=10_000)


def pytest_configure(config: pytest.Config) -> None:
    if not SUPABASE_ANON_KEY:
        raise pytest.UsageError("SUPABASE_ANON_KEY is not set (see tests/e2e/conftest.py).")


@pytest.fixture(scope="session")
def base_url() -> str:
    return BASE_URL


@pytest.fixture(scope="session")
def browser_type_launch_args(browser_type_launch_args: dict) -> dict:
    exe = os.environ.get("PLAYWRIGHT_CHROMIUM_EXECUTABLE")
    return {**browser_type_launch_args, **({"executable_path": exe} if exe else {})}


@pytest.fixture(scope="session")
def api_context(playwright: Playwright) -> Iterator[APIRequestContext]:
    ctx = playwright.request.new_context()
    yield ctx
    ctx.dispose()


@pytest.fixture(scope="session")
def user(api_context: APIRequestContext) -> SupabaseUser:
    """The main test user, signed in through the Auth API (for setup and cleanup)."""
    return SupabaseUser.sign_in(api_context, SUPABASE_URL, SUPABASE_ANON_KEY, E2E_EMAIL, E2E_PASSWORD)


@pytest.fixture(scope="session")
def other_user(api_context: APIRequestContext) -> SupabaseUser:
    return SupabaseUser.sign_in(
        api_context, SUPABASE_URL, SUPABASE_ANON_KEY, E2E_OTHER_EMAIL, E2E_OTHER_PASSWORD
    )


@pytest.fixture(scope="session")
def auth_state(browser: Browser, tmp_path_factory: pytest.TempPathFactory) -> Path:
    """Signs in through the UI once and reuses the stored session in every test."""
    path = tmp_path_factory.mktemp("auth") / "state.json"
    context = browser.new_context(base_url=BASE_URL)
    page = context.new_page()
    page.goto("/login")
    page.get_by_label("Email").fill(E2E_EMAIL)
    page.get_by_label("Password").fill(E2E_PASSWORD)
    page.get_by_test_id("sign-in").click()
    expect(page.get_by_test_id("project-switcher").first).to_be_visible()
    context.storage_state(path=path)
    context.close()
    return path


@pytest.fixture
def browser_context_args(browser_context_args: dict, request: pytest.FixtureRequest) -> dict:
    args = {**browser_context_args, "locale": "en-US"}
    if request.node.get_closest_marker("mobile"):
        args |= {"viewport": {"width": 390, "height": 844}, "is_mobile": True, "has_touch": True}
    if "anonymous" not in request.fixturenames:
        args["storage_state"] = request.getfixturevalue("auth_state")
    return args


@pytest.fixture
def anonymous() -> None:
    """Marks a test that must start signed out."""


@pytest.fixture
def project(user: SupabaseUser, page: Page) -> Iterator[dict]:
    """A fresh project, made the active one; deleted (with its files) after the test."""
    created = user.insert("projects", {"name": f"E2E {uuid.uuid4().hex[:8]}"})
    page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{created['id']}')")
    # Keep the interface in English regardless of the previous test.
    page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
    yield created
    user.delete_project(created["id"])


@pytest.fixture(autouse=True)
def fresh_llm_quota(request: pytest.FixtureRequest, api_context: APIRequestContext) -> None:
    """Clears the test users' usage rows before each test (local stack only)."""
    if not SUPABASE_SECRET_KEY:
        return
    res = api_context.delete(
        f"{SUPABASE_URL}/rest/v1/llm_usage?owner_id=in.(11111111-1111-4111-8111-111111111111,22222222-2222-4222-8222-222222222222)",
        headers={"apikey": SUPABASE_SECRET_KEY, "Authorization": f"Bearer {SUPABASE_SECRET_KEY}"},
    )
    assert res.ok, res.text()
