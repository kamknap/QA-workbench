"""Bug tracker (SPEC 5.1a): keys, statuses, history, filters, open in Bug Report."""

import re

from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser


def add_bug(user: SupabaseUser, project: dict, key: str, title: str, **extra) -> dict:
    return user.insert("bug_reports", {"project_id": project["id"], "key": key, "title": title, **extra})


def rows(page: Page):
    return page.get_by_test_id("bug-table").locator("tbody tr")


def test_saved_report_gets_a_key_and_shows_up_as_new(page: Page, project: dict, user: SupabaseUser) -> None:
    add_bug(user, project, "BUG-4", "Older bug")
    page.goto("/bug-report")
    page.get_by_test_id("write-manually").click()
    page.get_by_label("Title").fill("Search ignores diacritics")
    page.get_by_test_id("save-bug-report").click()
    expect(page.get_by_text("Saved as BUG-5")).to_be_visible()

    page.get_by_test_id("nav-bugs").filter(visible=True).click()
    row = page.get_by_test_id("bug-row-BUG-5")
    expect(row).to_contain_text("Search ignores diacritics")
    expect(row.get_by_test_id("bug-status")).to_have_text("New")
    expect(rows(page).first).to_have_attribute("data-testid", "bug-row-BUG-5")


def test_status_change_is_recorded_in_history(page: Page, project: dict, user: SupabaseUser) -> None:
    bug = add_bug(user, project, "BUG-1", "Cart total wrong")
    page.goto(f"/bugs?bug={bug['id']}")
    sheet = page.get_by_test_id("bug-sheet")
    expect(sheet).to_contain_text("BUG-1")
    sheet.get_by_test_id("bug-status-select").click()
    page.get_by_role("option", name="Ready for retest").click()
    expect(page.get_by_text("BUG-1 is now Ready for retest")).to_be_visible()

    history = sheet.get_by_test_id("bug-history").locator("li")
    expect(history).to_have_count(2)
    expect(history.first).to_contain_text("Created as New")
    expect(history.nth(1)).to_contain_text("New")
    expect(history.nth(1)).to_contain_text("Ready for retest")

    changes = user.select("bug_status_changes", f"bug_id=eq.{bug['id']}&order=created_at")
    assert [(c["from_status"], c["to_status"]) for c in changes] == [(None, "new"), ("new", "ready_for_retest")]
    assert user.select("bug_reports", f"id=eq.{bug['id']}")[0]["status"] == "ready_for_retest"


def test_filters_and_search(page: Page, project: dict, user: SupabaseUser) -> None:
    add_bug(user, project, "BUG-1", "Login fails on Safari", status="closed")
    add_bug(user, project, "BUG-2", "Cart total wrong", severity="critical")
    add_bug(user, project, "BUG-3", "Avatar upload hangs", status="rejected")
    page.goto("/bugs")
    # Active bugs by default: closed and rejected are hidden.
    expect(rows(page)).to_have_count(1)
    expect(page.get_by_test_id("bug-count")).to_have_text("1 of 3")

    page.get_by_test_id("filter-bug-status").click()
    page.get_by_role("option", name="All").click()
    expect(rows(page)).to_have_count(3)

    page.get_by_test_id("bug-search").fill("safari")
    expect(rows(page)).to_have_count(1)
    expect(rows(page).first).to_contain_text("BUG-1")

    page.get_by_test_id("bug-search").fill("")
    page.get_by_test_id("filter-severity").click()
    page.get_by_role("option", name="Critical").click()
    expect(rows(page)).to_have_count(1)
    expect(rows(page).first).to_contain_text("BUG-2")


def test_edit_in_sheet_and_open_in_bug_report(page: Page, project: dict, user: SupabaseUser) -> None:
    bug = add_bug(user, project, "BUG-1", "Logo blurry", steps=["Open home page"])
    page.goto(f"/bugs?bug={bug['id']}")
    sheet = page.get_by_test_id("bug-sheet")
    sheet.get_by_label("Title").fill("Logo is blurry on retina screens")
    sheet.get_by_test_id("save-bug-report").click()
    expect(page.get_by_text("BUG-1 saved")).to_be_visible()

    sheet.get_by_test_id("open-in-polisher").click()
    expect(page).to_have_url(re.compile(r"/bug-report$"))
    expect(page.get_by_label("Title")).to_have_value("Logo is blurry on retina screens")
    page.get_by_label("Title").fill("Logo is blurry on HiDPI screens")
    page.get_by_test_id("save-bug-report").click()
    expect(page.get_by_text("Saved as BUG-1")).to_be_visible()
    saved = user.select("bug_reports", f"project_id=eq.{project['id']}")
    assert [(r["key"], r["title"]) for r in saved] == [("BUG-1", "Logo is blurry on HiDPI screens")]


def test_delete_from_sheet(page: Page, project: dict, user: SupabaseUser) -> None:
    bug = add_bug(user, project, "BUG-1", "Typo in footer")
    page.goto(f"/bugs?bug={bug['id']}")
    page.get_by_test_id("delete-bug").click()
    page.get_by_test_id("confirm-delete-bug").click()
    expect(page.get_by_text("BUG-1 deleted")).to_be_visible()
    expect(page.get_by_text("No bugs yet")).to_be_visible()
    assert user.select("bug_status_changes", f"bug_id=eq.{bug['id']}") == []


def test_bug_keys_are_unique_per_project(user: SupabaseUser, project: dict) -> None:
    add_bug(user, project, "BUG-1", "First")
    res = user.rest("POST", "bug_reports", data={"project_id": project["id"], "key": "BUG-1", "title": "Second"})
    assert res.status == 409


def test_other_user_cannot_read_bug_history(user: SupabaseUser, other_user: SupabaseUser, project: dict) -> None:
    bug = add_bug(user, project, "BUG-1", "Private")
    assert len(user.select("bug_status_changes", f"bug_id=eq.{bug['id']}")) == 1
    assert other_user.select("bug_status_changes", f"bug_id=eq.{bug['id']}") == []
    res = other_user.rest(
        "POST", "bug_status_changes", data={"project_id": project["id"], "bug_id": bug["id"], "to_status": "closed"}
    )
    assert res.status in (401, 403)
