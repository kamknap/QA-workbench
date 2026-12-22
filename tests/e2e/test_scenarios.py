"""Test Scenario Generator (SPEC 5.2), with the llm function in mock mode."""

import uuid

from playwright.sync_api import Page, expect

from conftest import LLM_URL
from support.supabase_api import SupabaseUser


def add_req(user: SupabaseUser, project: dict, key: str, title: str, body: str = "") -> dict:
    return user.insert(
        "requirements", {"project_id": project["id"], "key": key, "title": title, "body": body}
    )


def cards(page: Page):
    return page.get_by_test_id("scenario-card")


def card(page: Page, key: str):
    return page.locator(f'[data-testid="scenario-card"][data-key="{key}"]')


def test_generate_review_and_save(page: Page, project: dict, user: SupabaseUser) -> None:
    r1 = add_req(user, project, "REQ-1", "Change the cart quantity", "Quantity is 1 to 10.")
    r2 = add_req(user, project, "REQ-2", "Keep the discount code")
    # "Generate scenarios" on a requirement preselects it.
    page.goto("/requirements")
    page.get_by_test_id("requirement-REQ-1").get_by_role("button", name="Actions for REQ-1").click()
    page.get_by_role("menuitem", name="Generate scenarios").click()
    expect(page).to_have_url(f"/scenarios?requirement={r1['id']}")
    expect(page.get_by_test_id("pick-REQ-1")).to_be_checked()
    page.get_by_test_id("pick-REQ-2").check()
    expect(page.get_by_test_id("requirement-count")).to_have_text("2 of 5 requirements selected")

    page.get_by_test_id("depth").get_by_role("radio", name="Smoke").click()
    page.get_by_test_id("add-field-rule").click()
    rule = page.get_by_test_id("field-rule").first
    rule.get_by_label("Field 1 name").fill("Quantity")
    # Incomplete rules block generation; complete ones show the computed values.
    expect(page.get_by_test_id("generate")).to_be_disabled()
    rule.get_by_label("Field 1 min").fill("1")
    rule.get_by_label("Field 1 max").fill("10")
    expect(rule.get_by_test_id("computed-values")).to_contain_text("0, 1, 10, 11")
    page.get_by_test_id("generate").click()

    expect(page.get_by_text("3 test cases generated and saved as drafts")).to_be_visible()
    expect(cards(page)).to_have_count(3)
    expect(page.get_by_test_id("review-summary")).to_have_text("3 cases, 0 accepted, 3 to review")
    saved = user.select("test_cases", f"project_id=eq.{project['id']}&order=key")
    assert [c["key"] for c in saved] == ["TC-001", "TC-002", "TC-003"]
    assert all(c["status"] == "draft" and c["generated"] for c in saved)
    # Boundary values computed in code reach the case data.
    assert saved[0]["steps"][0]["data"] == "0, 1, 10, 11"
    links = user.select("requirement_test_links", f"project_id=eq.{project['id']}")
    assert {l["requirement_id"] for l in links} == {r1["id"], r2["id"]}

    card(page, "TC-001").get_by_test_id("accept").click()
    expect(card(page, "TC-001")).to_have_attribute("data-decision", "accepted")
    card(page, "TC-002").get_by_test_id("discard").click()
    expect(page.get_by_text("TC-002 discarded")).to_be_visible()
    expect(cards(page)).to_have_count(2)

    card(page, "TC-003").get_by_test_id("edit").click()
    sheet = page.get_by_test_id("test-case-sheet")
    sheet.get_by_label("Title").fill("Edited before approval")
    sheet.get_by_test_id("save-tc").click()
    expect(card(page, "TC-003")).to_contain_text("Edited before approval")
    expect(page.get_by_test_id("review-summary")).to_have_text("2 cases, 1 accepted, 1 to review")

    # Drafts survive a reload; accepted cases move to the library.
    page.reload()
    expect(cards(page)).to_have_count(1)
    expect(card(page, "TC-003")).to_be_visible()
    page.get_by_test_id("approve-all").click()
    expect(card(page, "TC-003")).to_have_attribute("data-decision", "accepted")

    rows = user.select("test_cases", f"project_id=eq.{project['id']}&order=key")
    assert [(c["key"], c["status"]) for c in rows] == [("TC-001", "approved"), ("TC-003", "approved")]
    assert rows[1]["title"] == "Edited before approval"
    page.goto("/test-cases")
    expect(page.get_by_test_id("tc-row-TC-001")).to_be_visible()
    usage = user.select("llm_usage", "task=eq.scenarios.generate")
    assert [u["status"] for u in usage] == ["ok"]


