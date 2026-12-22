"""API Helper (SPEC 5.8), LLM in mock mode."""

import ast
import json
import uuid
import zipfile

import pytest
from playwright.sync_api import Page, Request, expect

from support.supabase_api import SupabaseUser

SPEC = """openapi: 3.0.3
info: { title: Shop API, version: "1" }
servers: [{ url: "https://api.example.com/v1" }]
components:
  securitySchemes: { bearer: { type: http, scheme: bearer } }
paths:
  /items/{id}:
    get:
      summary: Get an item
      security: [{ bearer: [] }]
      parameters: [{ name: id, in: path, required: true, schema: { type: integer, minimum: 1 } }]
      responses: { "200": { description: OK }, "404": { description: Not found } }
  /items:
    post:
      summary: Create an item
      requestBody:
        content:
          application/json:
            schema:
              type: object
              required: [name]
              properties: { name: { type: string, minLength: 1, maxLength: 50 } }
      responses: { "201": { description: Created } }
    get:
      summary: List items
      responses: { "200": { description: OK } }
"""

CURL = """curl -X POST 'https://shop.test/api/login?api_key=k-12345' \\
  -H 'Authorization: Bearer abc.def.ghi' -H 'Content-Type: application/json' \\
  --data-raw '{"email":"qa@example.com","password":"hunter22"}'
curl https://shop.test/api/orders/42 -H 'Cookie: sid=s3cr3t'"""


def pick(page: Page, op_id: str) -> None:
    page.locator(f'[data-testid="api-op"][data-op-id="{op_id}"]').get_by_role("checkbox").check()


def generate(page: Page) -> None:
    page.get_by_test_id("api-generate").click()
    expect(page.get_by_test_id("api-result")).to_be_visible()


def test_openapi_to_cases_and_exports(page: Page, project: dict, user: SupabaseUser) -> None:
    page.goto("/api")
    expect(page.get_by_test_id("api-empty")).to_be_visible()
    expect(page.get_by_test_id("api-generate")).to_be_disabled()
    page.get_by_test_id("api-source").fill(SPEC)
    expect(page.get_by_test_id("api-parsed")).to_contain_text("Shop API · 3 operations found")
    expect(page.get_by_test_id("api-base-url")).to_have_value("https://api.example.com/v1")
    expect(page.get_by_test_id("api-op")).to_have_count(3)
    pick(page, "GET /items/{id}")
    pick(page, "POST /items")
    expect(page.get_by_test_id("api-op-count")).to_have_text("2 of 10 picked")
    generate(page)

    groups = page.get_by_test_id("api-group")
    expect(groups).to_have_count(2)
    get_cases = groups.nth(0).get_by_test_id("api-case")
    expect(get_cases).to_have_count(3)
    expect(get_cases.nth(1)).to_have_attribute("data-category", "auth")
    expect(get_cases.nth(1).get_by_test_id("api-case-status")).to_have_text("401")
    # 401 is not in the documented statuses (200, 404); 404 is.
    expect(get_cases.nth(1).get_by_test_id("api-case-undocumented")).to_be_visible()
    expect(get_cases.nth(2).get_by_test_id("api-case-undocumented")).to_have_count(0)
    expect(get_cases.nth(2)).to_contain_text("GET /items/999999")
    expect(page.get_by_test_id("api-case-count")).to_have_text("5 test cases")

    saved = user.select("api_suites", f"project_id=eq.{project['id']}")
    assert len(saved) == 1
    assert saved[0]["title"] == "Shop API" and saved[0]["case_count"] == 5
    assert [o["id"] for o in saved[0]["operations"]] == ["GET /items/{id}", "POST /items"]
    expect(page.get_by_test_id("api-history-item")).to_have_count(1)

    with page.expect_download() as info:
        page.get_by_test_id("api-download-postman").click()
    assert info.value.suggested_filename == "shop-api.postman_collection.json"
    collection = json.loads(open(info.value.path(), encoding="utf-8").read())
    assert collection["info"]["schema"].endswith("/v2.1.0/collection.json")
    assert [g["name"] for g in collection["item"]] == ["GET /items/{id}", "POST /items"]
    assert {v["key"] for v in collection["variable"]} == {"baseUrl", "token"}

    with page.expect_download() as info:
        page.get_by_test_id("api-download-pytest").click()
    with zipfile.ZipFile(info.value.path()) as z:
        names = sorted(n.split("/", 1)[1] for n in z.namelist())
        assert names == ["requirements.txt", "test_api.py"]
        source = z.read(next(n for n in z.namelist() if n.endswith("test_api.py"))).decode()
    tree = ast.parse(source)
    tests = [n.name for n in tree.body if isinstance(n, ast.FunctionDef) and n.name.startswith("test_")]
    assert len(tests) == 5


def test_curl_secrets_never_leave_the_browser(page: Page, project: dict, user: SupabaseUser) -> None:
    sent: list[str] = []

    def on_request(req: Request) -> None:
        if req.method == "POST" and "api.generate" in (req.post_data or ""):
            sent.append(req.post_data or "")

    page.on("request", on_request)
    page.goto("/api")
    page.get_by_role("radio", name="AI output in Polish").click()
    page.get_by_test_id("api-source-curl").click()
    page.get_by_test_id("api-source").fill(CURL)
    expect(page.get_by_test_id("api-parsed")).to_contain_text("2 operations found")
    expect(page.get_by_test_id("api-masked")).to_contain_text("4 secret values were replaced")
    expect(page.get_by_test_id("api-base-url")).to_have_value("https://shop.test")
    page.get_by_test_id("api-op-pick").click()
    generate(page)
    expect(page.get_by_test_id("api-case").first).to_contain_text("Poprawne żądanie zwraca sukces")

    assert len(sent) == 1
    for secret in ["abc.def.ghi", "k-12345", "hunter22", "s3cr3t"]:
        assert secret not in sent[0]
    assert "{{token}}" in sent[0] and "{{password}}" in sent[0]
    saved = user.select("api_suites", f"project_id=eq.{project['id']}")[0]
    assert saved["source_kind"] == "curl" and saved["output_language"] == "pl"
    for secret in ["abc.def.ghi", "k-12345", "hunter22", "s3cr3t"]:
        assert secret not in saved["source_text"]


