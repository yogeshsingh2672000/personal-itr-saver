import { describe, expect, it } from "vitest"

import { emptyTaxInput } from "@/lib/tax/input"

import { emptyVaultData, parseVaultData, VAULT_SCHEMA_VERSION, VaultDataError, withDefaults } from "./data"

/** A vault exactly as version 1 of the app saved it. */
const V1_VAULT = {
  schemaVersion: 1,
  years: {
    "fy2025-26": {
      step: "deductions",
      updatedAt: "2026-11-30T10:00:00.000Z",
      input: {
        ageGroup: "below60",
        salary: {
          gross: 13_75_000_00,
          basicDa: 6_00_000_00,
          governmentEmployer: false,
          professionalTax: 2_500_00,
          lta: 0,
          otherExemptOldRegime: 0,
          exemptBothRegimes: 0,
        },
        hra: { received: 2_40_000_00, rentPaid: 3_00_000_00, city: "mumbai" },
        employerNps: 0,
        otherIncome: { savingsInterest: 12_000_00, depositInterest: 0, dividends: 0, other: 0 },
        houseProperty: { selfOccupiedInterest: 0 },
        deductions: { sec80C: 1_50_000_00, sec80CCD1B: 0, healthSelf: 25_000_00, healthParents: 0, parentsSenior: false, sec80E: 0, sec80G: 0 },
        taxesPaid: { tdsSalary: 80_000_00, tdsOther: 0, advanceTax: 0 },
      },
    },
  },
}

describe("parseVaultData", () => {
  it("reads the current version", () => {
    const data = emptyVaultData()
    expect(parseVaultData(JSON.stringify(data))).toEqual(data)
  })

  it("migrates version 1 without losing anything the user entered", () => {
    const data = parseVaultData(JSON.stringify(V1_VAULT))
    expect(data.schemaVersion).toBe(VAULT_SCHEMA_VERSION)
    expect(data.settings).toEqual({ hackerMode: false })

    const year = data.years["fy2025-26"]!
    expect(year.step).toBe("deductions")
    expect(year.updatedAt).toBe("2026-11-30T10:00:00.000Z")
    expect(year.input.salary.gross).toBe(13_75_000_00)
    expect(year.input.hra.city).toBe("mumbai")
    expect(year.input.deductions.sec80C).toBe(1_50_000_00)

    // New fields arrive with their empty values.
    expect(year.input.deductions.claim80GG).toBe(false)
    expect(year.input.deductions.dependentDisability).toBe("none")
    expect(year.input.houseProperty.preConstructionInterest).toBe(0)
    expect(year.openedSuggestions).toEqual([])
    expect(year.guide).toEqual({ done: [], revising: false })
  })

  it("refuses data from a newer version instead of guessing", () => {
    expect(() => parseVaultData(JSON.stringify({ ...emptyVaultData(), schemaVersion: 99 }))).toThrow(/newer version/)
  })

  it("rejects data that isn't a vault", () => {
    expect(() => parseVaultData("not json")).toThrow(VaultDataError)
    expect(() => parseVaultData(JSON.stringify({ schemaVersion: 2, years: "x" }))).toThrow(VaultDataError)
  })
})

describe("withDefaults", () => {
  it("fills gaps but keeps existing values, including zero and false", () => {
    const defaults = emptyTaxInput()
    const merged = withDefaults(defaults, { ageGroup: "80plus", salary: { gross: 0, governmentEmployer: true } })
    expect(merged.ageGroup).toBe("80plus")
    expect(merged.salary.governmentEmployer).toBe(true)
    expect(merged.salary.basicDa).toBe(0)
    expect(merged.deductions.selfDisability).toBe("none")
  })
})