def test_pasted_story_in_polish_continues_keys(page: Page, project: dict, user: SupabaseUser) -> None:
    user.insert(
        "test_cases",
        {
            "project_id": project["id"],
            "key": "TC-004",
            "title": "Older case",
            "steps": [{"action": "a", "data": "", "expected": "e"}],
            "status": "approved",
        },
    )
    page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'pl')")
    page.goto("/scenarios")
    page.get_by_role("tab", name="Wklej tekst").click()
    page.get_by_test_id("story-input").fill("Jako klient chcę zmienić ilość produktu w koszyku.")
    page.get_by_test_id("depth").get_by_role("radio", name="Smoke").click()
    page.get_by_test_id("generate").click()

    expect(cards(page)).to_have_count(3)
    expect(card(page, "TC-005")).to_contain_text("Dodanie produktu do koszyka")
    rows = user.select("test_cases", f"project_id=eq.{project['id']}&generated=is.true&order=key")
    assert [c["key"] for c in rows] == ["TC-005", "TC-006", "TC-007"]
    assert user.select("requirement_test_links", f"project_id=eq.{project['id']}") == []


def test_at_most_five_requirements(page: Page, project: dict, user: SupabaseUser) -> None:
    for i in range(1, 7):
        add_req(user, project, f"REQ-{i}", f"Requirement {i}")
    page.goto("/scenarios")
    for i in range(1, 6):
        page.get_by_test_id(f"pick-REQ-{i}").check()
    expect(page.get_by_test_id("pick-REQ-6")).to_be_disabled()
    page.get_by_test_id("pick-REQ-1").uncheck()
    expect(page.get_by_test_id("pick-REQ-6")).to_be_enabled()


def test_add_manually_links_selected_requirement(page: Page, project: dict, user: SupabaseUser) -> None:
    req = add_req(user, project, "REQ-1", "Sign in")
    page.goto("/scenarios")
    page.get_by_test_id("pick-REQ-1").check()
    page.get_by_test_id("add-manual-case").click()
    sheet = page.get_by_test_id("test-case-sheet")
    expect(sheet.get_by_test_id("tc-requirements").get_by_role("checkbox").first).to_be_checked()
    sheet.get_by_label("Title").fill("Sign in with a valid password")
    sheet.get_by_label("Action, step 1").fill("Sign in")
    sheet.get_by_label("Expected result, step 1").fill("The dashboard opens")
    sheet.get_by_test_id("save-tc").click()
    # A case added by hand joins the review list of this visit.
    expect(card(page, "TC-001")).to_contain_text("Sign in with a valid password")
    saved = user.select("test_cases", f"project_id=eq.{project['id']}")[0]
    assert saved["generated"] is False
    links = user.select("requirement_test_links", f"test_case_id=eq.{saved['id']}")
    assert [l["requirement_id"] for l in links] == [req["id"]]


def test_confidential_project_blocks_generation(page: Page, user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/scenarios")
        page.get_by_role("tab", name="Paste text").click()
        page.get_by_test_id("story-input").fill("As a user I want to sign in")
        expect(page.get_by_test_id("generate")).to_be_disabled()
        expect(page.get_by_test_id("ai-blocked")).to_be_visible()
        expect(page.get_by_test_id("add-manual-case")).to_be_enabled()
    finally:
        user.delete_project(p["id"])


def test_requirement_of_another_user_is_rejected(
    user: SupabaseUser, other_user: SupabaseUser, project: dict
) -> None:
    theirs = other_user.insert("projects", {"name": f"E2E other {uuid.uuid4().hex[:6]}"})
    try:
        req = other_user.insert(
            "requirements", {"project_id": theirs["id"], "key": "REQ-1", "title": "Secret"}
        )
        res = user.request.post(
            LLM_URL,
            headers={
                "apikey": user.anon_key,
                "Authorization": f"Bearer {user.access_token}",
                "Content-Type": "application/json",
            },
            data={
                "task": "scenarios.generate",
                "projectId": project["id"],
                "outputLanguage": "en",
                "input": {
                    "requirementIds": [req["id"]],
                    "techniques": ["error_guessing"],
                    "depth": "smoke",
                },
            },
        )
        assert res.status == 400
        assert res.json()["error"]["code"] == "bad_request"
    finally:
        other_user.delete_project(theirs["id"])


def test_discard_all_drafts_after_confirming(page: Page, project: dict, user: SupabaseUser) -> None:
    steps = [{"action": "Open the cart", "data": "", "expected": "The cart is shown"}]
    for i, status in enumerate(["approved", "draft", "draft"], start=1):
        user.insert("test_cases", {"project_id": project["id"], "key": f"TC-00{i}", "title": f"Case {i}",
                                   "steps": steps, "status": status, "generated": True})
    page.goto("/scenarios")
    expect(cards(page)).to_have_count(2)

    page.get_by_test_id("discard-all").click()
    dialog = page.get_by_test_id("discard-all-dialog")
    expect(dialog).to_contain_text("Discard 2 drafts?")
    dialog.get_by_role("button", name="Cancel").click()
    expect(cards(page)).to_have_count(2)

    page.get_by_test_id("discard-all").click()
    page.get_by_test_id("confirm-discard-all").click()
    expect(page.get_by_text("2 drafts discarded")).to_be_visible()
    expect(cards(page)).to_have_count(0)
    rows = user.select("test_cases", f"project_id=eq.{project['id']}")
    assert [(r["key"], r["status"]) for r in rows] == [("TC-001", "approved")]
