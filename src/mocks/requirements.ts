import type { Requirement, RequirementTestLink } from "@/lib/schemas"

export const mockRequirements: Requirement[] = [
  {
    id: "r-1",
    projectId: "p-shopflow",
    key: "REQ-1",
    title: "Sign in with email and password",
    body: "A customer signs in with email and password. After 5 failed attempts the account is locked for 15 minutes.",
  },
  {
    id: "r-2",
    projectId: "p-shopflow",
    key: "REQ-2",
    title: "Change item quantity in cart",
    body: "A customer can set the quantity of each cart item from 1 to 10. The subtotal updates immediately.",
  },
  {
    id: "r-3",
    projectId: "p-shopflow",
    key: "REQ-3",
    title: "Apply a discount code",
    body: "One case-insensitive discount code per order. Invalid or expired codes show an error.",
  },
  {
    id: "r-4",
    projectId: "p-shopflow",
    key: "REQ-4",
    title: "Validate shipping address",
    body: "Postcode must match XX-XXX. Phone is optional; if given it has 9 digits.",
  },
  {
    id: "r-5",
    projectId: "p-shopflow",
    key: "REQ-5",
    title: "Send order confirmation email",
    body: "After successful payment the customer receives a confirmation email within 2 minutes.",
  },
]

export const mockLinks: RequirementTestLink[] = [
  { requirementId: "r-1", testCaseId: "tc-1" },
  { requirementId: "r-1", testCaseId: "tc-2" },
  { requirementId: "r-2", testCaseId: "tc-3" },
  { requirementId: "r-2", testCaseId: "tc-4" },
  { requirementId: "r-2", testCaseId: "tc-5" },
  { requirementId: "r-3", testCaseId: "tc-6" },
  { requirementId: "r-3", testCaseId: "tc-7" },
  { requirementId: "r-4", testCaseId: "tc-8" },
]
