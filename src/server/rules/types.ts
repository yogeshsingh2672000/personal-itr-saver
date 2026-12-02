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
    /** 80GG: rent paid with no HRA. Least of perMonth × 12, percentOfIncome% of income, rent above rentAbovePercent% of income. */
    sec80GG: Cited<{ perMonth: number; percentOfIncome: number; rentAbovePercent: number }>
    /** 80DD (dependant) and 80U (self): flat amounts for 40%+ and 80%+ disability. */
    sec80DD: Cited<{ disability: number; severe: number }>
    sec80U: Cited<{ disability: number; severe: number }>
    /** 80DDB: treatment of specified diseases. */
    sec80DDB: Cited<{ normal: number; senior: number }>
    /** 80EEA: extra home-loan interest for a first home. */
    sec80EEA: Cited<number>
    /** 80EEB: interest on an electric-vehicle loan. */
    sec80EEB: Cited<number>
    /** 24(b): pre-construction interest is spread over this many years. */
    preConstructionInstalments: Cited<number>
    /** 80D: preventive health check-ups, within the 80D limits. */
    healthCheckupMax: Cited<number>
  }
  /** Surcharge on dividend income is capped at this rate. */
  dividendSurchargeCapBps: Cited<number>
  /** Deadlines, late fees and ITR-1 limits for this year's return. Dates are ISO (YYYY-MM-DD), inclusive. */
  filing: Cited<FilingRules>
  /** Interest under 234B applies when tax still due after TDS is at least this. */
  advanceTaxThreshold: Cited<number>
}

export type FilingRules = {
  /** Last day for a return on time, section 139(1). */
  dueDate: string
  /** Last day for a belated return, section 139(4). Only the new regime is allowed. */
  belatedBy: string
  /** Last day for a revised return, section 139(5). */
  revisedBy: string
  /** Late fee for a belated return, section 234F. */
  lateFee: { incomeLimit: number; small: number; large: number }
  /** Fee for a revised return filed from this date on, section 234-I. */
  revisionFee: { from: string; incomeLimit: number; small: number; large: number }
  /** Days to e-verify after uploading. */
  verifyWithinDays: number
  /** ITR-1 is for total income up to this. */
  itr1IncomeLimit: number
  /** ITR-1 allows up to this many house properties. */
  itr1HouseProperties: number
  /** ITR-1 allows long-term gains on listed shares (112A) up to this. */
  itr1LtcgLimit: number
  /** ITR-1 allows agricultural income up to this. */
  itr1AgriculturalLimit: number
  /** The assessment year as the portal shows it, like "2026-27". */
  assessmentYear: string
}