def test_add_to_test_case_library(page: Page, project: dict, user: SupabaseUser) -> None:
    page.goto("/api")
    page.get_by_test_id("api-source").fill(SPEC)
    pick(page, "POST /items")
    generate(page)
    page.get_by_test_id("api-add-library").click()
    expect(page.get_by_test_id("api-add-library")).to_have_text("Added to library")
    expect(page.get_by_test_id("api-add-library")).to_be_disabled()
    cases = user.select("test_cases", f"project_id=eq.{project['id']}&order=key")
    assert [c["title"] for c in cases] == ["Valid request returns success", "Empty body is rejected"]
    assert cases[0]["tags"] == ["api", "positive"] and cases[1]["type"] == "negative"
    assert cases[0]["steps"][0]["action"] == "Send POST /items"
    assert cases[0]["steps"][0]["expected"].startswith("Status 201")

    page.goto("/test-cases")
    expect(page.get_by_role("button", name="Valid request returns success")).to_be_visible()


def test_source_errors_and_the_operation_limit(page: Page, project: dict) -> None:
    page.goto("/api")
    page.get_by_test_id("api-source").fill('{"swagger": "2.0", "paths": {}}')
    expect(page.get_by_test_id("api-parse-error")).to_contain_text("Swagger 2.0 is not supported")
    page.get_by_test_id("api-source").fill("openapi: [")
    expect(page.get_by_test_id("api-parse-error")).to_contain_text("cannot be read")

    paths = {f"/r{i}": {"get": {"responses": {"200": {"description": "ok"}}}} for i in range(12)}
    page.get_by_test_id("api-source").fill(json.dumps({"openapi": "3.1.0", "paths": paths}))
    expect(page.get_by_test_id("api-op")).to_have_count(12)
    page.get_by_test_id("api-op-filter").fill("/r1")
    expect(page.get_by_test_id("api-op")).to_have_count(3)  # /r1, /r10, /r11
    page.get_by_test_id("api-op-filter").fill("")
    page.get_by_test_id("api-op-pick").click()
    expect(page.get_by_test_id("api-op-count")).to_have_text("10 of 10 picked")
    unchecked = page.locator('[data-testid="api-op"]').get_by_role("checkbox", checked=False)
    expect(unchecked).to_have_count(2)
    expect(unchecked.first).to_be_disabled()
    page.get_by_test_id("api-op-clear").click()
    expect(page.get_by_test_id("api-op-count")).to_have_text("0 of 10 picked")


def test_invalid_output_shows_reason_and_try_again(page: Page, project: dict) -> None:
    page.goto("/api")
    page.get_by_test_id("api-source").fill(SPEC)
    pick(page, "GET /items")
    page.get_by_test_id("api-focus").fill("#badpath")
    page.get_by_test_id("api-generate").click()
    expect(page.get_by_test_id("generate-error")).to_contain_text("The model returned an invalid result")
    expect(page.get_by_test_id("invalid-detail")).to_contain_text("operation not in the input")
    expect(page.get_by_test_id("retry-generate")).to_be_visible()


def test_history_reopen_and_delete(page: Page, project: dict) -> None:
    page.goto("/api")
    page.get_by_test_id("api-source").fill(SPEC)
    pick(page, "GET /items")
    generate(page)
    page.reload()
    expect(page.get_by_test_id("api-empty")).to_be_visible()
    page.get_by_test_id("api-history-item").get_by_role("button").first.click()
    expect(page.get_by_test_id("api-case")).to_have_count(1)
    page.get_by_test_id("delete-api-suite").click()
    expect(page.get_by_test_id("api-history-item")).to_have_count(0)
    expect(page.get_by_test_id("api-empty")).to_be_visible()


def test_confidential_project_blocks_api_generation(page: Page, user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/api")
        page.get_by_test_id("api-source").fill(SPEC)
        pick(page, "GET /items")
        expect(page.get_by_test_id("api-generate")).to_be_disabled()
        expect(page.get_by_test_id("ai-blocked")).to_be_visible()
    finally:
        user.delete_project(p["id"])


def test_api_suites_are_private(user: SupabaseUser, other_user: SupabaseUser, project: dict) -> None:
    row = {
        "project_id": project["id"], "source_kind": "openapi", "case_count": 1,
        "operations": [{"id": "GET /a", "method": "GET", "path": "/a", "summary": "", "statuses": [], "secured": False}],
        "result": {"testCases": [], "notes": []},
    }
    mine = user.insert("api_suites", row)
    assert other_user.select("api_suites", f"id=eq.{mine['id']}") == []
    res = other_user.rest("POST", "api_suites", data=row)
    assert res.status in (403, 400), res.text()


@pytest.mark.mobile
def test_api_helper_stacks_on_phone(page: Page, project: dict) -> None:
    page.goto("/api")
    page.get_by_test_id("api-source").fill(SPEC)
    pick(page, "GET /items/{id}")
    generate(page)
    assert page.evaluate("document.documentElement.scrollWidth") <= 390
