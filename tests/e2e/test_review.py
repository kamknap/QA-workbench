"""Requirement Reviewer (SPEC 5.5), with the llm function in mock mode."""

import uuid

from playwright.sync_api import Page, expect

from support.supabase_api import SupabaseUser

STORY = "Checkout should be fast and user-friendly.\nAs a customer I want to pay with a card."
RESULT = {
    "issues": [],
    "suggestedAcceptanceCriteria": [{"given": "a", "when": "b", "then": "c"}],
    "testabilityScore": 4,
    "testabilityJustification": "Clear.",
}


def run_review(page: Page) -> None:
    page.get_by_test_id("review-run").click()
    expect(page.get_by_test_id("review-result")).to_be_visible()


def test_review_pasted_text_and_save_as_requirement(page: Page, project: dict, user: SupabaseUser) -> None:
    page.goto("/review")
    page.get_by_test_id("review-input").fill(STORY)
    run_review(page)

    expect(page.get_by_test_id("testability-score")).to_have_text("2/5")
    issues = page.get_by_test_id("review-issue")
    expect(issues).to_have_count(3)
    expect(issues.first).to_have_attribute("data-type", "ambiguity")
    expect(issues.first).to_contain_text("What exact result should the user see")
    # The quote (the first words of the text) is highlighted in the reviewed text.
    expect(page.get_by_test_id("quote-mark")).to_have_count(1)
    expect(page.get_by_test_id("quote-mark")).to_contain_text("Checkout should be fast and user-friendly.")
    expect(page.get_by_test_id("review-history-item")).to_have_count(1)

    # Save with the first two of the three suggested criteria.
    page.get_by_test_id("criterion-3").uncheck()
    page.get_by_test_id("save-as-requirement").click()
    expect(page.get_by_text("REQ-1 added")).to_be_visible()
    req = user.select("requirements", f"project_id=eq.{project['id']}")[0]
    assert req["title"] == "Checkout should be fast and user-friendly."
    assert req["body"].startswith("As a customer I want to pay with a card.\n\nAcceptance criteria:\n- Given the user is signed in")
    assert req["body"].count("\n- ") == 2
    # The review is linked to the new requirement by a separate request
    # sent right after the toast, so wait for it instead of reading once.
    for _ in range(20):
        review = user.select("requirement_reviews", f"project_id=eq.{project['id']}")[0]
        if review["requirement_id"]:
            break
        page.wait_for_timeout(250)
    assert review["requirement_id"] == req["id"]
    assert review["testability_score"] == 2
    assert review["input_text"] == STORY

    # Once saved, the result offers adding criteria to that requirement instead.
    expect(page.get_by_test_id("add-criteria")).to_have_text("Add selected to REQ-1")
    page.goto("/requirements")
    expect(page.get_by_test_id("requirement-REQ-1").get_by_test_id("score-badge")).to_have_text("2/5")


def test_review_saved_requirement_and_add_criteria(page: Page, project: dict, user: SupabaseUser) -> None:
    req = user.insert(
        "requirements",
        {"project_id": project["id"], "key": "REQ-1", "title": "Pay by card", "body": "The customer pays quickly."},
    )
    page.goto("/requirements")
    page.get_by_test_id("requirement-REQ-1").get_by_role("button", name="Actions for REQ-1").click()
    page.get_by_role("menuitem", name="Review with AI").click()
    expect(page).to_have_url(f"/review?requirement={req['id']}")
    expect(page.get_by_test_id("review-pick-REQ-1")).to_have_attribute("aria-checked", "true")
    run_review(page)
    expect(page.get_by_test_id("quote-mark")).to_contain_text("Pay by card The customer pays")

    page.get_by_test_id("add-criteria").click()
    expect(page.get_by_text("3 criteria added to REQ-1")).to_be_visible()
    body = user.select("requirements", f"id=eq.{req['id']}")[0]["body"]
    assert body.startswith("The customer pays quickly.\n\nAcceptance criteria:\n- Given")
    assert body.count("\n- ") == 3

    page.get_by_test_id("generate-scenarios-from-review").click()
    expect(page).to_have_url(f"/scenarios?requirement={req['id']}")
    expect(page.get_by_test_id("pick-REQ-1")).to_be_checked()


def test_generate_scenarios_from_pasted_text(page: Page, project: dict) -> None:
    page.goto("/review")
    page.get_by_test_id("review-input").fill(STORY)
    run_review(page)
    page.get_by_test_id("generate-scenarios-from-review").click()
    expect(page).to_have_url("/scenarios")
    expect(page.get_by_test_id("story-input")).to_have_value(STORY)


