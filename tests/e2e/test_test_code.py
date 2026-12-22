"""Test Code Generator (SPEC 5.6, web) and the pytest skeleton export, LLM in mock mode."""

import ast
import uuid
import zipfile

from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser

STEPS = [{"action": "Enter code", "data": "SAVE10", "expected": "Discount line is shown"}]
HTML = """<!-- header --><script>track()</script>
<form data-testid="discount-form" style="margin:0">
  <label for="code">Discount code</label>
  <input id="code" data-testid="code-input">
  <button data-testid="apply-code">Apply</button>
</form>"""


def add_tc(user: SupabaseUser, project: dict, key: str, title: str) -> dict:
    return user.insert("test_cases", {"project_id": project["id"], "key": key, "title": title, "steps": STEPS})


def generate(page: Page) -> None:
    page.get_by_test_id("code-generate").click()
    expect(page.get_by_test_id("code-result")).to_be_visible()


def test_generate_from_library_selection_without_html(page: Page, project: dict, user: SupabaseUser) -> None:
    add_tc(user, project, "TC-001", "Apply a valid discount code")
    add_tc(user, project, "TC-002", "Reject an expired code")
    page.goto("/test-cases")
    for key in ("TC-001", "TC-002"):
        page.get_by_test_id(f"tc-row-{key}").get_by_role("checkbox").check()
    page.get_by_test_id("bulk-generate-code").click()

    expect(page).to_have_url("/code")
    expect(page.get_by_test_id("code-picked")).to_have_text("2 of 5 picked")
    expect(page.get_by_test_id("code-html-hint")).to_contain_text("TODO_LOCATOR")
    generate(page)

    for path in ("pages/app_page.py", "tests/test_generated.py", "conftest.py", "requirements.txt"):
        expect(page.get_by_test_id(f"file-tab-{path}")).to_be_visible()
    # The test file opens first; each test names its test case.
    code = page.get_by_test_id("code-view")
    expect(code).to_contain_text('"""TC-001: Apply a valid discount code"""')
    expect(code).to_contain_text("TC-002: Reject an expired code")
    page.get_by_test_id("file-tab-pages/app_page.py").click()
    expect(page.get_by_test_id("code-view")).to_contain_text("TODO_LOCATOR")
    expect(page.get_by_test_id("locator-warnings")).to_contain_text("every locator is a TODO_LOCATOR")
    expect(page.get_by_test_id("code-assumptions")).to_contain_text("BASE_URL")

    expect(page.get_by_test_id("code-history-item")).to_have_count(1)
    saved = user.select("generated_code", f"project_id=eq.{project['id']}")
    assert len(saved) == 1
    assert len(saved[0]["test_case_ids"]) == 2
    assert saved[0]["framework"] == "playwright" and saved[0]["platform"] == "web"
    paths = [f["path"] for f in saved[0]["files"]]
    assert "requirements.txt" in paths
    reqs = next(f["content"] for f in saved[0]["files"] if f["path"] == "requirements.txt")
    assert "pytest-playwright>=0.10" in reqs
    # The mock's Python is valid syntax, so a broken fixture shows up here.
    for f in saved[0]["files"]:
        if f["path"].endswith(".py"):
            ast.parse(f["content"], filename=f["path"])


def test_html_gives_real_locators_and_is_cleaned(page: Page, project: dict, user: SupabaseUser) -> None:
    add_tc(user, project, "TC-001", "Apply a valid discount code")
    page.goto("/code")
    page.get_by_test_id("code-pick-TC-001").check()
    page.get_by_test_id("code-html").fill(HTML)
    expect(page.get_by_test_id("code-html-hint")).to_contain_text(f"of {len(HTML)} characters are sent")
    page.get_by_test_id("code-base-url").fill("https://staging.example.com")
    generate(page)
    page.get_by_test_id("file-tab-pages/app_page.py").click()
    view = page.get_by_test_id("code-view")
    # The mock uses the first test ids of the HTML it received, after cleanup.
    expect(view).to_contain_text('get_by_test_id("discount-form")')
    expect(view).to_contain_text('get_by_test_id("code-input")')
    expect(page.get_by_test_id("locator-warnings")).to_have_count(0)
    saved = user.select("generated_code", f"project_id=eq.{project['id']}")[0]
    assert "<script>" not in saved["structure_text"] and "header" not in saved["structure_text"]
    assert 'data-testid="apply-code"' in saved["structure_text"]


