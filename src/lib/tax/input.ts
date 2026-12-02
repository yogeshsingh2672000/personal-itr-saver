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

/** 80DD and 80U: "disability" is 40% or more, "severe" is 80% or more. */
export const DISABILITY_LEVELS = ["none", "disability", "severe"] as const
export type DisabilityLevel = (typeof DISABILITY_LEVELS)[number]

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
    /** Total interest paid before construction finished. Claimed in five equal parts, 24(b). */
    preConstructionInterest: paise,
    /** The loan qualifies for 80EEA (first home, sanctioned FY 2019-20 to FY 2021-22). */
    firstHomeLoan80EEA: z.boolean(),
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
    /** Your spouse is 60 or older: raises the 80D limit for you and your family. */
    spouseSenior: z.boolean(),
    /** Interest on an education loan, 80E. */
    sec80E: paise,
    /** Donations: the deduction amount you're eligible for under 80G. */
    sec80G: paise,
    /** You meet the 80GG conditions (rent paid with no HRA). The rent itself is hra.rentPaid. */
    claim80GG: z.boolean(),
    /** Contributions to registered political parties, 80GGC. Not in cash. */
    sec80GGC: paise,
    /** Interest on a loan for an electric vehicle, 80EEB. */
    sec80EEB: paise,
    /** A dependant with a disability, 80DD. */
    dependentDisability: z.enum(DISABILITY_LEVELS),
    /** Your own disability, 80U. */
    selfDisability: z.enum(DISABILITY_LEVELS),
    /** Treatment of a specified disease, net of insurance payouts, 80DDB. */
    sec80DDB: paise,
    /** The patient for 80DDB is 60 or older. */
    sec80DDBSenior: z.boolean(),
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
    houseProperty: { selfOccupiedInterest: 0, preConstructionInterest: 0, firstHomeLoan80EEA: false },
    deductions: {
      sec80C: 0,
      sec80CCD1B: 0,
      healthSelf: 0,
      healthParents: 0,
      parentsSenior: false,
      spouseSenior: false,
      sec80E: 0,
      sec80G: 0,
      claim80GG: false,
      sec80GGC: 0,
      sec80EEB: 0,
      dependentDisability: "none",
      selfDisability: "none",
      sec80DDB: 0,
      sec80DDBSenior: false,
    },
    taxesPaid: { tdsSalary: 0, tdsOther: 0, advanceTax: 0 },
  }
}

export const ComputeRequestSchema = z.object({
  year: z.enum(TAX_YEARS),
  input: TaxInputSchema,
  /** Hacker mode ranks savings by rupees only and drops the warning on amber ones. */
  hackerMode: z.boolean().default(false),
})

export type ComputeRequest = z.infer<typeof ComputeRequestSchema>