def test_history_reopens_without_ai_and_deletes(page: Page, project: dict, user: SupabaseUser) -> None:
    user.insert(
        "requirement_reviews",
        {"project_id": project["id"], "input_text": "Older requirement text", "result": RESULT, "testability_score": 4},
    )
    page.goto("/review")
    item = page.get_by_test_id("review-history-item")
    expect(item).to_have_count(1)
    expect(item).to_contain_text("4/5")
    item.get_by_role("button", name="Open review: Older requirement text").click()
    expect(page.get_by_test_id("testability-score")).to_have_text("4/5")
    expect(page.get_by_test_id("review-issues")).to_have_count(0)
    assert user.select("llm_usage", "task=eq.requirements.review") == []

    item.get_by_test_id("delete-review").click()
    expect(page.get_by_text("Review deleted")).to_be_visible()
    expect(page.get_by_test_id("review-empty")).to_be_visible()
    assert user.select("requirement_reviews", f"project_id=eq.{project['id']}") == []


def test_quote_not_in_text_shows_error_with_retry(page: Page, project: dict, user: SupabaseUser) -> None:
    page.goto("/review")
    page.get_by_test_id("review-input").fill("Pay fast #badquote")
    page.get_by_test_id("review-run").click()
    expect(page.get_by_test_id("generate-error")).to_be_visible()
    expect(page.get_by_test_id("retry-generate")).to_be_visible()
    assert user.select("requirement_reviews", f"project_id=eq.{project['id']}") == []


def test_polish_output_also_for_client_questions(page: Page, project: dict) -> None:
    page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'pl')")
    page.goto("/review")
    page.get_by_test_id("review-input").fill("Płatność ma być szybka.")
    run_review(page)
    expect(page.get_by_test_id("testability-justification")).to_contain_text("Główny cel")
    issue = page.get_by_test_id("review-issue").first
    expect(issue).to_contain_text("Niejasność")
    expect(issue).to_contain_text("Jaki dokładnie wynik ma zobaczyć użytkownik")
    expect(page.get_by_test_id("review-criteria")).to_contain_text("Zakładając użytkownik jest zalogowany")


def test_confidential_project_blocks_review(page: Page, user: SupabaseUser) -> None:
    p = user.insert("projects", {"name": f"E2E conf {uuid.uuid4().hex[:6]}", "is_confidential": True})
    try:
        page.add_init_script(f"localStorage.setItem('qaw.activeProjectId', '{p['id']}')")
        page.add_init_script("localStorage.setItem('qaw.uiLanguage', 'en')")
        page.goto("/review")
        page.get_by_test_id("review-input").fill("Pay fast")
        expect(page.get_by_test_id("review-run")).to_be_disabled()
        expect(page.get_by_test_id("ai-blocked")).to_be_visible()
    finally:
        user.delete_project(p["id"])


def test_reviews_are_private_and_links_stay_in_project(
    user: SupabaseUser, other_user: SupabaseUser, project: dict
) -> None:
    mine = user.insert(
        "requirement_reviews",
        {"project_id": project["id"], "input_text": "Secret", "result": RESULT, "testability_score": 4},
    )
    assert other_user.select("requirement_reviews", f"id=eq.{mine['id']}") == []
    theirs = other_user.insert("projects", {"name": f"E2E other {uuid.uuid4().hex[:6]}"})
    try:
        their_req = other_user.insert(
            "requirements", {"project_id": theirs["id"], "key": "REQ-1", "title": "Theirs"}
        )
        # A review in my project cannot point at another user's requirement.
        res = user.rest(
            "POST",
            "requirement_reviews",
            data={
                "project_id": project["id"],
                "requirement_id": their_req["id"],
                "input_text": "x",
                "result": RESULT,
                "testability_score": 3,
            },
        )
        assert res.status == 403, res.text()
        # The score must stay within 1-5.
        bad = user.rest(
            "POST",
            "requirement_reviews",
            data={"project_id": project["id"], "input_text": "x", "result": RESULT, "testability_score": 6},
        )
        assert bad.status == 400, bad.text()
    finally:
        other_user.delete_project(theirs["id"])


def test_long_quote_and_question_stay_inside_the_panel(page: Page, project: dict) -> None:
    page.set_viewport_size({"width": 1440, "height": 900})
    page.goto("/review")
    # The mock quotes the first six words: make them long, as a long sentence quote would be.
    long_words = " ".join(["możliwośćpolubieniapostównastroniegłównej"] * 6)
    page.get_by_test_id("review-input").fill(long_words + " aby wyrazić, że coś mi się podoba.")
    run_review(page)
    expect(page.get_by_test_id("review-issue").first).to_be_visible()
    overflow = page.evaluate(
        "document.documentElement.scrollWidth - document.documentElement.clientWidth"
    )
    assert overflow <= 0, f"page scrolls sideways by {overflow}px"
    panel = page.get_by_test_id("review-issues").bounding_box()
    for card in page.get_by_test_id("review-issue").all():
        box = card.bounding_box()
        assert box["x"] + box["width"] <= panel["x"] + panel["width"] + 1


def test_output_language_picker_on_review(page: Page, project: dict) -> None:
    page.goto("/review")
    page.get_by_test_id("output-language").get_by_role("radio", name="AI output in Polish").click()
    page.goto("/scenarios")
    expect(
        page.get_by_test_id("output-language").get_by_role("radio", name="AI output in Polish")
    ).to_be_checked()

