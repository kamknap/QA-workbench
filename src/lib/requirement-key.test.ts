import { describe, expect, it } from "vitest"
import { nextRequirementKey, nextTestCaseKey } from "./requirement-key"

describe("nextRequirementKey", () => {
  it("starts at REQ-1 for an empty project", () => {
    expect(nextRequirementKey([])).toBe("REQ-1")
  })

  it("takes the highest number, not the count, and ignores gaps", () => {
    expect(nextRequirementKey(["REQ-1", "REQ-7", "REQ-3"])).toBe("REQ-8")
  })

  it("ignores Jira keys and is case-insensitive", () => {
    expect(nextRequirementKey(["SHOP-120", "req-2"])).toBe("REQ-3")
  })
})

describe("nextTestCaseKey", () => {
  it("pads to three digits and continues after the highest key", () => {
    expect(nextTestCaseKey([])).toBe("TC-001")
    expect(nextTestCaseKey(["TC-008", "TC-016"])).toBe("TC-017")
  })
})
