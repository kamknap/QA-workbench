"""Test case library (SPEC 5.3a) and Coverage (5.3) on the database."""

import uuid

from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser

STEP = [{"action": "Open the cart", "data": "", "expected": "Cart is shown"}]


def add_req(user: SupabaseUser, project: dict, key: str, title: str) -> dict:
    return user.insert("requirements", {"project_id": project["id"], "key": key, "title": title})


def add_tc(user: SupabaseUser, project: dict, key: str, title: str, **extra) -> dict:
    return user.insert(
        "test_cases", {"project_id": project["id"], "key": key, "title": title, "steps": STEP, **extra}
    )


def test_add_test_case_by_hand(page: Page, project: dict, user: SupabaseUser) -> None:
    req = add_req(user, project, "REQ-1", "Apply a discount code")
    add_tc(user, project, "TC-004", "Older case")
    page.goto("/test-cases")
    page.get_by_test_id("add-test-case").click()
    sheet = page.get_by_test_id("test-case-sheet")
    sheet.get_by_label("Title").fill("Discount stays after quantity change")
    sheet.get_by_label("Tags").fill("cart, smoke")
    sheet.get_by_label("Action, step 1").fill("Apply SAVE10")
    sheet.get_by_label("Expected result, step 1").fill("Discount line is shown")
    sheet.get_by_role("button", name="Add step").click()
    sheet.get_by_label("Action, step 2").fill("Change quantity to 3")
    sheet.get_by_label("Expected result, step 2").fill("Discount is recalculated")
    sheet.get_by_test_id("tc-requirements").get_by_role("checkbox").first.check()
    sheet.get_by_test_id("save-tc").click()
    expect(page.get_by_text("TC-005 added")).to_be_visible()

    row = page.get_by_test_id("tc-row-TC-005")
    expect(row).to_contain_text("Discount stays after quantity change")
    expect(row).to_contain_text("REQ-1")
    saved = user.select("test_cases", f"project_id=eq.{project['id']}&key=eq.TC-005")[0]
    assert [s["action"] for s in saved["steps"]] == ["Apply SAVE10", "Change quantity to 3"]
    assert saved["tags"] == ["cart", "smoke"]
    assert saved["generated"] is False and saved["status"] == "draft"
    links = user.select("requirement_test_links", f"test_case_id=eq.{saved['id']}")
    assert [l["requirement_id"] for l in links] == [req["id"]]

    # The requirement now shows its linked test case count.
    page.goto("/requirements")
    expect(page.get_by_test_id("requirement-REQ-1")).to_contain_text("1 TC")


def test_edit_case_and_change_links(page: Page, project: dict, user: SupabaseUser) -> None:
    r1 = add_req(user, project, "REQ-1", "Sign in")
    r2 = add_req(user, project, "REQ-2", "Sign out")
    tc = add_tc(user, project, "TC-001", "Sign in works")
    user.insert("requirement_test_links", {"project_id": project["id"], "requirement_id": r1["id"], "test_case_id": tc["id"]})
    page.goto(f"/test-cases?tc={tc['id']}")
    sheet = page.get_by_test_id("test-case-sheet")
    sheet.get_by_label("Title").fill("Sign in and out work")
    boxes = sheet.get_by_test_id("tc-requirements").get_by_role("checkbox")
    boxes.nth(0).uncheck()
    boxes.nth(1).check()
    sheet.get_by_test_id("tc-status").get_by_role("radio", name="Approved").click()
    sheet.get_by_test_id("save-tc").click()
    expect(page.get_by_text("TC-001 saved")).to_be_visible()

    row = page.get_by_test_id("tc-row-TC-001")
    expect(row).to_contain_text("Sign in and out work")
    expect(row).to_contain_text("REQ-2")
    assert user.select("test_cases", f"id=eq.{tc['id']}")[0]["status"] == "approved"
    links = user.select("requirement_test_links", f"test_case_id=eq.{tc['id']}")
    assert [l["requirement_id"] for l in links] == [r2["id"]]


def test_bulk_approve_and_delete(page: Page, project: dict, user: SupabaseUser) -> None:
    for i in range(1, 4):
        add_tc(user, project, f"TC-00{i}", f"Case {i}")
    page.goto("/test-cases")
    page.get_by_label("Select all shown test cases").check()
    page.get_by_test_id("bulk-approve").click()
    expect(page.get_by_text("3 test cases set to approved")).to_be_visible()
    assert {t["status"] for t in user.select("test_cases", f"project_id=eq.{project['id']}")} == {"approved"}

    page.get_by_test_id("tc-row-TC-001").get_by_role("checkbox").uncheck()
    page.get_by_test_id("bulk-delete").click()
    page.get_by_test_id("confirm-bulk-delete").click()
    expect(page.get_by_text("2 test cases deleted")).to_be_visible()
    assert [t["key"] for t in user.select("test_cases", f"project_id=eq.{project['id']}")] == ["TC-001"]


