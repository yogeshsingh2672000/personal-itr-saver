import { describe, expect, it } from "vitest"

import { formatINR, formatINRShort, fromRupees, parseINR } from "./money"

describe("fromRupees", () => {
  it("converts whole rupees to paise", () => {
    expect(fromRupees(1_50_000)).toBe(1_50_00_000)
  })

  it("rejects fractional rupees", () => {
    expect(() => fromRupees(10.5)).toThrow(RangeError)
  })
})

describe("formatINR", () => {
  it("uses Indian digit grouping", () => {
    expect(formatINR(fromRupees(1_23_456))).toBe("₹1,23,456")
    expect(formatINR(fromRupees(1_23_45_678))).toBe("₹1,23,45,678")
  })

  it("formats zero and negative amounts", () => {
    expect(formatINR(0)).toBe("₹0")
    expect(formatINR(fromRupees(-500))).toBe("-₹500")
  })

  it("rounds to the nearest rupee unless paise are asked for", () => {
    expect(formatINR(150)).toBe("₹2")
    expect(formatINR(12_345_650, { showPaise: true })).toBe("₹1,23,456.50")
  })

  it("rejects amounts that aren't whole paise", () => {
    expect(() => formatINR(1.5)).toThrow(RangeError)
  })
})

describe("formatINRShort", () => {
  it("uses lakh and crore for big amounts", () => {
    expect(formatINRShort(fromRupees(12_50_000))).toBe("₹12.5 lakh")
    expect(formatINRShort(fromRupees(1_00_00_000))).toBe("₹1 crore")
    expect(formatINRShort(fromRupees(2_35_00_000))).toBe("₹2.35 crore")
    expect(formatINRShort(fromRupees(-3_00_000))).toBe("-₹3 lakh")
  })

  it("moves up to crore when rounding reaches 100 lakh", () => {
    expect(formatINRShort(fromRupees(99_99_999))).toBe("₹1 crore")
  })

  it("shows the full amount below one lakh", () => {
    expect(formatINRShort(fromRupees(45_000))).toBe("₹45,000")
  })
})

describe("parseINR", () => {
  it.each([
    ["1,23,456.50", 12_345_650],
    ["₹ 1,23,456", 12_345_600],
    ["500", 50_000],
    ["0.5", 50],
    ["1.", 100],
    ["-500", -50_000],
    ["-0", 0],
  ])("reads %s as %d paise", (input, paise) => {
    expect(parseINR(input)).toBe(paise)
  })

  it.each(["", "abc", "1.234", "12-3", "₹", "1e5"])("rejects %j", (input) => {
    expect(parseINR(input)).toBeNull()
  })
})
