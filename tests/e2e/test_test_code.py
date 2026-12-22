"""Test Code Generator (SPEC 5.6: web, desktop, mobile) and the pytest skeleton export, LLM in mock mode."""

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
    # The reason the function refused the answer is shown, so a failure can be traced.
    expect(page.get_by_test_id("invalid-detail")).to_contain_text("files:")
    expect(page.get_by_test_id("retry-generate")).to_be_visible()


def test_url_in_the_html_field_is_caught(page: Page, project: dict) -> None:
    page.goto("/code")
    page.get_by_role("tab", name="Scenario text").click()
    page.get_by_test_id("code-scenario").fill("Open the home page")
    page.get_by_test_id("code-html").fill("https://x.com/home?lang=pl")
    expect(page.get_by_test_id("code-html-hint")).to_contain_text("doesn't look like HTML")
    expect(page.get_by_test_id("code-html")).to_have_attribute("aria-invalid", "true")
    expect(page.get_by_test_id("code-generate")).to_be_disabled()
    page.get_by_test_id("code-html").fill("")
    page.get_by_test_id("code-base-url").fill("https://x.com/home?lang=pl")
    expect(page.get_by_test_id("code-generate")).to_be_enabled()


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
        {"project_id": project["id"], "scenario_text": "x", "target": "web", "platform": "web",
         "framework": "playwright", "files": files, "result": result},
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
            data={"project_id": project["id"], "test_case_ids": [their_tc["id"]], "target": "web",
                  "platform": "web", "framework": "playwright", "files": files, "result": result},
        )
        assert res.status == 403, res.text()
    finally:
        other_user.delete_project(theirs["id"])


WINDOWS_DUMP = """Dialog - 'Checkout'    (L0, T0, R800, B600)
   | Edit - ''    (L10, T10, R200, B30)
   | child_window(auto_id="CodeBox", control_type="Edit")
   | Button - 'Apply'    (L210, T10, R300, B30)
   | child_window(title="Apply", auto_id="ApplyButton", control_type="Button")"""

ANDROID_XML = """<hierarchy>
  <android.widget.EditText resource-id="com.shop:id/code" content-desc="Discount code"/>
  <android.widget.Button content-desc="Apply"/>
</hierarchy>"""


def pick_target(page: Page, target: str) -> None:
    page.get_by_test_id("code-target").click()
    page.get_by_test_id(f"code-target-{target}").click()


def saved_code(user: SupabaseUser, project: dict) -> list[dict]:
    return user.select("generated_code", f"project_id=eq.{project['id']}&order=created_at.desc")


def assert_python_parses(record: dict) -> None:
    for f in record["files"]:
        if f["path"].endswith(".py"):
            ast.parse(f["content"], filename=f["path"])


