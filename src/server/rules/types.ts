import "server-only"

import type { AgeGroup, RentCity, TaxYearId } from "@/lib/tax/input"

/** Every rule value carries where it comes from and whether that has been checked. */
export type Cited<T> = {
  value: T
  /** Act and section, Finance Act, or CBDT notification. */
  source: string
  /** True once checked against an official source. */
  verified: boolean
}

/** Income up to `upTo` paise (null: no upper limit) is taxed at `rateBps` basis points. */
export type Slab = { upTo: number | null; rateBps: number }

/** Surcharge at `rateBps` when total income is above `above` paise. */
export type SurchargeBand = { above: number; rateBps: number }

export type Rebate87A = {
  /** Full rebate when total income is at or below this. */
  incomeLimit: number
  maxRebate: number
  /** New-regime rule: just above the limit, tax can't exceed the income above the limit. */
  marginalRelief: boolean
}

export type YearRules = {
  year: TaxYearId
  act: string
  cessBps: Cited<number>
  newRegime: {
    slabs: Cited<Slab[]>
    standardDeduction: Cited<number>
    rebate87A: Cited<Rebate87A>
    /** Employer NPS, 80CCD(2): cap as a percentage of basic + DA. */
    employerNpsPercent: Cited<number>
    surcharge: Cited<SurchargeBand[]>
  }
  oldRegime: {
    slabs: Cited<Record<AgeGroup, Slab[]>>
    standardDeduction: Cited<number>
    rebate87A: Cited<Rebate87A>
    professionalTaxMax: Cited<number>
    /** Combined limit for 80C + 80CCC + 80CCD(1). */
    sec80CLimit: Cited<number>
    sec80CCD1BLimit: Cited<number>
    employerNpsPercent: Cited<{ government: number; other: number }>
    sec80D: Cited<{ self: number; selfSenior: number; parents: number; parentsSenior: number }>
    sec80TTA: Cited<number>
    sec80TTB: Cited<number>
    selfOccupiedInterestMax: Cited<number>
    hra: Cited<{
      metroCities: RentCity[]
      metroPercent: number
      otherPercent: number
      /** Rent counts only above this percentage of basic + DA. */
      rentAbovePercent: number
    }>
    surcharge: Cited<SurchargeBand[]>
  }
  /** Interest under 234B applies when tax still due after TDS is at least this. */
  advanceTaxThreshold: Cited<number>
}
