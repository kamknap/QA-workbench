"""Regression Selector (SPEC 5.10), LLM in mock mode."""

import csv
import io
import uuid

import pytest
from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser

STEPS = [{"action": "Do it", "data": "", "expected": "It works"}]
CHANGE = "The order total now applies the discount after shipping."


@pytest.fixture
def library(project: dict, user: SupabaseUser) -> dict:
    pid = project["id"]
    req = user.insert("requirements", {"project_id": pid, "key": "REQ-1", "title": "Profile photo upload"})
    cases = {}
    for key, title in [
        ("TC-001", "Profile photo upload"),
        ("TC-002", "Order total includes shipping"),
        ("TC-003", "Login with a valid password"),
        ("TC-004", "Discount code lowers the order total"),
    ]:
        cases[key] = user.insert("test_cases", {"project_id": pid, "key": key, "title": title, "steps": STEPS})
    user.insert("requirement_test_links", {"project_id": pid, "requirement_id": req["id"], "test_case_id": cases["TC-001"]["id"]})
    return {"requirement": req, "cases": cases}


def run(page: Page) -> None:
    page.get_by_test_id("reg-run").click()
    expect(page.get_by_test_id("reg-result")).to_be_visible()


def test_rank_cases_for_a_change(page: Page, project: dict, library: dict, user: SupabaseUser) -> None:
    page.goto("/regression")
    expect(page.get_by_test_id("reg-empty")).to_be_visible()
    expect(page.get_by_test_id("reg-library")).to_have_text("4 test cases in the library will be considered.")
    expect(page.get_by_test_id("reg-run")).to_be_disabled()
    page.get_by_test_id("reg-change").fill(CHANGE)
    page.get_by_test_id("reg-req").filter(has_text="REQ-1").get_by_role("checkbox").check()
    run(page)

    cases = page.get_by_test_id("reg-case")
    expect(cases).to_have_count(3)
    expect(cases.nth(0)).to_have_attribute("data-key", "TC-001")
    expect(cases.nth(0).get_by_test_id("reg-linked")).to_be_visible()
    expect(cases.nth(1)).to_have_attribute("data-key", "TC-004")
    expect(cases.nth(1)).to_have_attribute("data-risk", "high")
    expect(cases.nth(1)).to_contain_text("Discount code lowers the order total")
    expect(page.get_by_test_id("reg-areas")).to_contain_text("Checkout")
    expect(page.get_by_test_id("reg-untested")).to_contain_text("Refunds")

    page.get_by_test_id("reg-filter-medium").click()
    expect(cases).to_have_count(0)
    page.get_by_test_id("reg-filter-all").click()

    with page.expect_download() as info:
        page.get_by_test_id("reg-download-csv").click()
    rows = list(csv.reader(io.StringIO(open(info.value.path(), encoding="utf-8-sig").read())))
    assert rows[0] == ["key", "title", "risk", "linked_requirement", "rationale"]
    assert rows[1][:4] == ["TC-001", "Profile photo upload", "high", "yes"]

    saved = user.select("regression_runs", f"project_id=eq.{project['id']}")
    assert len(saved) == 1 and saved[0]["requirement_ids"] == [library["requirement"]["id"]]
    expect(page.get_by_test_id("reg-history-item")).to_have_count(1)

    cases.nth(1).get_by_role("link").click()
    expect(page).to_have_url(f"/test-cases?tc={library['cases']['TC-004']['id']}")


def test_untested_area_opens_scenarios_in_polish(page: Page, project: dict, library: dict) -> None:
    page.goto("/regression")
    page.get_by_role("radio", name="AI output in Polish").click()
    page.get_by_test_id("reg-change").fill(CHANGE)
    run(page)
    expect(page.get_by_test_id("reg-untested")).to_contain_text("Zwroty")
    page.get_by_test_id("reg-generate-scenarios").click()
    expect(page).to_have_url("/scenarios")
    expect(page.get_by_test_id("story-input")).to_have_value("Obszar bez przypadków testowych: Zwroty\nCo przetestować: Sprawdź, czy zwrot używa nowej sumy, także z rabatami.")


def test_unknown_key_shows_reason_and_try_again(page: Page, project: dict, library: dict) -> None:
    page.goto("/regression")
    page.get_by_test_id("reg-change").fill("Order total #badkey")
    page.get_by_test_id("reg-run").click()
    expect(page.get_by_test_id("generate-error")).to_contain_text("The model returned an invalid result")
    expect(page.get_by_test_id("invalid-detail")).to_contain_text("unknown test case key: TC-999")
    expect(page.get_by_test_id("retry-generate")).to_be_visible()


def test_no_test_cases_points_to_scenarios(page: Page, project: dict) -> None:
    page.goto("/regression")
    page.get_by_test_id("reg-change").fill(CHANGE)
    expect(page.get_by_test_id("reg-library")).to_contain_text("no saved test cases yet")
    expect(page.get_by_test_id("reg-run")).to_be_disabled()


def test_history_reopen_and_delete(page: Page, project: dict, library: dict) -> None:
    page.goto("/regression")
    page.get_by_test_id("reg-change").fill(CHANGE)
    run(page)
    page.reload()
    expect(page.get_by_test_id("reg-empty")).to_be_visible()
    page.get_by_test_id("reg-history-item").get_by_role("button").first.click()
    expect(page.get_by_test_id("reg-case")).to_have_count(2)
    expect(page.get_by_test_id("reg-change")).to_have_value(CHANGE)
    page.get_by_test_id("delete-reg-run").click()
    expect(page.get_by_test_id("reg-history-item")).to_have_count(0)
    expect(page.get_by_test_id("reg-empty")).to_be_visible()


def test_confidential_project_blocks_regression(page: Page, user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        user.insert("test_cases", {"project_id": p["id"], "key": "TC-001", "title": "A", "steps": STEPS})
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/regression")
        page.get_by_test_id("reg-change").fill(CHANGE)
        expect(page.get_by_test_id("reg-run")).to_be_disabled()
        expect(page.get_by_test_id("ai-blocked")).to_be_visible()
    finally:
        user.delete_project(p["id"])


def test_regression_runs_are_private(user: SupabaseUser, other_user: SupabaseUser, project: dict) -> None:
    row = {"project_id": project["id"], "change_text": "x", "result": {"selected": [], "areas": [], "untestedAreas": []}}
    mine = user.insert("regression_runs", row)
    assert other_user.select("regression_runs", f"id=eq.{mine['id']}") == []
    res = other_user.rest("POST", "regression_runs", data=row)
    assert res.status in (403, 400), res.text()


@pytest.mark.mobile
def test_regression_stacks_on_phone(page: Page, project: dict, library: dict) -> None:
    page.goto("/regression")
    page.get_by_test_id("reg-change").fill(CHANGE)
    run(page)
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
