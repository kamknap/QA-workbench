"""The llm Edge Function contract, called directly (mock mode, no UI)."""

import uuid
from collections.abc import Iterator

import pytest
from playwright.sync_api import APIRequestContext

from conftest import LLM_URL
from support.supabase_api import SupabaseUser


def call(user: SupabaseUser, body: dict, token: str | None = "user") -> tuple[int, dict]:
    headers = {"apikey": user.anon_key, "Content-Type": "application/json"}
    if token == "user":
        headers["Authorization"] = f"Bearer {user.access_token}"
    res = user.request.post(LLM_URL, headers=headers, data=body)
    return res.status, res.json()


@pytest.fixture
def api_project(user: SupabaseUser) -> Iterator[dict]:
    p = user.insert("projects", {"name": f"E2E llm {uuid.uuid4().hex[:6]}"})
    yield p
    user.delete_project(p["id"])


def polish(project_id: str, notes: str = "cart loses discount after qty change") -> dict:
    return {
        "task": "bug_report.polish",
        "projectId": project_id,
        "outputLanguage": "en",
        "input": {"rawNotes": notes},
    }


def test_ping(user: SupabaseUser) -> None:
    status, body = call(user, {"task": "system.ping", "projectId": None, "input": {}, "outputLanguage": "en"})
    assert status == 200, body
    assert body["data"] == {"ok": True}
    assert body["usage"]["mock"] is True


def test_polish_returns_validated_report_and_records_usage(user: SupabaseUser, api_project: dict) -> None:
    status, body = call(user, polish(api_project["id"]))
    assert status == 200, body
    report = body["data"]
    assert 0 < len(report["title"]) <= 120
    assert report["expected"] != report["actual"]
    usage = user.select("llm_usage", f"project_id=eq.{api_project['id']}&select=task,status")
    assert usage == [{"task": "bug_report.polish", "status": "ok"}]


def test_requires_sign_in(user: SupabaseUser, api_project: dict) -> None:
    status, _ = call(user, polish(api_project["id"]), token=None)
    assert status == 401


def test_unknown_task_is_rejected(user: SupabaseUser) -> None:
    status, body = call(user, {"task": "free.prompt", "projectId": None, "input": {"prompt": "hi"}, "outputLanguage": "en"})
    assert status == 400
    assert body["error"]["code"] == "unknown_task"


def test_confidential_project_is_rejected_server_side(user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E secret {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        status, body = call(user, polish(p["id"]))
        assert status == 403
        assert body["error"]["code"] == "confidential_project"
        assert user.select("llm_usage", f"project_id=eq.{p['id']}") == []
    finally:
        user.delete_project(p["id"])


def test_other_users_project_is_not_found(other_user: SupabaseUser, api_project: dict) -> None:
    status, body = call(other_user, polish(api_project["id"]))
    assert status == 404
    assert body["error"]["code"] == "project_not_found"


def test_invalid_model_output_after_retry(user: SupabaseUser, api_project: dict) -> None:
    status, body = call(user, polish(api_project["id"], "#fail please"))
    assert status == 422
    assert body["error"]["code"] == "invalid_model_output"


def test_client_cannot_rewrite_usage(user: SupabaseUser) -> None:
    """The limit counts llm_usage rows, so the client must not be able to delete them."""
    row = user.insert("llm_usage", {"task": "system.ping", "status": "ok"})
    user.rest("DELETE", f"llm_usage?id=eq.{row['id']}")
    user.rest("PATCH", f"llm_usage?id=eq.{row['id']}", data={"status": "error"})
    assert user.select("llm_usage", f"id=eq.{row['id']}&select=id,status") == [
        {"id": row["id"], "status": "ok"}
    ]


def test_local_limit_per_minute(user: SupabaseUser) -> None:
    for _ in range(10):
        user.insert("llm_usage", {"task": "system.ping", "status": "ok"})
    status, body = call(user, {"task": "system.ping", "projectId": None, "input": {}, "outputLanguage": "en"})
    assert status == 429
    assert body["error"]["code"] == "local_limit"
