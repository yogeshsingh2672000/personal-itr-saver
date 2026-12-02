import { z } from "zod"

/**
 * What the user enters for one tax year. Shared by the forms (browser), the vault
 * (browser) and the tax engine (server, which validates every request with this schema).
 * All amounts are integer paise.
 */

export const TAX_YEARS = ["fy2025-26"] as const
export type TaxYearId = (typeof TAX_YEARS)[number]

export const TAX_YEAR_LABELS: Record<TaxYearId, string> = {
  "fy2025-26": "FY 2025-26 (AY 2026-27)",
}

const MAX_PAISE = 1_000_00_00_000_00 // ₹1,000 crore: far above any salary, catches typos.

export const paise = z.number().int().min(0).max(MAX_PAISE)

export const AGE_GROUPS = ["below60", "60to79", "80plus"] as const
export type AgeGroup = (typeof AGE_GROUPS)[number]

// The rules for each year decide which of these count as metro for HRA.
export const RENT_CITIES = [
  "delhi",
  "mumbai",
  "kolkata",
  "chennai",
  "bengaluru",
  "hyderabad",
  "pune",
  "ahmedabad",
  "other",
] as const
export type RentCity = (typeof RENT_CITIES)[number]

export const TaxInputSchema = z.object({
  ageGroup: z.enum(AGE_GROUPS),
  salary: z.object({
    /** Gross salary: 17(1) salary + 17(2) perquisites + 17(3) profits in lieu of salary. */
    gross: paise,
    /** Basic + dearness allowance for the year. Drives the HRA and employer-NPS limits. */
    basicDa: paise,
    /** Central or State Government employer: changes the old-regime 80CCD(2) limit. */
    governmentEmployer: z.boolean(),
    /** Tax on employment, 16(iii). Old regime only. */
    professionalTax: paise,
    /** Leave travel concession exempt under 10(5). Old regime only. */
    lta: paise,
    /** Other allowances exempt only in the old regime. */
    otherExemptOldRegime: paise,
    /** Exempt in both regimes, like gratuity 10(10) or leave encashment 10(10AA). */
    exemptBothRegimes: paise,
  }),
  hra: z.object({
    received: paise,
    rentPaid: paise,
    city: z.enum(RENT_CITIES),
  }),
  /** Employer's contribution to your NPS account, 80CCD(2). */
  employerNps: paise,
  otherIncome: z.object({
    savingsInterest: paise,
    depositInterest: paise,
    dividends: paise,
    other: paise,
  }),
  houseProperty: z.object({
    /** Interest on a home loan for a house you live in, 24(b). Old regime only. */
    selfOccupiedInterest: paise,
  }),
  deductions: z.object({
    /** 80C + 80CCC + your own NPS under 80CCD(1), before the combined limit. */
    sec80C: paise,
    /** Extra own NPS contribution, 80CCD(1B). */
    sec80CCD1B: paise,
    /** Health insurance and check-ups for you, spouse and children, 80D. */
    healthSelf: paise,
    /** Health insurance and check-ups for parents, 80D. */
    healthParents: paise,
    parentsSenior: z.boolean(),
    /** Interest on an education loan, 80E. */
    sec80E: paise,
    /** Donations: the deduction amount you're eligible for under 80G. */
    sec80G: paise,
  }),
  taxesPaid: z.object({
    /** TDS by employers (Form 16 Part A). */
    tdsSalary: paise,
    /** Other TDS and TCS, like bank interest (Form 26AS). */
    tdsOther: paise,
    /** Advance tax and self-assessment tax already paid. */
    advanceTax: paise,
  }),
})

export type TaxInput = z.infer<typeof TaxInputSchema>

export function emptyTaxInput(): TaxInput {
  return {
    ageGroup: "below60",
    salary: {
      gross: 0,
      basicDa: 0,
      governmentEmployer: false,
      professionalTax: 0,
      lta: 0,
      otherExemptOldRegime: 0,
      exemptBothRegimes: 0,
    },
    hra: { received: 0, rentPaid: 0, city: "other" },
    employerNps: 0,
    otherIncome: { savingsInterest: 0, depositInterest: 0, dividends: 0, other: 0 },
    houseProperty: { selfOccupiedInterest: 0 },
    deductions: {
      sec80C: 0,
      sec80CCD1B: 0,
      healthSelf: 0,
      healthParents: 0,
      parentsSenior: false,
      sec80E: 0,
      sec80G: 0,
    },
    taxesPaid: { tdsSalary: 0, tdsOther: 0, advanceTax: 0 },
  }
}

export const ComputeRequestSchema = z.object({
  year: z.enum(TAX_YEARS),
  input: TaxInputSchema,
})

export type ComputeRequest = z.infer<typeof ComputeRequestSchema>
