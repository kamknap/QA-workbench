import re
import uuid

from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser


def test_create_project_from_switcher(page: Page, user: SupabaseUser) -> None:
    name = f"E2E new {uuid.uuid4().hex[:6]}"
    page.goto("/requirements")
    page.get_by_test_id("project-switcher").first.click()
    page.get_by_test_id("new-project").click()
    page.get_by_role("dialog").get_by_label("Name").fill(name)
    page.get_by_role("button", name="Create").click()
    try:
        expect(page).to_have_url(re.compile(r"/projects/[0-9a-f-]{36}$"))
        expect(page.get_by_role("dialog")).to_be_hidden()
        expect(page.get_by_role("main").get_by_label("Name")).to_have_value(name)
        expect(page.get_by_test_id("project-switcher").first).to_contain_text(name)
    finally:
        for p in user.select("projects", f"name=eq.{name}&select=id"):
            user.delete_project(p["id"])


def test_edit_context_persists_after_reload(page: Page, project: dict) -> None:
    page.goto(f"/projects/{project['id']}")
    page.get_by_label("Description", exact=True).fill("Online shop for garden tools.")
    page.get_by_test_id("project-platform").click()
    page.get_by_role("option", name="Mobile").click()

    environments = page.get_by_test_id("environments-editor")
    environments.get_by_test_id("environments-add").click()
    environments.get_by_role("textbox", name="Name 1").fill("Staging")
    environments.get_by_label("Details (URL, build, test data, notes) 1").fill(
        "https://staging.example.test"
    )

    page.get_by_test_id("save-project").click()
    expect(page.get_by_text("Project context saved")).to_be_visible()

    page.reload()
    expect(page.get_by_label("Description", exact=True)).to_have_value("Online shop for garden tools.")
    expect(page.get_by_test_id("project-platform")).to_contain_text("Mobile")
    expect(environments.get_by_role("textbox", name="Name 1")).to_have_value("Staging")


def test_confidential_flag_shows_badge(page: Page, project: dict) -> None:
    page.goto(f"/projects/{project['id']}")
    page.get_by_test_id("confidential-switch").click()
    page.get_by_test_id("save-project").click()
    expect(page.get_by_test_id("confidential-badge").first).to_be_visible()
    page.reload()
    expect(page.get_by_test_id("confidential-switch")).to_be_checked()


def test_delete_project_names_what_is_deleted(page: Page, user: SupabaseUser) -> None:
    created = user.insert("projects", {"name": f"E2E delete {uuid.uuid4().hex[:6]}"})
    user.insert("requirements", {"project_id": created["id"], "key": "REQ-1", "title": "Sign in"})
    page.goto(f"/projects/{created['id']}")
    page.get_by_test_id("delete-project").click()
    expect(page.get_by_test_id("delete-project-counts")).to_contain_text("Requirements: 1")
    page.get_by_test_id("confirm-delete-project").click()
    expect(page.get_by_text(f'Project "{created["name"]}" deleted')).to_be_visible()
    assert user.select("projects", f"id=eq.{created['id']}") == []
    assert user.select("requirements", f"project_id=eq.{created['id']}") == []
