from playwright.sync_api import Page, expect

from support.images import png
from support.supabase_api import SupabaseUser


def test_upload_caption_and_delete_screenshot(page: Page, project: dict, user: SupabaseUser) -> None:
    page.goto(f"/projects/{project['id']}")
    page.get_by_test_id("screenshot-input").set_input_files(
        files=[{"name": "login-error.png", "mimeType": "image/png", "buffer": png()}]
    )
    shot = page.get_by_test_id("screenshot")
    expect(shot).to_have_count(1)
    # The image is served through a signed URL from the private bucket.
    expect(shot.get_by_role("img", name="login-error")).to_have_js_property("complete", True)
    assert shot.get_by_role("img").evaluate("img => img.naturalWidth") == 64

    caption = shot.get_by_test_id("screenshot-caption")
    caption.fill("Sign-in error banner")
    caption.blur()
    expect(page.get_by_text("Caption saved")).to_be_visible()
    page.reload()
    expect(page.get_by_test_id("screenshot-caption")).to_have_value("Sign-in error banner")

    rows = user.select("project_assets", f"project_id=eq.{project['id']}")
    assert len(rows) == 1
    assert rows[0]["storage_path"].startswith(f"{user.user_id}/{project['id']}/")

    page.get_by_role("button", name="Delete screenshot Sign-in error banner").click()
    expect(page.get_by_test_id("screenshot")).to_have_count(0)
    assert user.list_folder(f"{user.user_id}/{project['id']}") == []


def test_non_image_file_is_refused(page: Page, project: dict) -> None:
    page.goto(f"/projects/{project['id']}")
    page.get_by_test_id("screenshot-input").set_input_files(
        files=[{"name": "notes.txt", "mimeType": "text/plain", "buffer": b"hello"}]
    )
    expect(page.get_by_text("notes.txt is not a PNG, JPG or WebP image.")).to_be_visible()
    expect(page.get_by_test_id("screenshot")).to_have_count(0)
