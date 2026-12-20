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


def test_output_language_follows_interface(page: Page, project: dict) -> None:
    page.goto("/bug-report")
    page.get_by_role("radio", name="Polski").click()
    page.get_by_test_id("raw-notes").fill("rabat znika")
    page.get_by_role("button", name="Generuj").click()
    expect(page.get_by_label("Tytuł")).to_have_value(
        "Kod rabatowy znika z koszyka po zmianie ilości produktu"
    )
