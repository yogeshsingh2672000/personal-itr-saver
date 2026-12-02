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

describe("more old-regime deductions", () => {
  const ded = (result: { lines: { key: string; amount: number }[] }, key: string) =>
    Math.abs(result.lines.find((line) => line.key === `ded-${key}`)?.amount ?? 0)

  describe("80GG, rent with no HRA", () => {
    it("is capped at ₹5,000 a month", () => {
      // GTI 7,50,000; after 80C 6,00,000. Least of 60,000 / 1,50,000 / (2,40,000 - 60,000).
      const result = computeOldRegime(
        input({
          salary: salary(8_00_000),
          hra: { rentPaid: r(2_40_000) },
          deductions: { sec80C: r(1_50_000), claim80GG: true },
        }),
        rules,
      )
      expect(ded(result, "80GG")).toBe(r(60_000))
      expect(result.taxableIncome).toBe(r(5_40_000))
      // 12,500 + 20% of 40,000 = 20,500, plus 4% cess.
      expect(result.totalTax).toBe(r(21_320))
    })

    it("is capped at 25% of income", () => {
      const result = computeOldRegime(
        input({ salary: salary(2_50_000), hra: { rentPaid: r(1_20_000) }, deductions: { claim80GG: true } }),
        rules,
      )
      expect(ded(result, "80GG")).toBe(r(50_000))
    })

    it("counts only rent above 10% of income", () => {
      const result = computeOldRegime(
        input({
          salary: salary(8_00_000),
          hra: { rentPaid: r(1_00_000) },
          deductions: { sec80C: r(1_50_000), claim80GG: true },
        }),
        rules,
      )
      expect(ded(result, "80GG")).toBe(r(40_000))
    })

    it("needs the conditions confirmed, and no HRA at all", () => {
      const notConfirmed = computeOldRegime(input({ salary: salary(8_00_000), hra: { rentPaid: r(2_40_000) } }), rules)
      expect(ded(notConfirmed, "80GG")).toBe(0)

      const gotHra = computeOldRegime(
        input({ salary: salary(8_00_000), hra: { received: r(1_000), rentPaid: r(2_40_000) }, deductions: { claim80GG: true } }),
        rules,
      )
      expect(ded(gotHra, "80GG")).toBe(0)
    })

    it("is old-regime only", () => {
      const result = computeNewRegime(
        input({ salary: salary(8_00_000), hra: { rentPaid: r(2_40_000) }, deductions: { claim80GG: true } }),
        rules,
      )
      expect(result.lines.some((line) => line.key === "ded-80GG")).toBe(false)
    })
  })

  it("gives flat amounts for disability (80DD, 80U)", () => {
    const result = computeOldRegime(
      input({ salary: salary(15_00_000), deductions: { dependentDisability: "severe", selfDisability: "disability" } }),
      rules,
    )
    expect(ded(result, "80DD")).toBe(r(1_25_000))
    expect(ded(result, "80U")).toBe(r(75_000))
  })

  it("caps serious-illness treatment by the patient's age (80DDB)", () => {
    const senior = computeOldRegime(input({ salary: salary(15_00_000), deductions: { sec80DDB: r(1_20_000), sec80DDBSenior: true } }), rules)
    expect(ded(senior, "80DDB")).toBe(r(1_00_000))
    const younger = computeOldRegime(input({ salary: salary(15_00_000), deductions: { sec80DDB: r(1_20_000) } }), rules)
    expect(ded(younger, "80DDB")).toBe(r(40_000))
  })

  describe("home loan interest", () => {
    it("moves interest above ₹2 lakh to 80EEA for a qualifying first home", () => {
      const three = computeOldRegime(
        input({ salary: salary(20_00_000), houseProperty: { selfOccupiedInterest: r(3_00_000), firstHomeLoan80EEA: true } }),
        rules,
      )
      expect(-(three.lines.find((line) => line.key === "homeLoan")?.amount ?? 0)).toBe(r(2_00_000))
      expect(ded(three, "80EEA")).toBe(r(1_00_000))

      const four = computeOldRegime(
        input({ salary: salary(20_00_000), houseProperty: { selfOccupiedInterest: r(4_00_000), firstHomeLoan80EEA: true } }),
        rules,
      )
      expect(ded(four, "80EEA")).toBe(r(1_50_000))

      const notEligible = computeOldRegime(input({ salary: salary(20_00_000), houseProperty: { selfOccupiedInterest: r(4_00_000) } }), rules)
      expect(ded(notEligible, "80EEA")).toBe(0)
    })

    it("adds one fifth of pre-construction interest, within the same ₹2 lakh cap", () => {
      // 1/5 of 2,50,000 = 50,000. 1,80,000 + 50,000 = 2,30,000, capped at 2,00,000.
      // 80EEA takes only this year's interest left over: 30,000.
      const result = computeOldRegime(
        input({
          salary: salary(20_00_000),
          houseProperty: { selfOccupiedInterest: r(1_80_000), preConstructionInterest: r(2_50_000), firstHomeLoan80EEA: true },
        }),
        rules,
      )
      expect(-(result.lines.find((line) => line.key === "homeLoan")?.amount ?? 0)).toBe(r(2_00_000))
      expect(ded(result, "80EEA")).toBe(r(30_000))

      const small = computeOldRegime(
        input({ salary: salary(20_00_000), houseProperty: { selfOccupiedInterest: r(1_00_000), preConstructionInterest: r(2_50_000) } }),
        rules,
      )
      expect(-(small.lines.find((line) => line.key === "homeLoan")?.amount ?? 0)).toBe(r(1_50_000))
    })
  })

  it("caps electric-vehicle loan interest (80EEB) and allows political donations in full (80GGC)", () => {
    const result = computeOldRegime(
      input({ salary: salary(20_00_000), deductions: { sec80EEB: r(2_00_000), sec80GGC: r(30_000) } }),
      rules,
    )
    expect(ded(result, "80EEB")).toBe(r(1_50_000))
    expect(ded(result, "80GGC")).toBe(r(30_000))
  })

  it("raises the family health-insurance limit when the spouse is 60 or older", () => {
    const withSenior = computeOldRegime(input({ salary: salary(15_00_000), deductions: { healthSelf: r(40_000), spouseSenior: true } }), rules)
    expect(ded(withSenior, "80D")).toBe(r(40_000))
    const without = computeOldRegime(input({ salary: salary(15_00_000), deductions: { healthSelf: r(40_000) } }), rules)
    expect(ded(without, "80D")).toBe(r(25_000))
  })
})

