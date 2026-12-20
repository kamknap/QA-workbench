from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser


def add_requirement(page: Page, title: str, key: str | None = None) -> None:
    page.get_by_test_id("add-requirement").click()
    form = page.get_by_test_id("requirement-form")
    if key is not None:
        form.get_by_label("Key").fill(key)
    form.get_by_label("Title").fill(title)
    form.get_by_test_id("save-requirement").click()


def test_add_edit_delete_requirement(page: Page, project: dict, user: SupabaseUser) -> None:
    page.goto("/requirements")
    add_requirement(page, "User signs in with email and password")
    row = page.get_by_test_id("requirement-REQ-1")
    expect(row).to_contain_text("User signs in with email and password")

    # Next key is computed in code from the existing ones.
    page.get_by_test_id("add-requirement").click()
    expect(page.get_by_test_id("requirement-form").get_by_label("Key")).to_have_value("REQ-2")
    page.keyboard.press("Escape")

    row.get_by_role("button", name="User signs in with email and password").click()
    page.get_by_test_id("requirement-form").get_by_label("Title").fill("User signs in")
    page.get_by_test_id("save-requirement").click()
    expect(row).to_contain_text("User signs in")

    page.reload()
    expect(page.get_by_test_id("requirement-REQ-1")).to_contain_text("User signs in")

    row.get_by_role("button", name="Actions for REQ-1").click()
    page.get_by_role("menuitem", name="Delete").click()
    expect(page.get_by_test_id("requirement-REQ-1")).to_have_count(0)
    assert user.select("requirements", f"project_id=eq.{project['id']}") == []


def test_duplicate_key_is_rejected_case_insensitively(page: Page, project: dict) -> None:
    page.goto("/requirements")
    add_requirement(page, "Checkout", key="SHOP-12")
    expect(page.get_by_test_id("requirement-SHOP-12")).to_be_visible()

    add_requirement(page, "Another checkout", key="shop-12")
    expect(page.get_by_test_id("requirement-form").get_by_role("alert")).to_contain_text("shop-12")
    expect(page.get_by_test_id("requirement-SHOP-12")).to_have_count(1)


def test_compact_list_in_project_context(page: Page, project: dict, user: SupabaseUser) -> None:
    user.insert("requirements", {"project_id": project["id"], "key": "REQ-7", "title": "Reset password"})
    page.goto(f"/projects/{project['id']}")
    expect(page.get_by_test_id("requirement-REQ-7")).to_contain_text("Reset password")
