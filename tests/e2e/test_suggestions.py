"""AI requirement suggestions (SPEC 5.0a), with the llm function in mock mode."""

import uuid

from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser


def test_review_suggestions_one_at_a_time(page: Page, project: dict, user: SupabaseUser) -> None:
    user.insert("requirements", {"project_id": project["id"], "key": "REQ-1", "title": "Apply a discount code at checkout"})
    page.goto("/requirements")
    page.get_by_test_id("suggest-requirements").click()
    dialog = page.get_by_test_id("suggest-dialog")
    dialog.get_by_test_id("suggest-hint").fill("accounts and orders")
    dialog.get_by_test_id("suggest-start").click()

    title = dialog.get_by_test_id("suggestion-title")
    # The existing requirement is never proposed again.
    expect(title).to_have_value("Reset a forgotten password")
    dialog.get_by_test_id("suggestion-add").click()
    expect(page.get_by_text("REQ-2 added")).to_be_visible()
    expect(dialog.get_by_test_id("suggest-added")).to_have_text("1 requirement added")

    expect(title).to_have_value("Track the status of an order")
    dialog.get_by_test_id("suggestion-next").click()
    expect(title).to_have_value("Manage product stock as an admin")

    # Rewrite with details replaces the suggestion; it can still be edited before adding.
    dialog.get_by_test_id("suggestion-details").fill("one code only, show the reason of errors")
    dialog.get_by_test_id("suggestion-rewrite").click()
    expect(title).to_have_value("Apply one discount code in the cart with clear feedback")
    expect(dialog.get_by_test_id("suggestion-details")).to_have_value("")
    title.fill("Apply one discount code with clear feedback")
    dialog.get_by_test_id("suggestion-add").click()
    expect(dialog.get_by_test_id("suggest-added")).to_have_text("2 requirements added")

    # The next batch was fetched ahead of time and skips everything shown so far.
    expect(title).to_have_value("Save the cart between sessions")
    dialog.get_by_test_id("suggestion-next").click()
    expect(title).to_have_value("Search products by name")
    dialog.get_by_test_id("suggestion-next").click()
    expect(dialog.get_by_test_id("suggest-exhausted")).to_be_visible()

    dialog.get_by_test_id("suggest-finish").click()
    expect(dialog).to_be_hidden()
    expect(page.get_by_test_id("requirement-REQ-2")).to_contain_text("Reset a forgotten password")
    expect(page.get_by_test_id("requirement-REQ-3")).to_contain_text("Apply one discount code with clear feedback")

    saved = user.select("requirements", f"project_id=eq.{project['id']}&order=key")
    assert [r["key"] for r in saved] == ["REQ-1", "REQ-2", "REQ-3"]
    assert saved[1]["body"].startswith("As a Customer, I want to reset my password")
    calls = user.select("llm_usage", "task=eq.requirements.suggest")
    assert len(calls) >= 3 and all(c["status"] == "ok" for c in calls)


def test_suggestions_follow_the_output_language(page: Page, project: dict) -> None:
    page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'pl')")
    page.goto("/requirements")
    page.get_by_test_id("suggest-requirements").click()
    page.get_by_test_id("suggest-start").click()
    expect(page.get_by_test_id("suggestion-title")).to_have_value("Zastosowanie kodu rabatowego w koszyku")
    expect(page.get_by_test_id("suggestion-add")).to_have_text("Dodaj do listy wymagań")


def test_confidential_project_cannot_open_suggestions(page: Page, user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/requirements")
        expect(page.get_by_test_id("suggest-requirements")).to_be_disabled()
        expect(page.get_by_test_id("ai-blocked")).to_be_visible()
    finally:
        user.delete_project(p["id"])