def test_desktop_project_generates_pywinauto_code(page: Page, user: SupabaseUser) -> None:
    desktop = user.insert("projects", {"name": f"E2E desktop {uuid.uuid4().hex[:6]}", "platform": "desktop"})
    try:
        add_tc(user, desktop, "TC-001", "Apply a valid discount code")
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{desktop['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/code")
        # The project's platform picks the first desktop target; the app field replaces the URL.
        expect(page.get_by_test_id("code-target")).to_have_text("Windows · pywinauto")
        expect(page.get_by_test_id("code-base-url")).to_have_count(0)
        expect(page.get_by_label("Control identifiers (optional)")).to_be_visible()
        page.get_by_test_id("code-pick-TC-001").check()
        page.get_by_test_id("code-html").fill(WINDOWS_DUMP)
        expect(page.get_by_test_id("code-html-hint")).to_have_text(f"{len(WINDOWS_DUMP)} of 30000 characters.")
        page.get_by_test_id("code-app").fill(r"C:\Shop\shop.exe")
        generate(page)

        page.get_by_test_id("file-tab-pages/main_window.py").click()
        expect(page.get_by_test_id("code-view")).to_contain_text('auto_id="CodeBox"')
        expect(page.get_by_test_id("locator-warnings")).to_have_count(0)
        expect(page.get_by_test_id("code-run-steps")).to_contain_text("APP_PATH")
        record = saved_code(user, desktop)[0]
        assert (record["target"], record["platform"], record["framework"]) == ("windows", "desktop", "pywinauto")
        reqs = next(f["content"] for f in record["files"] if f["path"] == "requirements.txt")
        assert "pywinauto>=0.6.9" in reqs
        assert_python_parses(record)
    finally:
        user.delete_project(desktop["id"])


def test_mobile_targets_use_appium_and_reopen_with_their_run_steps(
    page: Page, project: dict, user: SupabaseUser
) -> None:
    page.goto("/code")
    expect(page.get_by_test_id("code-target")).to_have_text("Web · Playwright")
    page.get_by_role("tab", name="Scenario text").click()
    page.get_by_test_id("code-scenario").fill("Open the cart\nApply SAVE10\nThe discount line is shown")

    pick_target(page, "android")
    expect(page.get_by_label("Page source XML (optional)")).to_be_visible()
    page.get_by_test_id("code-html").fill(ANDROID_XML)
    page.get_by_test_id("code-app").fill("com.shop/.MainActivity")
    generate(page)
    page.get_by_test_id("file-tab-conftest.py").click()
    expect(page.get_by_test_id("code-view")).to_contain_text("UiAutomator2Options")
    expect(page.get_by_test_id("code-run-steps")).to_contain_text("appium driver install uiautomator2")

    pick_target(page, "ios")
    page.get_by_test_id("code-html").fill("")
    generate(page)
    expect(page.get_by_test_id("locator-warnings")).to_contain_text("TODO_LOCATOR")
    expect(page.get_by_test_id("code-run-steps")).to_contain_text("appium driver install xcuitest")

    ios, android = saved_code(user, project)
    assert (android["target"], android["platform"], android["framework"]) == ("android", "mobile", "appium")
    ios_reqs = next(f["content"] for f in ios["files"] if f["path"] == "requirements.txt")
    assert ios["target"] == "ios" and "Appium-Python-Client>=6.7" in ios_reqs
    assert_python_parses(android)
    assert_python_parses(ios)

    # Reopening the Android generation brings back its own run steps.
    page.get_by_test_id("code-history-item").nth(1).get_by_role("button").first.click()
    expect(page.get_by_test_id("code-run-steps")).to_contain_text("uiautomator2")


def test_electron_target_cleans_html_and_connects_over_cdp(page: Page, project: dict, user: SupabaseUser) -> None:
    add_tc(user, project, "TC-001", "Apply a valid discount code")
    page.goto("/code")
    pick_target(page, "electron")
    expect(page.get_by_label("Window HTML (optional)")).to_be_visible()
    page.get_by_test_id("code-pick-TC-001").check()
    page.get_by_test_id("code-html").fill(HTML)
    expect(page.get_by_test_id("code-html-hint")).to_contain_text(f"of {len(HTML)} characters are sent")
    generate(page)
    page.get_by_test_id("file-tab-conftest.py").click()
    expect(page.get_by_test_id("code-view")).to_contain_text("connect_over_cdp")
    record = saved_code(user, project)[0]
    assert (record["target"], record["platform"], record["framework"]) == ("electron", "desktop", "playwright")
    assert "<script>" not in record["structure_text"]
    assert_python_parses(record)


def test_target_must_match_platform_and_framework(user: SupabaseUser, project: dict) -> None:
    res = user.rest(
        "POST",
        "generated_code",
        data={"project_id": project["id"], "scenario_text": "x", "target": "windows", "platform": "mobile",
              "framework": "appium", "files": [{"path": "tests/test_a.py", "content": "x"}],
              "result": {"assumptions": [], "locatorWarnings": []}},
    )
    assert res.status == 400, res.text()


def test_whole_page_html_fits_after_cleanup(page: Page, project: dict) -> None:
    row = (
        '<div class="css-175oi2r r-18u37iz" style="display:flex"><div class="css-1rynq56">'
        '<article role="article" data-testid="tweet"><span class="css-1jxf684">' + "Post text " * 30 +
        '</span><button aria-label="Like" data-testid="like" class="css-18t94o4"><svg viewBox="0 0 24 24">'
        '<path d="M16.697 5.5c-1.222-.06-2.679.51-3.89 2.16l-.805 1.09"/></svg></button></article></div></div>'
    )
    big = "<html><head><style>" + ".x{}" * 10000 + "</style></head><body>" + row * 300 + "</body></html>"
    assert len(big) > 200_000
    page.goto("/code")
    page.get_by_role("tab", name="Scenario text").click()
    page.get_by_test_id("code-scenario").fill("Like the first post")
    field = page.get_by_test_id("code-html")
    field.fill(big)
    expect(page.get_by_test_id("code-html-hint")).to_contain_text(f"of {len(big)} characters are sent")
    expect(field).not_to_have_attribute("aria-invalid", "true")
    # The field scrolls instead of growing with the paste.
    assert field.bounding_box()["height"] < 400
    generate(page)
    page.get_by_test_id("file-tab-pages/app_page.py").click()
    expect(page.get_by_test_id("code-view")).to_contain_text('get_by_test_id("tweet")')
