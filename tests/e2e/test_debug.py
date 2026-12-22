"""Debug Assistant (SPEC 5.7), LLM in mock mode."""

import re
import uuid

import pytest
from playwright.sync_api import Page, expect

from support.images import png
from support.supabase_api import SupabaseUser

TIMEOUT = """TimeoutError: Locator.click: Timeout 30000ms exceeded.
Call log:
  - waiting for get_by_role("button", name="Apply")"""
CODE = 'def test_apply(page):\n    page.get_by_role("button", name="Apply").click()\n'


def analyze(page: Page) -> None:
    page.get_by_test_id("debug-analyze").click()
    expect(page.get_by_test_id("debug-result")).to_be_visible()


def test_analyze_a_timeout_with_screenshot_upload(page: Page, project: dict, user: SupabaseUser) -> None:
    page.goto("/debug")
    expect(page.get_by_test_id("debug-empty")).to_be_visible()
    expect(page.get_by_test_id("debug-analyze")).to_be_disabled()
    page.get_by_test_id("debug-error").fill(TIMEOUT)
    page.get_by_test_id("debug-code").fill(CODE)
    page.get_by_test_id("debug-upload-input").set_input_files(
        files=[{"name": "failure.png", "mimeType": "image/png", "buffer": png()}]
    )
    expect(page.get_by_test_id("screenshot-picker").get_by_role("button", pressed=True)).to_have_count(1)
    analyze(page)

    expect(page.get_by_test_id("debug-result").get_by_test_id("debug-category")).to_have_attribute("data-category", "timing_flaky")
    expect(page.get_by_test_id("debug-confidence")).to_have_attribute("aria-valuenow", "80")
    # The evidence is highlighted where it was found in the pasted error.
    expect(page.get_by_test_id("debug-source-error").locator("mark")).to_have_text(
        "TimeoutError: Locator.click: Timeout 30000ms exceeded."
    )
    expect(page.get_by_test_id("code-view")).to_contain_text("to_be_enabled()")
    expect(page.get_by_test_id("debug-create-bug")).to_have_count(0)

    saved = user.select("debug_sessions", f"project_id=eq.{project['id']}")
    assert len(saved) == 1
    assert saved[0]["category"] == "timing_flaky" and saved[0]["platform"] == "web"
    assert saved[0]["input"]["code"] == CODE.strip() and saved[0]["input"]["assetId"]
    expect(page.get_by_test_id("debug-history-item")).to_have_count(1)


def test_product_bug_hands_off_to_bug_report_in_polish(page: Page, project: dict) -> None:
    page.goto("/debug")
    page.get_by_role("radio", name="AI output in Polish").click()
    page.get_by_test_id("debug-error").fill("AssertionError: expected total 90.00\nActual: 100.00")
    analyze(page)
    expect(page.get_by_test_id("debug-result").get_by_test_id("debug-category")).to_have_text("Product bug")
    expect(page.get_by_test_id("debug-explanation")).to_contain_text("błąd produktu")
    expect(page.get_by_test_id("debug-fix-steps")).to_contain_text("Zgłoś różnicę")

    page.get_by_test_id("debug-create-bug").click()
    expect(page).to_have_url("/bug-report")
    notes = page.get_by_label("Raw notes")
    expect(notes).to_have_value(re.compile(r"^Diagnoza nieudanego testu: .*błąd produktu", re.S))
    expect(notes).to_have_value(re.compile(r"Błąd:\nAssertionError: expected total 90\.00"))


def test_history_reopen_and_delete(page: Page, project: dict) -> None:
    page.goto("/debug")
    page.get_by_test_id("debug-error").fill("Error: locator not found: #apply")
    analyze(page)
    expect(page.get_by_test_id("debug-result").get_by_test_id("debug-category")).to_have_attribute("data-category", "locator")
    page.reload()
    expect(page.get_by_test_id("debug-empty")).to_be_visible()
    page.get_by_test_id("debug-history-item").get_by_role("button").first.click()
    expect(page.get_by_test_id("debug-result").get_by_test_id("debug-category")).to_have_attribute("data-category", "locator")
    page.get_by_test_id("delete-debug-session").click()
    expect(page.get_by_test_id("debug-history-item")).to_have_count(0)
    expect(page.get_by_test_id("debug-empty")).to_be_visible()


def test_evidence_not_in_input_shows_reason_and_try_again(page: Page, project: dict) -> None:
    page.goto("/debug")
    page.get_by_test_id("debug-error").fill("Error: something failed #badquote")
    page.get_by_test_id("debug-analyze").click()
    expect(page.get_by_test_id("generate-error")).to_contain_text("The model returned an invalid result")
    expect(page.get_by_test_id("invalid-detail")).to_contain_text("evidence not found in the input")
    expect(page.get_by_test_id("retry-generate")).to_be_visible()


def test_debug_this_from_generated_code(page: Page, project: dict) -> None:
    page.goto("/code")
    page.get_by_role("tab", name="Scenario text").click()
    page.get_by_test_id("code-scenario").fill("Apply a discount code")
    page.get_by_test_id("code-generate").click()
    expect(page.get_by_test_id("code-result")).to_be_visible()
    page.get_by_test_id("debug-this").click()
    expect(page).to_have_url("/debug")
    expect(page.get_by_test_id("debug-code")).to_have_value(re.compile(r"def test_case_1\(page: Page\)"))
    expect(page.get_by_test_id("debug-platform")).to_have_text("Web")


def test_confidential_project_blocks_debug(page: Page, user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/debug")
        page.get_by_test_id("debug-error").fill(TIMEOUT)
        expect(page.get_by_test_id("debug-analyze")).to_be_disabled()
        expect(page.get_by_test_id("ai-blocked")).to_be_visible()
    finally:
        user.delete_project(p["id"])


def test_debug_sessions_are_private(user: SupabaseUser, other_user: SupabaseUser, project: dict) -> None:
    result = {"category": "locator", "confidence": 0.5, "explanation": "x", "evidence": ["x"],
              "fixKind": "steps", "fix": "x", "howToVerify": "x", "prevention": "x"}
    mine = user.insert("debug_sessions", {
        "project_id": project["id"], "platform": "web", "category": "locator", "result": result,
        "input": {"code": "", "error": "x", "logs": "", "assetId": None},
    })
    assert other_user.select("debug_sessions", f"id=eq.{mine['id']}") == []
    res = other_user.rest("POST", "debug_sessions", data={
        "project_id": project["id"], "platform": "web", "category": "locator", "result": result,
        "input": {"code": "", "error": "x", "logs": "", "assetId": None},
    })
    assert res.status in (403, 400), res.text()


@pytest.mark.mobile
def test_debug_stacks_on_phone(page: Page, project: dict) -> None:
    page.goto("/debug")
    page.get_by_test_id("debug-error").fill(TIMEOUT)
    analyze(page)
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
