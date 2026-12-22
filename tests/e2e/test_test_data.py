"""Test Data Generator (SPEC 5.9), LLM in mock mode."""

import csv
import io
import json
import uuid

import pytest
from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser


def generate(page: Page) -> None:
    page.get_by_test_id("td-generate").click()
    expect(page.get_by_test_id("td-result")).to_be_visible()


def field(page: Page, n: int):
    return page.get_by_test_id("td-field").nth(n)


def test_generate_sets_and_export(page: Page, project: dict, user: SupabaseUser) -> None:
    page.goto("/test-data")
    expect(page.get_by_test_id("td-empty")).to_be_visible()
    # Defaults: name (text 2..50, required), email (required, unique), age (integer 18..99).
    expect(page.get_by_test_id("td-field")).to_have_count(3)
    page.get_by_test_id("td-add-field").click()
    new = field(page, 3)
    new.get_by_test_id("td-field-name").fill("plan")
    new.get_by_test_id("td-field-type").click()
    page.get_by_test_id("td-type-enum").click()
    new.get_by_test_id("td-field-values").fill("free, pro")
    page.get_by_test_id("td-count").fill("4")
    generate(page)

    expect(page.get_by_test_id("td-source")).to_contain_text("written by AI")
    expect(page.get_by_test_id("td-tab-valid")).to_contain_text("4")
    expect(page.get_by_test_id("td-row")).to_have_count(4)
    expect(page.get_by_test_id("td-row").first).to_contain_text("user1@example.com")

    page.get_by_test_id("td-tab-boundary").click()
    boundary = page.get_by_role("tabpanel").get_by_test_id("td-row")
    expect(boundary).to_have_count(8)  # name length 1, 2, 50, 51; age 17, 18, 99, 100
    expect(boundary.nth(0)).to_have_attribute("data-valid", "false")
    expect(boundary.nth(0)).to_contain_text("name length 1")
    expect(boundary.nth(1)).to_have_attribute("data-valid", "true")

    page.get_by_test_id("td-tab-invalid").click()
    invalid = page.get_by_role("tabpanel").get_by_test_id("td-row")
    expect(invalid.first).to_contain_text("name empty")
    with page.expect_download() as info:
        page.get_by_role("tabpanel").get_by_test_id("td-download-csv").click()
    assert info.value.suggested_filename == "test-data-invalid.csv"
    rows = list(csv.reader(io.StringIO(open(info.value.path(), encoding="utf-8-sig").read())))
    assert rows[0] == ["case", "valid", "broken_rule", "name", "email", "age", "plan"]
    assert rows[1][:3] == ["name empty", "false", "required"]

    with page.expect_download() as info:
        page.get_by_test_id("td-download-all").click()
    data = json.loads(open(info.value.path(), encoding="utf-8").read())
    assert data["valid"][0] == {"name": "Alpha", "email": "user1@example.com", "age": 18, "plan": "free"}
    assert len(data["boundary"]) == 8

    saved = user.select("test_data_sets", f"project_id=eq.{project['id']}")
    assert len(saved) == 1 and saved[0]["ai_used"] is True
    assert len(saved[0]["valid_rows"]) == 4 and len(saved[0]["fields"]) == 4
    expect(page.get_by_test_id("td-history-item")).to_have_count(1)


def test_field_problems_block_generation(page: Page, project: dict) -> None:
    page.goto("/test-data")
    first = field(page, 0)
    first.get_by_test_id("td-field-min-length").fill("9")
    first.get_by_test_id("td-field-max-length").fill("3")
    expect(first.get_by_test_id("td-field-problem")).to_have_text("Min length is greater than max length.")
    expect(page.get_by_test_id("td-generate")).to_be_disabled()
    first.get_by_test_id("td-field-max-length").fill("30")
    field(page, 1).get_by_test_id("td-field-name").fill("Name")
    expect(field(page, 1).get_by_test_id("td-field-problem")).to_have_text("Another field has this name.")
    field(page, 1).get_by_test_id("td-field-name").fill("email")
    page.get_by_test_id("td-count").fill("51")
    expect(page.get_by_test_id("td-generate")).to_be_disabled()
    page.get_by_test_id("td-count").fill("5")
    expect(page.get_by_test_id("td-generate")).to_be_enabled()


def test_rows_that_break_rules_show_reason_and_try_again(page: Page, project: dict) -> None:
    page.goto("/test-data")
    page.get_by_test_id("td-purpose").fill("#badrows")
    page.get_by_test_id("td-generate").click()
    expect(page.get_by_test_id("generate-error")).to_contain_text("The model returned an invalid result")
    expect(page.get_by_test_id("invalid-detail")).to_contain_text("email: synthetic")
    expect(page.get_by_test_id("retry-generate")).to_be_visible()


def test_polish_output_and_history_reopen(page: Page, project: dict) -> None:
    page.goto("/test-data")
    page.get_by_role("radio", name="AI output in Polish").click()
    page.get_by_test_id("td-purpose").fill("Polscy klienci")
    generate(page)
    expect(page.get_by_test_id("td-notes")).to_contain_text("Wartości są syntetyczne")
    page.reload()
    expect(page.get_by_test_id("td-empty")).to_be_visible()
    page.get_by_test_id("td-history-item").get_by_role("button").first.click()
    expect(page.get_by_test_id("td-row")).to_have_count(10)
    expect(page.get_by_test_id("td-purpose")).to_have_value("Polscy klienci")
    page.get_by_test_id("delete-td-set").click()
    expect(page.get_by_test_id("td-history-item")).to_have_count(0)
    expect(page.get_by_test_id("td-empty")).to_be_visible()


def test_confidential_project_builds_rows_without_ai(page: Page, user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/test-data")
        expect(page.get_by_test_id("confidential-notice")).to_be_visible()
        expect(page.get_by_test_id("td-generate")).to_have_count(0)
        page.get_by_test_id("td-count").fill("3")
        page.get_by_test_id("td-generate-code").click()
        expect(page.get_by_test_id("td-source")).to_contain_text("built by code")
        expect(page.get_by_test_id("td-row")).to_have_count(3)
        saved = user.select("test_data_sets", f"project_id=eq.{p['id']}")
        assert saved[0]["ai_used"] is False
    finally:
        user.delete_project(p["id"])


def test_test_data_sets_are_private(user: SupabaseUser, other_user: SupabaseUser, project: dict) -> None:
    row = {
        "project_id": project["id"], "fields": [{"name": "a", "type": "text"}], "valid_rows": [["x"]],
        "boundary_rows": [], "invalid_rows": [], "ai_used": False,
    }
    mine = user.insert("test_data_sets", row)
    assert other_user.select("test_data_sets", f"id=eq.{mine['id']}") == []
    res = other_user.rest("POST", "test_data_sets", data=row)
    assert res.status in (403, 400), res.text()


@pytest.mark.mobile
def test_test_data_stacks_on_phone(page: Page, project: dict) -> None:
    page.goto("/test-data")
    generate(page)
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
