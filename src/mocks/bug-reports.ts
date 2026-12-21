import type { BugReport, BugReportDraft } from "@/lib/schemas"

export const mockRawNotes = `discount SAVE10 works but when i change qty in cart to 3 the discount disappears, total goes back to full price. chrome, stage. happened twice. refresh doesnt fix`

/** Mock output of `bug_report.polish` for `mockRawNotes`. */
export const mockPolishedDraft: BugReportDraft = {
  title: "Discount code is removed from the cart after changing item quantity",
  steps: [
    "Sign in as a Customer on STAGE.",
    "Add any product to the cart.",
    "Open the cart and apply discount code SAVE10.",
    "Change the quantity of the product from 1 to 3.",
  ],
  expected:
    "The SAVE10 discount stays applied and is recalculated for the new subtotal (10% of 3 items).",
  actual:
    "The discount line disappears and the total shows the full price. Refreshing the page does not restore the discount.",
  environment: "STAGE · https://stage.shopflow.test · Chrome",
  severity: "major",
  priority: "high",
  notesForReporter: [
    "Add the exact Chrome version and OS.",
    "Does it also happen when the quantity is decreased, or only increased?",
    "Attach a screenshot or HAR of the cart request after the quantity change.",
  ],
}

export const mockBugReports: BugReport[] = [
  {
    id: "br-3",
    projectId: "p-shopflow",
    rawNotes: "postcode 00-95 accepted at checkout",
    title: "Checkout accepts a postcode with only four digits",
    steps: [
      "Go to checkout as a Customer.",
      'Enter "00-95" in Postcode.',
      "Fill the other fields with valid data and continue.",
    ],
    expected: 'Validation error "Enter a postcode in the format XX-XXX".',
    actual: "The form is accepted and the order moves to payment.",
    environment: "DEV · Chrome 131",
    severity: "minor",
    priority: "medium",
    notesForReporter: [],
    assetIds: [],
    generated: true,
    key: "BUG-3",
    status: "new",
    statusChangedAt: "2026-12-19T14:05:00Z",
    createdAt: "2026-12-19T14:05:00Z",
    updatedAt: "2026-12-19T14:05:00Z",
  },
  {
    id: "br-2",
    projectId: "p-shopflow",
    rawNotes: "after 5 bad passwords still can login",
    title: "Account is not locked after five failed sign-in attempts",
    steps: [
      "Open the sign-in page.",
      "Enter a valid email and a wrong password five times.",
      "Enter the correct password.",
    ],
    expected: "The account is locked for 15 minutes and a lockout message is shown.",
    actual: "The user is signed in on the sixth attempt.",
    environment: "STAGE · Firefox 133",
    severity: "critical",
    priority: "highest",
    notesForReporter: [],
    assetIds: [],
    generated: true,
    key: "BUG-2",
    status: "in_progress",
    statusChangedAt: "2026-12-17T10:22:00Z",
    createdAt: "2026-12-17T10:22:00Z",
    updatedAt: "2026-12-17T10:22:00Z",
  },
  {
    id: "br-1",
    projectId: "p-shopflow",
    rawNotes: "price on product tile cut off on small phone",
    title: "Product price is truncated on product tiles at 360 px width",
    steps: ["Open the product listing on a 360 px wide viewport."],
    expected: "The full price is visible on each tile.",
    actual: 'Prices longer than six characters are cut off ("$129.9").',
    environment: "DEV · Chrome DevTools, Galaxy S20 profile",
    severity: "trivial",
    priority: "low",
    notesForReporter: [],
    assetIds: [],
    generated: true,
    key: "BUG-1",
    status: "closed",
    statusChangedAt: "2026-12-12T08:47:00Z",
    createdAt: "2026-12-12T08:47:00Z",
    updatedAt: "2026-12-12T08:47:00Z",
  },
]

/** The same mock result with `outputLanguage: "pl"`. */
export const mockPolishedDraftPl: BugReportDraft = {
  title: "Kod rabatowy znika z koszyka po zmianie ilości produktu",
  steps: [
    "Zaloguj się jako Customer na środowisku STAGE.",
    "Dodaj dowolny produkt do koszyka.",
    "Otwórz koszyk i zastosuj kod rabatowy SAVE10.",
    "Zmień ilość produktu z 1 na 3.",
  ],
  expected:
    "Rabat SAVE10 pozostaje zastosowany i jest przeliczony dla nowej sumy częściowej (10% z 3 sztuk).",
  actual:
    "Pozycja rabatu znika, a suma pokazuje pełną cenę. Odświeżenie strony nie przywraca rabatu.",
  environment: "STAGE · https://stage.shopflow.test · Chrome",
  severity: "major",
  priority: "high",
  notesForReporter: [
    "Dodaj dokładną wersję Chrome i systemu operacyjnego.",
    "Czy błąd występuje też przy zmniejszaniu ilości, czy tylko przy zwiększaniu?",
    "Dołącz zrzut ekranu albo HAR żądania koszyka po zmianie ilości.",
  ],
}
