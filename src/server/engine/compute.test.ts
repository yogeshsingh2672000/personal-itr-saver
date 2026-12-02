import { describe, expect, it } from "vitest"

import { fromRupees as r } from "@/lib/money"
import { emptyTaxInput, type TaxInput } from "@/lib/tax/input"
import { FY2025_26 as rules } from "@/server/rules/fy2025-26"

import {
  computeBothRegimes,
  computeNewRegime,
  computeOldRegime,
  hraExemption,
  roundToTenRupees,
  slabTax,
} from "./compute"

type Overrides = {
  [K in keyof TaxInput]?: TaxInput[K] extends object ? Partial<TaxInput[K]> : TaxInput[K]
}

function input(overrides: Overrides = {}): TaxInput {
  const base = emptyTaxInput()
  const merged = { ...base } as Record<string, unknown>
  for (const [key, value] of Object.entries(overrides)) {
    const current = base[key as keyof TaxInput]
    merged[key] = typeof current === "object" ? { ...current, ...(value as object) } : value
  }
  return merged as TaxInput
}

const salary = (gross: number, extra: Partial<TaxInput["salary"]> = {}) => ({ gross: r(gross), ...extra })

describe("roundToTenRupees (sections 288A, 288B)", () => {
  it("rounds a last digit of 5 or more up, and less than 5 down", () => {
    expect(roundToTenRupees(r(2_52_844))).toBe(r(2_52_840))
    expect(roundToTenRupees(r(2_52_845))).toBe(r(2_52_850))
  })

  it("drops paise before rounding", () => {
    expect(roundToTenRupees(25_284_499)).toBe(r(2_52_840))
  })

  it("keeps the sign for refunds", () => {
    expect(roundToTenRupees(-r(2_52_845))).toBe(-r(2_52_850))
  })
})

describe("slabTax", () => {
  it("works through the new-regime slabs", () => {
    expect(slabTax(r(24_00_000), rules.newRegime.slabs.value)).toBe(r(3_00_000))
    expect(slabTax(r(12_00_000), rules.newRegime.slabs.value)).toBe(r(60_000))
  })
})

describe("new regime", () => {
  it("charges nothing up to ₹12 lakh of taxable income (salary ₹12.75 lakh)", () => {
    const result = computeNewRegime(input({ salary: salary(12_75_000) }), rules)
    expect(result.taxableIncome).toBe(r(12_00_000))
    expect(result.slabTax).toBe(r(60_000))
    expect(result.rebate).toBe(r(60_000))
    expect(result.totalTax).toBe(0)
  })

  it("caps tax at the income above ₹12 lakh (87A marginal relief)", () => {
    const result = computeNewRegime(input({ salary: salary(12_85_000) }), rules)
    expect(result.taxableIncome).toBe(r(12_10_000))
    expect(result.slabTax).toBe(r(61_500))
    expect(result.rebate).toBe(r(51_500))
    expect(result.cess).toBe(r(400))
    expect(result.totalTax).toBe(r(10_400))
  })

  it("still gives marginal relief at ₹12.70 lakh, but not at ₹12.71 lakh", () => {
    const at1270 = computeNewRegime(input({ salary: salary(13_45_000) }), rules)
    expect(at1270.taxableIncome).toBe(r(12_70_000))
    expect(at1270.rebate).toBe(r(500))
    expect(at1270.totalTax).toBe(r(72_800))

    const at1271 = computeNewRegime(input({ salary: salary(13_46_000) }), rules)
    expect(at1271.rebate).toBe(0)
    expect(at1271.totalTax).toBe(r(73_480))
  })

  it("taxes ₹13 lakh normally", () => {
    const result = computeNewRegime(input({ salary: salary(13_75_000) }), rules)
    expect(result.slabTax).toBe(r(75_000))
    expect(result.rebate).toBe(0)
    expect(result.totalTax).toBe(r(78_000))
  })

  it("applies surcharge marginal relief just above ₹50 lakh", () => {
    const result = computeNewRegime(input({ salary: salary(50_85_000) }), rules)
    expect(result.taxableIncome).toBe(r(50_10_000))
    expect(result.slabTax).toBe(r(10_83_000))
    expect(result.surcharge).toBe(r(7_000))
    expect(result.cess).toBe(r(43_600))
    expect(result.totalTax).toBe(r(11_33_600))
  })

  it("ignores old-regime-only items", () => {
    const result = computeNewRegime(
      input({
        salary: salary(15_00_000, { basicDa: r(6_00_000), professionalTax: r(2_500), lta: r(30_000) }),
        hra: { received: r(3_00_000), rentPaid: r(3_60_000), city: "mumbai" },
        deductions: { sec80C: r(1_50_000), healthSelf: r(25_000) },
        houseProperty: { selfOccupiedInterest: r(2_00_000) },
      }),
      rules,
    )
    expect(result.taxableIncome).toBe(r(14_25_000))
  })

  it("allows employer NPS up to 14% of basic + DA", () => {
    const result = computeNewRegime(
      input({ salary: salary(20_00_000, { basicDa: r(6_00_000) }), employerNps: r(1_00_000) }),
      rules,
    )
    expect(result.totalDeductions).toBe(r(84_000))
  })

  it("shows a refund when TDS is more than the tax", () => {
    const result = computeNewRegime(
      input({ salary: salary(10_00_000), taxesPaid: { tdsSalary: r(20_000) } }),
      rules,
    )
    expect(result.totalTax).toBe(0)
    expect(result.balance).toBe(-r(20_000))
  })
})