describe("surcharge on dividends", () => {
  it("charges dividends at most 15% when the income band's rate is higher", () => {
    // New regime: taxable 3,49,25,000 (salary 3 crore - 75,000 + dividends 50 lakh). Band: 25%.
    // Slab tax 1,00,57,500. Tax from dividends: 30% of 50 lakh = 15,00,000.
    // Surcharge: 25% of 85,57,500 + 15% of 15,00,000 = 21,39,375 + 2,25,000.
    const result = computeNewRegime(
      input({ salary: salary(3_00_00_000), otherIncome: { dividends: r(50_00_000) } }),
      rules,
    )
    expect(result.slabTax).toBe(r(1_00_57_500))
    expect(result.surcharge).toBe(r(23_64_375))
    expect(result.cess).toBe(r(4_96_875))
    expect(result.totalTax).toBe(r(1_29_18_750))
    expect(result.lines.find((line) => line.key === "surcharge")?.note).toContain("On dividends it's at most 15%")
  })

  it("charges 15% on everything when only the dividends push income over ₹2 crore", () => {
    // Taxable 2,29,25,000, of which 1,79,25,000 is not dividends: below ₹2 crore.
    const result = computeNewRegime(input({ salary: salary(1_80_00_000), otherIncome: { dividends: r(50_00_000) } }), rules)
    expect(result.slabTax).toBe(r(64_57_500))
    expect(result.surcharge).toBe(r(9_68_625))
  })

  it("changes nothing when the band's rate is 15% or less", () => {
    const withDividends = computeNewRegime(input({ salary: salary(1_50_00_000), otherIncome: { dividends: r(10_00_000) } }), rules)
    expect(withDividends.surcharge).toBe(Math.round(withDividends.slabTax * 0.15))
  })
})

describe("advance-tax interest note", () => {
  it("warns when tax not cut at source reaches ₹10,000", () => {
    const result = computeBothRegimes(input({ salary: salary(20_00_000) }), rules)
    expect(result.notes.some((n) => n.includes("234B"))).toBe(true)
  })

  it("doesn't warn resident seniors, who don't pay advance tax without business income", () => {
    const result = computeBothRegimes(input({ ageGroup: "60to79", salary: salary(20_00_000) }), rules)
    expect(result.notes.some((n) => n.includes("234B"))).toBe(false)
  })

  it("doesn't warn when TDS covers all but a little", () => {
    const result = computeBothRegimes(input({ salary: salary(20_00_000), taxesPaid: { tdsSalary: r(1_90_000) } }), rules)
    expect(result.notes.some((n) => n.includes("234B"))).toBe(false)
  })
})
