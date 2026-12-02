import { describe, expect, it } from "vitest"

import { fromRupees as r } from "@/lib/money"
import { emptyTaxInput, type TaxInput } from "@/lib/tax/input"
import { FY2025_26 as rules } from "@/server/rules/fy2025-26"

import { buildItr1Guide } from "./itr1"

/** Old regime is cheaper here. */
function oldWins(): TaxInput {
  const input = emptyTaxInput()
  input.salary = { ...input.salary, gross: r(18_00_000), basicDa: r(7_20_000), professionalTax: r(2_500) }
  input.hra = { received: r(3_60_000), rentPaid: r(4_80_000), city: "delhi" }
  input.deductions = { ...input.deductions, sec80C: r(1_50_000), sec80CCD1B: r(50_000), healthSelf: r(25_000), healthParents: r(50_000), parentsSenior: true }
  input.houseProperty = { ...input.houseProperty, selfOccupiedInterest: r(2_00_000) }
  input.otherIncome = { ...input.otherIncome, savingsInterest: r(8_000) }
  input.taxesPaid = { ...input.taxesPaid, tdsSalary: r(90_000) }
  return input
}

const screen = (guide: ReturnType<typeof buildItr1Guide>, id: string) => guide.screens.find((s) => s.id === id)!
const value = (guide: ReturnType<typeof buildItr1Guide>, id: string, label: string) =>
  screen(guide, id).values.find((v) => v.label.startsWith(label))

describe("buildItr1Guide: when and how to file", () => {
  it("files on time before the due date, in the cheaper regime", () => {
    const guide = buildItr1Guide(oldWins(), rules, { revising: false, today: "2026-07-15" })
    expect(guide.filing.section).toBe("139(1)")
    expect(guide.filing.fee).toBe(0)
    expect(guide.regime).toBe("old")
    expect(value(guide, "personal", "Do you wish to exercise the option u/s 115BAC(6)")?.value).toBe("Yes")
  })

  it("files a late return after the due date: new regime only, with the 234F fee", () => {
    const guide = buildItr1Guide(oldWins(), rules, { revising: false, today: "2026-12-02" })
    expect(guide.filing.section).toBe("139(4)")
    expect(guide.filing.portalOption).toBe("139(4)-Belated")
    expect(guide.filing.oldRegimeAllowed).toBe(false)
    expect(guide.regime).toBe("new")
    expect(guide.regimeNote).toContain("must use the new regime")
    expect(guide.filing.fee).toBe(r(5_000))
    expect(value(guide, "personal", "Do you wish to exercise the option u/s 115BAC(6)")?.value).toBe("No")
  })

  it("charges the smaller late fee when total income is ₹5 lakh or less", () => {
    const input = emptyTaxInput()
    input.salary.gross = r(5_00_000)
    const guide = buildItr1Guide(input, rules, { revising: false, today: "2026-12-02" })
    expect(guide.filing.fee).toBe(r(1_000))
  })

  it("says plainly when the late-return window has closed", () => {
    const guide = buildItr1Guide(oldWins(), rules, { revising: false, today: "2027-01-02" })
    expect(guide.filing.open).toBe(false)
    expect(guide.filing.message).toContain("updated return")
  })

  it("revises with no fee until 31 December, then with the 234-I fee until 31 March", () => {
    const free = buildItr1Guide(oldWins(), rules, { revising: true, today: "2026-12-02" })
    expect(free.filing.section).toBe("139(5)")
    expect(free.filing.fee).toBe(0)
    expect(free.regime).toBe("old")

    const paid = buildItr1Guide(oldWins(), rules, { revising: true, today: "2027-01-15" })
    expect(paid.filing.fee).toBe(r(5_000))

    const closed = buildItr1Guide(oldWins(), rules, { revising: true, today: "2027-04-01" })
    expect(closed.filing.open).toBe(false)
  })
})

describe("buildItr1Guide: values to enter", () => {
  const guide = buildItr1Guide(oldWins(), rules, { revising: true, regime: "old", today: "2026-12-02" })

  it("gives salary, HRA, deductions and taxes in whole rupees ready to paste", () => {
    expect(value(guide, "income", "Salary as per section 17(1)")?.copy).toBe("1800000")
    expect(value(guide, "income", "Exempt allowance: 10(13A)")?.copy).toBe("360000")
    expect(value(guide, "income", "HRA details: Place of work")?.value).toBe("Metro")
    expect(value(guide, "income", "Professional tax u/s 16(iii)")?.copy).toBe("2500")
    expect(value(guide, "income", "House property: Interest payable")?.copy).toBe("200000")
    expect(value(guide, "income", "Other sources: Interest from Saving Account")?.copy).toBe("8000")
    expect(value(guide, "deductions", "Section 80C")?.copy).toBe("150000")
    expect(value(guide, "deductions", "Section 80D: parents")?.copy).toBe("50000")
    expect(value(guide, "deductions", "Section 80TTA")?.copy).toBe("8000")
    expect(value(guide, "taxes-paid", "TDS on salary")?.copy).toBe("90000")
  })

  it("matches the calculation's totals", () => {
    // ₹99,320 for the base case, less 20% + cess on ₹2,500 of professional tax.
    expect(guide.totals.totalTax).toBe(r(98_800))
    expect(value(guide, "liability", "Total tax")?.copy).toBe("98800")
    expect(value(guide, "liability", "Tax to pay before filing")?.copy).toBe("8800")
  })

  it("keeps professional tax at zero and lists only 80CCD(2) in the new regime", () => {
    const input = oldWins()
    input.employerNps = r(50_000)
    const fresh = buildItr1Guide(input, rules, { revising: true, regime: "new", today: "2026-12-02" })
    expect(value(fresh, "income", "Professional tax u/s 16(iii)")?.copy).toBe("0")
    expect(value(fresh, "income", "Exempt allowance: 10(13A)")).toBeUndefined()
    expect(screen(fresh, "deductions").values.map((v) => v.label)).toEqual(["Section 80CCD(2)"])
  })

  it("asks for Form 10BA first when claiming 80GG", () => {
    const input = emptyTaxInput()
    input.salary.gross = r(8_00_000)
    input.hra.rentPaid = r(2_40_000)
    input.deductions.claim80GG = true
    const rent = buildItr1Guide(input, rules, { revising: true, regime: "old", today: "2026-12-02" })
    expect(screen(rent, "before").steps.some((step) => step.includes("Form 10BA"))).toBe(true)
    expect(value(rent, "deductions", "Section 80GG")?.note).toContain("10BA")
  })
})

describe("buildItr1Guide: who can use ITR-1", () => {
  it("rules ITR-1 out above ₹50 lakh of income", () => {
    const input = emptyTaxInput()
    input.salary.gross = r(60_00_000)
    const guide = buildItr1Guide(input, rules, { revising: false, today: "2026-12-02" })
    expect(guide.eligible).toBe(false)
    expect(guide.ineligibleReasons[0]).toContain("ITR-2")
  })

  it("lists the conditions to check", () => {
    const guide = buildItr1Guide(oldWins(), rules, { revising: false, today: "2026-12-02" })
    expect(guide.eligible).toBe(true)
    expect(guide.eligibilityChecklist.some((line) => line.includes("₹1,25,000"))).toBe(true)
  })
})