describe("old regime", () => {
  it("applies standard deduction, 80C and 80D", () => {
    const result = computeOldRegime(
      input({ salary: salary(10_50_000), deductions: { sec80C: r(2_00_000), healthSelf: r(30_000) } }),
      rules,
    )
    expect(result.grossTotalIncome).toBe(r(10_00_000))
    expect(result.totalDeductions).toBe(r(1_75_000))
    expect(result.taxableIncome).toBe(r(8_25_000))
    expect(result.slabTax).toBe(r(77_500))
    expect(result.totalTax).toBe(r(80_600))
  })

  it("gives senior citizens a ₹3 lakh basic exemption and the 87A rebate", () => {
    const result = computeOldRegime(input({ ageGroup: "60to79", salary: salary(5_50_000) }), rules)
    expect(result.taxableIncome).toBe(r(5_00_000))
    expect(result.slabTax).toBe(r(10_000))
    expect(result.totalTax).toBe(0)
  })

  it("caps employer NPS at 10% for private employers and 14% for government", () => {
    const base = { employerNps: r(1_00_000) }
    const privateJob = computeOldRegime(input({ ...base, salary: salary(20_00_000, { basicDa: r(6_00_000) }) }), rules)
    const govtJob = computeOldRegime(
      input({ ...base, salary: salary(20_00_000, { basicDa: r(6_00_000), governmentEmployer: true }) }),
      rules,
    )
    expect(privateJob.totalDeductions).toBe(r(60_000))
    expect(govtJob.totalDeductions).toBe(r(84_000))
  })

  it("caps home loan interest at ₹2 lakh and professional tax at ₹2,500", () => {
    const result = computeOldRegime(
      input({
        salary: salary(12_00_000, { professionalTax: r(3_000) }),
        houseProperty: { selfOccupiedInterest: r(3_00_000) },
      }),
      rules,
    )
    expect(result.grossTotalIncome).toBe(r(12_00_000 - 50_000 - 2_500 - 2_00_000))
  })

  it("uses 80TTA below 60 and 80TTB for seniors", () => {
    const interest = { savingsInterest: r(15_000), depositInterest: r(40_000) }
    const young = computeOldRegime(input({ salary: salary(8_00_000), otherIncome: interest }), rules)
    const senior = computeOldRegime(input({ ageGroup: "60to79", salary: salary(8_00_000), otherIncome: interest }), rules)
    expect(young.totalDeductions).toBe(r(10_000))
    expect(senior.totalDeductions).toBe(r(50_000))
  })

  it("never lets deductions push income below zero (section 80A)", () => {
    const result = computeOldRegime(input({ salary: salary(1_00_000), deductions: { sec80C: r(1_50_000) } }), rules)
    expect(result.grossTotalIncome).toBe(r(50_000))
    expect(result.totalDeductions).toBe(r(50_000))
    expect(result.taxableIncome).toBe(0)
  })
})

