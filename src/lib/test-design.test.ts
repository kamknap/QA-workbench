import { describe, expect, it } from "vitest"
import {
  boundaryValues,
  boundaryValues3,
  designText,
  designValues,
  EMPTY_VALUE,
  equivalencePartitions,
  NOT_IN_LIST,
  valuePartitions,
} from "./test-design"

describe("boundaryValues", () => {
  it("returns two-value BVA for an integer range", () => {
    expect(boundaryValues({ min: 1, max: 10 })).toEqual([0, 1, 10, 11])
  })

  it("supports decimal steps without float noise", () => {
    expect(boundaryValues({ min: 0.1, max: 0.3, step: 0.1 })).toEqual([0, 0.1, 0.3, 0.4])
  })

  it("collapses duplicates when min equals max", () => {
    expect(boundaryValues({ min: 5, max: 5 })).toEqual([4, 5, 6])
  })

  it("rejects min > max", () => {
    expect(() => boundaryValues({ min: 3, max: 1 })).toThrow()
  })
})

describe("boundaryValues3", () => {
  it("returns three-value BVA sorted", () => {
    expect(boundaryValues3({ min: 1, max: 10 })).toEqual([0, 1, 2, 9, 10, 11])
  })
})

describe("equivalencePartitions", () => {
  it("has one valid and three invalid partitions with representatives inside them", () => {
    const p = equivalencePartitions({ min: 1, max: 10 })
    expect(p.filter((x) => x.valid)).toHaveLength(1)
    const valid = p.find((x) => x.valid)!.representative as number
    expect(valid).toBeGreaterThanOrEqual(1)
    expect(valid).toBeLessThanOrEqual(10)
    expect(p[0]!.representative).toBeLessThan(1)
    expect(p[2]!.representative).toBeGreaterThan(10)
  })
})

describe("valuePartitions", () => {
  it("makes each allowed value valid and adds 'not in the list' and 'empty'", () => {
    const p = valuePartitions(["card", " blik ", "card", ""])
    expect(p.map((x) => [x.label, x.valid])).toEqual([
      ["card", true],
      ["blik", true],
      [NOT_IN_LIST, false],
      [EMPTY_VALUE, false],
    ])
  })

  it("picks an invalid representative that is not an allowed value", () => {
    const p = valuePartitions(["other"])
    expect(p.find((x) => x.label === NOT_IN_LIST)!.representative).toBe("other_x")
  })

  it("rejects an empty list", () => {
    expect(() => valuePartitions([" "])).toThrow()
  })
})

describe("designValues and designText", () => {
  it("computes BVA and EP for a range and none of BVA for a value list", () => {
    const range = designValues({ name: "Quantity", kind: "range", min: 1, max: 10 })
    expect(range.boundaryValues).toEqual([0, 1, 10, 11])
    const list = designValues({ name: "Payment", kind: "values", values: ["card"] })
    expect(list.boundaryValues).toEqual([])
    const text = designText([range, list])
    expect(text).toContain("Field: Quantity\nBoundary values: 0, 1, 10, 11")
    expect(text).toContain("- 1–10 (valid): 6")
    expect(text).toContain('- empty (invalid): ""')
    expect(text).not.toContain("Field: Payment\nBoundary")
  })
})
