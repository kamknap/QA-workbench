"""Thin Supabase REST client for test setup, cleanup and RLS checks (no UI)."""

from __future__ import annotations

from dataclasses import dataclass
from typing import Any

from playwright.sync_api import APIRequestContext, APIResponse

BUCKET = "screenshots"


@dataclass
class SupabaseUser:
    request: APIRequestContext
    url: str
    anon_key: str
    user_id: str
    access_token: str

    @classmethod
    def sign_in(
        cls, request: APIRequestContext, url: str, anon_key: str, email: str, password: str
    ) -> "SupabaseUser":
        res = request.post(
            f"{url}/auth/v1/token?grant_type=password",
            headers={"apikey": anon_key},
            data={"email": email, "password": password},
        )
        assert res.ok, f"sign-in failed for {email}: {res.status} {res.text()}"
        body = res.json()
        return cls(request, url, anon_key, body["user"]["id"], body["access_token"])

    @property
    def headers(self) -> dict[str, str]:
        return {"apikey": self.anon_key, "Authorization": f"Bearer {self.access_token}"}

    # ---- PostgREST -----------------------------------------------------------

    def rest(self, method: str, path: str, **kwargs: Any) -> APIResponse:
        headers = {**self.headers, **kwargs.pop("headers", {})}
        return self.request.fetch(f"{self.url}/rest/v1/{path}", method=method, headers=headers, **kwargs)

    def insert(self, table: str, row: dict[str, Any]) -> dict[str, Any]:
        res = self.rest("POST", table, data=row, headers={"Prefer": "return=representation"})
        assert res.ok, f"insert into {table} failed: {res.status} {res.text()}"
        return res.json()[0]

    def select(self, table: str, query: str = "select=*") -> list[dict[str, Any]]:
        res = self.rest("GET", f"{table}?{query}")
        assert res.ok, f"select from {table} failed: {res.status} {res.text()}"
        return res.json()

    # ---- Storage -------------------------------------------------------------

    def upload(self, path: str, content: bytes, content_type: str = "image/png") -> APIResponse:
        return self.request.post(
            f"{self.url}/storage/v1/object/{BUCKET}/{path}",
            headers={**self.headers, "Content-Type": content_type},
            data=content,
        )

    def download(self, path: str) -> APIResponse:
        return self.request.get(
            f"{self.url}/storage/v1/object/authenticated/{BUCKET}/{path}", headers=self.headers
        )

    def list_folder(self, prefix: str) -> list[str]:
        res = self.request.post(
            f"{self.url}/storage/v1/object/list/{BUCKET}",
            headers=self.headers,
            data={"prefix": prefix, "limit": 1000, "offset": 0},
        )
        assert res.ok, res.text()
        return [f"{prefix}/{o['name']}" for o in res.json() if o.get("id")]

    def delete_project(self, project_id: str) -> None:
        """Mirrors the app: Storage objects first, then the row (children cascade)."""
        paths = self.list_folder(f"{self.user_id}/{project_id}")
        if paths:
            self.request.delete(
                f"{self.url}/storage/v1/object/{BUCKET}", headers=self.headers, data={"prefixes": paths}
            )
        self.rest("DELETE", f"projects?id=eq.{project_id}")