describe("hraExemption", () => {
  const hraInput = (city: TaxInput["hra"]["city"]) =>
    input({
      salary: salary(12_00_000, { basicDa: r(6_00_000) }),
      hra: { received: r(3_00_000), rentPaid: r(3_60_000), city },
    })

  it("uses 50% of basic + DA in the 4 metros", () => {
    expect(hraExemption(hraInput("mumbai"), rules)).toBe(r(3_00_000))
  })

  it("uses 40% elsewhere, including Bengaluru for FY 2025-26", () => {
    expect(hraExemption(hraInput("other"), rules)).toBe(r(2_40_000))
    expect(hraExemption(hraInput("bengaluru"), rules)).toBe(r(2_40_000))
  })

  it("is zero when rent is no more than 10% of basic + DA", () => {
    const low = input({
      salary: salary(12_00_000, { basicDa: r(6_00_000) }),
      hra: { received: r(3_00_000), rentPaid: r(50_000), city: "delhi" },
    })
    expect(hraExemption(low, rules)).toBe(0)
  })
})

describe("computeBothRegimes", () => {
  it("recommends the new regime on a tie", () => {
    // Old: ₹5 lakh taxable, fully rebated. New: ₹4.75 lakh taxable, fully rebated.
    const result = computeBothRegimes(input({ salary: salary(5_50_000) }), rules)
    expect(result.old.totalTax).toBe(0)
    expect(result.new.totalTax).toBe(0)
    expect(result.recommended).toBe("new")
    expect(result.saving).toBe(0)
  })

  it("recommends the old regime when deductions are large enough", () => {
    const result = computeBothRegimes(
      input({
        salary: salary(18_00_000, { basicDa: r(7_20_000) }),
        hra: { received: r(3_60_000), rentPaid: r(4_80_000), city: "delhi" },
        deductions: { sec80C: r(1_50_000), sec80CCD1B: r(50_000), healthSelf: r(25_000), healthParents: r(50_000), parentsSenior: true },
        houseProperty: { selfOccupiedInterest: r(2_00_000) },
      }),
      rules,
    )
    expect(result.recommended).toBe("old")
    expect(result.saving).toBe(result.new.totalTax - result.old.totalTax)
    expect(result.notes.some((n) => n.includes("due date"))).toBe(true)
  })
})

describe("plain-English notes", () => {
  const note = (result: { lines: { key: string; note?: string }[] }, key: string) =>
    result.lines.find((line) => line.key === key)?.note

  it("explains the rebate, using the year's limit", () => {
    // ₹12.75 lakh salary: ₹12 lakh taxable, so the whole tax is cancelled.
    const full = computeNewRegime(input({ salary: salary(12_75_000) }), rules)
    expect(note(full, "rebate")).toBe("Tax is cancelled when taxable income is ₹12 lakh or less.")

    // ₹12.85 lakh salary: just over the limit, so only marginal relief.
    const marginal = computeNewRegime(input({ salary: salary(12_85_000) }), rules)
    expect(note(marginal, "rebate")).toBe("Cut so your tax is no more than your income above ₹12 lakh.")
  })

  it("explains cess and surcharge with the rule values", () => {
    const result = computeNewRegime(input({ salary: salary(50_85_000) }), rules)
    expect(note(result, "cess")).toBe("An extra 4% on your tax.")
    expect(note(result, "surcharge")).toBe("An extra charge because income is above ₹50 lakh.")
  })

  it("gives every income, exemption and deduction line a note", () => {
    const result = computeOldRegime(
      input({
        salary: salary(15_00_000, { basicDa: r(6_00_000), lta: r(30_000), professionalTax: r(2_500) }),
        hra: { received: r(2_40_000), rentPaid: r(3_00_000), city: "mumbai" },
        houseProperty: { selfOccupiedInterest: r(1_00_000) },
        otherIncome: { savingsInterest: r(5_000) },
      }),
      rules,
    )
    const unexplained = result.lines.filter((line) => !line.note && !line.key.startsWith("ded-") && !["salaryIncome", "paid", "balance"].includes(line.key))
    expect(unexplained.map((line) => line.key)).toEqual([])
    expect(note(result, "homeLoan")).toBe("Interest only, up to ₹2 lakh.")
  })
})