def test_download_zip(page: Page, project: dict, user: SupabaseUser) -> None:
    add_tc(user, project, "TC-001", "Apply a valid discount code")
    page.goto("/code")
    page.get_by_test_id("code-pick-TC-001").check()
    generate(page)
    with page.expect_download() as info:
        page.get_by_test_id("download-zip").click()
    assert info.value.suggested_filename.endswith("_tests.zip")
    with zipfile.ZipFile(info.value.path()) as z:
        names = z.namelist()
        root = names[0].split("/")[0]
        assert f"{root}/requirements.txt" in names
        assert f"{root}/tests/test_generated.py" in names
        assert "TC-001" in z.read(f"{root}/tests/test_generated.py").decode()


def test_scenario_text_in_polish_and_history_reopen_delete(page: Page, project: dict) -> None:
    page.goto("/code")
    page.get_by_role("tab", name="Scenario text").click()
    page.get_by_test_id("code-scenario").fill("Log in, open the cart, apply SAVE10.")
    page.get_by_test_id("output-language").get_by_role("radio", name="AI output in Polish").click()
    generate(page)
    expect(page.get_by_test_id("code-assumptions")).to_contain_text("Każdy test zaczyna")

    history = page.get_by_test_id("code-history-item")
    expect(history).to_have_count(1)
    expect(history.first).to_contain_text("Log in, open the cart")
    page.reload()
    expect(page.get_by_test_id("code-empty")).to_be_visible()
    history.first.get_by_role("button", name="Open code for").click()
    expect(page.get_by_test_id("code-result")).to_be_visible()
    history.first.get_by_test_id("delete-generation").click()
    expect(history).to_have_count(0)
    expect(page.get_by_test_id("code-empty")).to_be_visible()


def test_generate_needs_cases_or_text_and_a_valid_url(page: Page, project: dict) -> None:
    page.goto("/code")
    expect(page.get_by_test_id("code-generate")).to_be_disabled()
    page.get_by_role("tab", name="Scenario text").click()
    page.get_by_test_id("code-scenario").fill("Open the home page")
    expect(page.get_by_test_id("code-generate")).to_be_enabled()
    page.get_by_test_id("code-base-url").fill("not a url")
    expect(page.get_by_test_id("code-generate")).to_be_disabled()
    expect(page.get_by_text("Enter a full http(s) address.")).to_be_visible()


def test_invalid_output_shows_try_again(page: Page, project: dict) -> None:
    page.goto("/code")
    page.get_by_role("tab", name="Scenario text").click()
    page.get_by_test_id("code-scenario").fill("#fail this")
    page.get_by_test_id("code-generate").click()
    expect(page.get_by_test_id("generate-error")).to_contain_text("The model returned an invalid result")
    expect(page.get_by_test_id("retry-generate")).to_be_visible()


def test_confidential_project_blocks_code_generation(page: Page, user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/code")
        page.get_by_role("tab", name="Scenario text").click()
        page.get_by_test_id("code-scenario").fill("Open the home page")
        expect(page.get_by_test_id("code-generate")).to_be_disabled()
        expect(page.get_by_test_id("ai-blocked")).to_be_visible()
    finally:
        user.delete_project(p["id"])


def test_pytest_skeleton_export(page: Page, project: dict, user: SupabaseUser) -> None:
    add_tc(user, project, "TC-001", "Apply a valid discount code")
    page.goto("/test-cases")
    page.get_by_test_id("export-menu").click()
    with page.expect_download() as info:
        page.get_by_test_id("export-pytest").click()
    name = info.value.suggested_filename
    assert name.startswith("test_") and name.endswith(".py")
    source = open(info.value.path(), encoding="utf-8").read()
    ast.parse(source)
    assert "def test_tc_001_apply_a_valid_discount_code():" in source
    assert "# 1. Enter code | Data: SAVE10 | Expected: Discount line is shown" in source
    assert 'pytest.skip("not implemented")' in source


def test_generated_code_is_private_and_cases_stay_in_project(
    user: SupabaseUser, other_user: SupabaseUser, project: dict
) -> None:
    files = [{"path": "tests/test_a.py", "content": "def test_a(): pass\n"}]
    result = {"assumptions": [], "locatorWarnings": []}
    mine = user.insert(
        "generated_code",
        {"project_id": project["id"], "scenario_text": "x", "platform": "web", "framework": "playwright",
         "files": files, "result": result},
    )
    assert other_user.select("generated_code", f"id=eq.{mine['id']}") == []
    theirs = other_user.insert("projects", {"name": f"E2E other {uuid.uuid4().hex[:6]}"})
    try:
        their_tc = other_user.insert(
            "test_cases", {"project_id": theirs["id"], "key": "TC-001", "title": "Theirs", "steps": STEPS}
        )
        res = user.rest(
            "POST",
            "generated_code",
            data={"project_id": project["id"], "test_case_ids": [their_tc["id"]], "platform": "web",
                  "framework": "playwright", "files": files, "result": result},
        )
        assert res.status == 403, res.text()
    finally:
        other_user.delete_project(theirs["id"])