def test_coverage_links_and_unlinks(page: Page, project: dict, user: SupabaseUser) -> None:
    r1 = add_req(user, project, "REQ-1", "Sign in")
    add_req(user, project, "REQ-2", "Sign out")
    tc = add_tc(user, project, "TC-001", "Sign in works")
    page.goto("/coverage")
    cell = page.get_by_test_id("cell-REQ-1-TC-001")
    expect(cell).to_have_attribute("aria-pressed", "false")
    cell.click()
    expect(cell).to_have_attribute("aria-pressed", "true")
    page.reload()
    expect(page.get_by_test_id("cell-REQ-1-TC-001")).to_have_attribute("aria-pressed", "true")
    assert user.select("requirement_test_links", f"test_case_id=eq.{tc['id']}")[0]["requirement_id"] == r1["id"]

    page.get_by_test_id("cell-REQ-1-TC-001").click()
    expect(page.get_by_test_id("cell-REQ-1-TC-001")).to_have_attribute("aria-pressed", "false")
    page.reload()
    expect(page.get_by_test_id("cell-REQ-1-TC-001")).to_have_attribute("aria-pressed", "false")


def test_keys_are_unique_per_project(user: SupabaseUser, project: dict) -> None:
    add_tc(user, project, "TC-001", "First")
    res = user.rest("POST", "test_cases", data={"project_id": project["id"], "key": "TC-001", "title": "Dup", "steps": STEP})
    assert res.status == 409
    res = user.rest("POST", "test_cases", data={"project_id": project["id"], "key": "TC-1", "title": "Bad key", "steps": STEP})
    assert res.status == 400


def test_other_user_cannot_read_or_link_test_cases(
    user: SupabaseUser, other_user: SupabaseUser, project: dict
) -> None:
    req = add_req(user, project, "REQ-1", "Private")
    tc = add_tc(user, project, "TC-001", "Private case")
    assert other_user.select("test_cases", f"id=eq.{tc['id']}") == []
    res = other_user.rest(
        "POST",
        "requirement_test_links",
        data={"project_id": project["id"], "requirement_id": req["id"], "test_case_id": tc["id"]},
    )
    assert res.status in (401, 403)

    # A link across projects is refused even for the owner.
    other_project = user.insert("projects", {"name": f"E2E other {uuid.uuid4().hex[:6]}"})
    try:
        foreign = user.insert("requirements", {"project_id": other_project["id"], "key": "REQ-1", "title": "Elsewhere"})
        res = user.rest(
            "POST",
            "requirement_test_links",
            data={"project_id": project["id"], "requirement_id": foreign["id"], "test_case_id": tc["id"]},
        )
        assert res.status == 403
    finally:
        user.delete_project(other_project["id"])


def test_export_filtered_and_selected_cases(page: Page, project: dict, user: SupabaseUser) -> None:
    req = add_req(user, project, "REQ-1", "Change the cart quantity")
    a = add_tc(user, project, "TC-001", "Quantity 0 is rejected, with an error", technique="boundary_value_analysis")
    add_tc(user, project, "TC-002", "Checkout works", tags=["smoke"])
    user.insert("requirement_test_links", {"project_id": project["id"], "requirement_id": req["id"], "test_case_id": a["id"]})
    page.goto("/test-cases")

    # Without a selection the export covers what the filters show.
    page.get_by_label("Search").fill("quantity")
    expect(page.get_by_test_id("tc-row-TC-002")).to_be_hidden()
    page.get_by_test_id("export-menu").click()
    expect(page.get_by_role("menu")).to_contain_text("1 case shown by the filters")
    with page.expect_download() as info:
        page.get_by_test_id("export-csv").click()
    download = info.value
    assert download.suggested_filename.endswith(".csv")
    assert "-test-cases-" in download.suggested_filename
    csv = open(download.path(), encoding="utf-8-sig").read()
    lines = csv.strip().split("\n")
    assert lines[0].startswith("Key,Title,Requirements,Type,Technique")
    assert len(lines) == 2
    assert lines[1].startswith('TC-001,"Quantity 0 is rejected, with an error",REQ-1,')

    # With a selection, only the selected cases are exported.
    page.get_by_label("Search").fill("")
    page.get_by_test_id("tc-row-TC-002").get_by_role("checkbox").check()
    page.get_by_test_id("export-menu").click()
    expect(page.get_by_role("menu")).to_contain_text("1 selected case")
    with page.expect_download() as info:
        page.get_by_test_id("export-gherkin").click()
    feature = open(info.value.path(), encoding="utf-8").read()
    assert info.value.suggested_filename.endswith(".feature")
    assert "Feature: Test cases without a requirement" in feature
    assert "@TC-002 @smoke" in feature
    assert "TC-001" not in feature


def test_long_titles_wrap_instead_of_covering_the_type(page: Page, project: dict, user: SupabaseUser) -> None:
    page.set_viewport_size({"width": 1440, "height": 900})
    add_tc(user, project, "TC-001", "Verify loading indicator when fetching a large number of posts on a slow network")
    page.goto("/test-cases")
    row = page.get_by_test_id("tc-row-TC-001")
    title = row.get_by_role("button", name="Verify loading indicator").bounding_box()
    type_cell = row.get_by_text("Positive").bounding_box()
    assert title["x"] + title["width"] <= type_cell["x"], "title runs into the Type column"


def test_copy_selected_as_plain_text(page: Page, project: dict, user: SupabaseUser) -> None:
    page.context.grant_permissions(["clipboard-read", "clipboard-write"])
    add_tc(user, project, "TC-001", "Cart shows the discount")
    page.goto("/test-cases")
    page.get_by_test_id("tc-row-TC-001").get_by_role("checkbox").check()
    page.get_by_test_id("copy-selected-text").click()
    text = page.evaluate("navigator.clipboard.readText()")
    assert text.startswith("TC-001: Cart shows the discount")
    assert "1. Open the cart" in text and "||" not in text
