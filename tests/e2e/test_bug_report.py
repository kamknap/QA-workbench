from playwright.sync_api import Page, expect


def test_generate_bug_report_from_notes(page: Page, project: dict) -> None:
    page.goto("/bug-report")
    page.get_by_test_id("raw-notes").fill("SAVE10 disappears when qty changes to 3, chrome stage")
    page.get_by_role("button", name="Generate").click()
    expect(page.get_by_label("Title")).to_have_value(
        "Discount code is removed from the cart after changing item quantity"
    )


def test_invalid_output_shows_error_with_try_again(page: Page, project: dict) -> None:
    page.goto("/bug-report")
    page.get_by_test_id("raw-notes").fill("#fail broken notes")
    page.get_by_role("button", name="Generate").click()
    error = page.get_by_test_id("generate-error")
    expect(error).to_contain_text("The model returned an invalid result")
    page.get_by_test_id("raw-notes").fill("now valid notes")
    page.get_by_test_id("retry-generate").click()
    expect(page.get_by_label("Title")).to_have_value(
        "Discount code is removed from the cart after changing item quantity"
    )


def test_rate_limit_names_the_limit_and_the_wait(page: Page, project: dict) -> None:
    page.goto("/bug-report")
    page.get_by_test_id("raw-notes").fill("#ratelimit notes")
    page.get_by_role("button", name="Generate").click()
    error = page.get_by_test_id("generate-error")
    expect(error).to_have_attribute("data-reason", "minute")
    expect(error).to_contain_text("Per-minute limit reached")
    expect(page.get_by_test_id("limit-retry-after")).to_have_text("Gemini asked to wait 30 s.")
    expect(page.get_by_test_id("limit-detail")).to_contain_text("mock rate limit")


def test_output_language_follows_interface(page: Page, project: dict) -> None:
    page.goto("/bug-report")
    page.get_by_role("radio", name="Polski").click()
    page.get_by_test_id("raw-notes").fill("rabat znika")
    page.get_by_role("button", name="Generuj").click()
    expect(page.get_by_label("Tytuł")).to_have_value(
        "Kod rabatowy znika z koszyka po zmianie ilości produktu"
    )


def test_output_language_picker_overrides_interface(page: Page, project: dict) -> None:
    page.goto("/bug-report")
    picker = page.get_by_test_id("output-language")
    expect(picker.get_by_role("radio", name="AI output in English")).to_be_checked()
    picker.get_by_role("radio", name="AI output in Polish").click()
    page.get_by_test_id("raw-notes").fill("rabat znika")
    page.get_by_role("button", name="Generate").click()
    expect(page.get_by_label("Title")).to_have_value(
        "Kod rabatowy znika z koszyka po zmianie ilości produktu"
    )
    # The choice is the same setting as in Settings, so it sticks after a reload.
    page.reload()
    expect(page.get_by_test_id("output-language").get_by_role("radio", name="AI output in Polish")).to_be_checked()


TITLE_EN = "Discount code is removed from the cart after changing item quantity"


def history(page: Page):
    return page.get_by_test_id("bug-report-history").filter(visible=True).get_by_test_id("history-item")


def test_generate_with_screenshot_save_reopen_and_update(page: Page, project: dict, user) -> None:
    from support.images import png

    page.goto(f"/projects/{project['id']}")
    page.get_by_test_id("screenshot-input").set_input_files(
        files=[{"name": "cart.png", "mimeType": "image/png", "buffer": png()}]
    )
    expect(page.get_by_test_id("screenshot")).to_have_count(1)

    page.goto("/bug-report")
    page.get_by_test_id("raw-notes").fill("discount gone after qty change")
    page.get_by_role("button", name="cart", exact=True).click()
    page.get_by_role("button", name="Generate").click()
    expect(page.get_by_label("Title")).to_have_value(TITLE_EN)
    page.get_by_test_id("save-bug-report").click()
    expect(page.get_by_text("Saved as BUG-1")).to_be_visible()
    expect(history(page)).to_have_count(1)

    rows = user.select("bug_reports", f"project_id=eq.{project['id']}")
    assert len(rows) == 1
    assert rows[0]["generated"] is True
    assert len(rows[0]["asset_ids"]) == 1
    assert rows[0]["markdown"].startswith("h3. " + TITLE_EN) or TITLE_EN in rows[0]["markdown"]

    # Reopen after a reload and edit: Save updates the same row.
    page.reload()
    history(page).first.get_by_role("button", name=TITLE_EN + " New Major High").click()
    page.get_by_label("Title").fill("Discount disappears after quantity change")
    page.get_by_test_id("save-bug-report").click()
    expect(history(page)).to_have_count(1)
    expect(history(page).first).to_contain_text("Discount disappears after quantity change")


def test_manual_entry_without_ai(page: Page, project: dict, user) -> None:
    page.goto("/bug-report")
    page.get_by_test_id("write-manually").click()
    page.get_by_test_id("save-bug-report").click()
    expect(page.get_by_text("Add a title before saving.")).to_be_visible()

    page.get_by_label("Title").fill("Postcode field accepts four digits")
    page.get_by_role("textbox", name="Step 1").fill("Enter 00-95 in Postcode")
    page.get_by_label("Expected result").fill("Validation error")
    page.get_by_label("Actual result").fill("Form is accepted")
    page.get_by_test_id("save-bug-report").click()
    expect(history(page)).to_have_count(1)
    rows = user.select("bug_reports", f"project_id=eq.{project['id']}")
    assert rows[0]["generated"] is False
    assert rows[0]["steps"] == ["Enter 00-95 in Postcode"]


def test_duplicate_and_delete_from_history(page: Page, project: dict, user) -> None:
    user.insert(
        "bug_reports",
        {"project_id": project["id"], "key": "BUG-1", "title": "Login button misaligned", "steps": ["Open login"], "severity": "trivial"},
    )
    page.goto("/bug-report")
    item = history(page).first
    item.get_by_role("button", name="Actions for Login button misaligned").click()
    page.get_by_role("menuitem", name="Duplicate").click()
    expect(page.get_by_label("Title")).to_have_value("Login button misaligned (copy)")
    page.get_by_test_id("save-bug-report").click()
    expect(history(page)).to_have_count(2)

    history(page).filter(has_text="(copy)").get_by_role("button", name="Actions for Login button misaligned (copy)").click()
    page.get_by_role("menuitem", name="Delete").click()
    expect(history(page)).to_have_count(1)


def test_confidential_project_blocks_ai_but_allows_manual(page: Page, user) -> None:
    import uuid

    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.goto("/bug-report")
        page.get_by_test_id("raw-notes").fill("something broke")
        expect(page.get_by_role("button", name="Generate")).to_be_disabled()
        expect(page.get_by_test_id("ai-blocked")).to_be_visible()
        page.get_by_test_id("write-manually").click()
        page.get_by_label("Title").fill("Confidential defect")
        page.get_by_test_id("save-bug-report").click()
        expect(history(page)).to_have_count(1)
    finally:
        user.delete_project(p["id"])
