"""Row Level Security and Storage policies, checked through the public API (no UI)."""

import uuid
from collections.abc import Iterator

import pytest

from support.images import png
from support.supabase_api import SupabaseUser


@pytest.fixture
def owned_project(user: SupabaseUser) -> Iterator[dict]:
    p = user.insert("projects", {"name": f"E2E RLS {uuid.uuid4().hex[:6]}"})
    yield p
    user.delete_project(p["id"])


def test_other_user_cannot_read_rows(user: SupabaseUser, other_user: SupabaseUser, owned_project: dict) -> None:
    user.insert("requirements", {"project_id": owned_project["id"], "key": "REQ-1", "title": "Secret"})
    assert other_user.select("projects", f"id=eq.{owned_project['id']}") == []
    assert other_user.select("requirements", f"project_id=eq.{owned_project['id']}") == []


def test_other_user_cannot_update_or_delete(user: SupabaseUser, other_user: SupabaseUser, owned_project: dict) -> None:
    other_user.rest("PATCH", f"projects?id=eq.{owned_project['id']}", data={"name": "hijacked"})
    other_user.rest("DELETE", f"projects?id=eq.{owned_project['id']}")
    rows = user.select("projects", f"id=eq.{owned_project['id']}")
    assert [r["name"] for r in rows] == [owned_project["name"]]


def test_other_user_cannot_attach_rows_to_foreign_project(other_user: SupabaseUser, owned_project: dict) -> None:
    res = other_user.rest(
        "POST", "requirements", data={"project_id": owned_project["id"], "key": "X-1", "title": "Injected"}
    )
    assert res.status == 403, res.text()


def test_anonymous_requests_see_nothing(user: SupabaseUser, owned_project: dict) -> None:
    res = user.request.get(
        f"{user.url}/rest/v1/projects?select=id", headers={"apikey": user.anon_key}
    )
    assert res.ok and res.json() == []


def test_storage_paths_are_private_per_user(user: SupabaseUser, other_user: SupabaseUser, owned_project: dict) -> None:
    path = f"{user.user_id}/{owned_project['id']}/{uuid.uuid4()}.png"
    assert user.upload(path, png()).ok
    assert user.download(path).ok
    assert other_user.download(path).status in (400, 403, 404)
    # Nobody can write into another user's folder.
    foreign = f"{user.user_id}/{owned_project['id']}/{uuid.uuid4()}.png"
    assert not other_user.upload(foreign, png()).ok


def test_requirement_keys_unique_case_insensitive(user: SupabaseUser, owned_project: dict) -> None:
    user.insert("requirements", {"project_id": owned_project["id"], "key": "REQ-1", "title": "A"})
    res = user.rest("POST", "requirements", data={"project_id": owned_project["id"], "key": "req-1", "title": "B"})
    assert res.status == 409, res.text()
