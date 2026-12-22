import { describe, expect, it } from "vitest"
import type { TestCase } from "@/lib/schemas"
import { pytestFileName } from "./index"
import { pyIdent, testCasesToPytest } from "./pytest"

const tc = (over: Partial<TestCase>): TestCase =>
  ({
    id: "1",
    key: "TC-001",
    title: "Apply a valid code",
    preconditions: "",
    steps: [{ action: "Enter code", data: "SAVE10", expected: "Discount shown" }],
    type: "positive",
    technique: "equivalence_partitioning",
    priority: "medium",
    tags: [],
    status: "draft",
    generated: false,
    rationale: "",
    requirementKeys: [],
    ...over,
  }) as TestCase

describe("pytest skeleton export", () => {
  it("makes ASCII identifiers and a collectable file name", () => {
    expect(pyIdent("Kod rabatowy – zły!")).toBe("kod_rabatowy_zly")
    expect(pytestFileName("ShopFlow 2.0")).toBe("test_shopflow_2_0.py")
  })

  it("groups cases by requirement and keeps steps as comments", () => {
    const py = testCasesToPytest([
      tc({ key: "TC-002", title: "Reject expired", requirementKeys: ["REQ-10"] }),
      tc({ key: "TC-001", requirementKeys: ["REQ-2"], preconditions: "Cart has 1 item" }),
      tc({ key: "TC-003", title: 'Odd """ title' }),
    ])
    expect(py.startsWith("import pytest\n")).toBe(true)
    expect(py.indexOf("class TestREQ2:")).toBeLessThan(py.indexOf("class TestREQ10:"))
    expect(py).toContain("    def test_tc_001_apply_a_valid_code(self):")
    expect(py).toContain('        """TC-001: Apply a valid code"""')
    expect(py).toContain("        # Preconditions: Cart has 1 item")
    expect(py).toContain("        # 1. Enter code | Data: SAVE10 | Expected: Discount shown")
    expect(py).toContain('def test_tc_003_odd_title():\n    """TC-003: Odd \\"\\"\\" title"""')
    expect(py.match(/pytest\.skip\("not implemented"\)/g)).toHaveLength(3)
  })

  it("uses Polish comment labels", () => {
    expect(testCasesToPytest([tc({})], "pl")).toContain("# 1. Enter code | Dane: SAVE10")
  })
})
