import { describe, expect, it } from "vitest"
import type { TestCase } from "@/lib/schemas"
import {
  emptyFieldRule,
  generatedToNew,
  isIncomplete,
  parseFieldRule,
  reviewList,
  splitValues,
} from "./scenarios"

const rule = (over: Partial<ReturnType<typeof emptyFieldRule>>) => ({
  ...emptyFieldRule(),
  ...over,
})

describe("parseFieldRule", () => {
  it("parses an integer range", () => {
    expect(parseFieldRule(rule({ name: " Quantity ", min: "1", max: "10" }))).toEqual({
      name: "Quantity",
      kind: "range",
      min: 1,
      max: 10,
    })
  })

  it("derives the step from decimals, also with a comma", () => {
    expect(parseFieldRule(rule({ name: "Price", min: "0,5", max: "99.99" }))).toEqual({
      name: "Price",
      kind: "range",
      min: 0.5,
      max: 99.99,
      step: 0.01,
    })
  })

  it("returns null without a name, with min > max or with a missing bound", () => {
    expect(parseFieldRule(rule({ min: "1", max: "2" }))).toBeNull()
    expect(parseFieldRule(rule({ name: "A", min: "5", max: "2" }))).toBeNull()
    expect(parseFieldRule(rule({ name: "A", min: "", max: "2" }))).toBeNull()
    expect(parseFieldRule(rule({ name: "A", min: "x", max: "2" }))).toBeNull()
  })

  it("parses allowed values without duplicates", () => {
    expect(
      parseFieldRule(rule({ name: "Payment", kind: "values", values: "card, blik,, card" })),
    ).toEqual({ name: "Payment", kind: "values", values: ["card", "blik"] })
    expect(parseFieldRule(rule({ name: "Payment", kind: "values", values: " , " }))).toBeNull()
  })
})

describe("isIncomplete and splitValues", () => {
  it("flags typed but unusable rules only", () => {
    expect(isIncomplete(emptyFieldRule())).toBe(false)
    expect(isIncomplete(rule({ name: "A" }))).toBe(true)
    expect(isIncomplete(rule({ name: "A", min: "1", max: "2" }))).toBe(false)
    expect(splitValues("a, b ,a")).toEqual(["a", "b"])
  })
})

describe("generatedToNew", () => {
  it("saves drafts marked as generated and links requirements by key", () => {
    const [row] = generatedToNew(
      [
        {
          title: "T",
          preconditions: "",
          steps: [{ action: "a", data: "", expected: "e" }],
          type: "boundary",
          technique: "boundary_value_analysis",
          priority: "high",
          tags: ["cart"],
          requirementKeys: ["REQ-2", "REQ-9"],
          rationale: "r",
        },
      ],
      [{ id: "r2", key: "REQ-2" }],
    )
    expect(row).toMatchObject({ status: "draft", generated: true, requirementIds: ["r2"] })
  })
})

describe("reviewList", () => {
  const tc = (key: string, over: Partial<TestCase>): TestCase => ({
    id: key,
    projectId: "p",
    key,
    title: key,
    preconditions: "",
    steps: [{ action: "a", data: "", expected: "e" }],
    type: "positive",
    technique: "other",
    priority: "medium",
    tags: [],
    status: "draft",
    generated: true,
    requirementKeys: [],
    rationale: "",
    ...over,
  })

  it("keeps generated drafts and handled cases, sorted by key number", () => {
    const list = reviewList(
      [
        tc("TC-010", {}),
        tc("TC-002", { status: "approved" }),
        tc("TC-003", { status: "approved" }),
        tc("TC-004", { generated: false }),
        tc("TC-009", {}),
      ],
      new Set(["TC-002", "TC-004"]),
    )
    expect(list.map((c) => c.key)).toEqual(["TC-002", "TC-004", "TC-009", "TC-010"])
  })
})
