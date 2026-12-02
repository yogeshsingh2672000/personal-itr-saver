import { describe, expect, it } from "vitest"

import { fromRupees as r } from "@/lib/money"
import { emptyTaxInput } from "@/lib/tax/input"
import { emptyVaultData, emptyYearData, type VaultData } from "@/lib/vault/data"

import { BackupFileError, buildBackupCsv, parseCsv, readBackupCsv } from "./csv"

function sample(): VaultData {
  const input = emptyTaxInput()
  input.ageGroup = "60to79"
  input.salary.gross = r(13_75_000) + 50 // 50 paise, to check paise survive
  input.salary.governmentEmployer = true
  input.hra = { received: r(2_40_000), rentPaid: r(3_00_000), city: "mumbai" }
  input.employerNps = r(48_000)
  input.deductions.dependentDisability = "severe"
  return {
    ...emptyVaultData(),
    settings: { hackerMode: true },
    years: {
      "fy2025-26": {
        ...emptyYearData(),
        input,
        step: "deductions",
        updatedAt: "2026-12-01T09:30:00.000Z",
        openedSuggestions: ["80ggc", "80dd"],
        guide: { done: ["start", "salary"], regime: "old", revising: false },
      },
    },
  }
}

const EXPORTED_AT = new Date("2026-12-02T10:00:00.000Z")

describe("buildBackupCsv", () => {
  it("writes a header, the format version, then one row per value", () => {
    const csv = buildBackupCsv(sample(), EXPORTED_AT)
    const lines = csv.replace(/^﻿/, "").split("\r\n")
    expect(lines[0]).toBe("tax_year,section,field,value")
    expect(lines[1]).toBe("all,backup,format_version,1")
    expect(lines).toContain("all,settings,hacker_mode,yes")
    expect(lines).toContain("fy2025-26,general,ageGroup,60to79")
    expect(lines).toContain("fy2025-26,salary,gross,1375000.50")
    expect(lines).toContain("fy2025-26,salary,governmentEmployer,yes")
    expect(lines).toContain("fy2025-26,hra,city,mumbai")
    expect(lines).toContain("fy2025-26,deductions,dependentDisability,severe")
    expect(lines).toContain("fy2025-26,savings_opened,80ggc,yes")
    expect(lines).toContain("fy2025-26,guide_done,salary,yes")
  })

  it("starts with a byte-order mark so Excel reads it as UTF-8", () => {
    expect(buildBackupCsv(sample(), EXPORTED_AT).startsWith("﻿")).toBe(true)
  })
})

describe("readBackupCsv", () => {
  it("reads back exactly what was exported", () => {
    const data = sample()
    const result = readBackupCsv(buildBackupCsv(data, EXPORTED_AT))
    expect(result.errors).toEqual([])
    expect(result.settings).toEqual({ hackerMode: true })
    expect(result.years["fy2025-26"]).toEqual(data.years["fy2025-26"])
  })

  it("accepts amounts the way Excel or a person might write them", () => {
    const csv = [
      "tax_year,section,field,value",
      "all,backup,format_version,1",
      'fy2025-26,salary,gross,"13,75,000"',
      "fy2025-26,salary,basicDa,600000",
      "fy2025-26,deductions,parentsSenior,TRUE",
      "fy2025-26,hra,city,Mumbai",
    ].join("\n")
    const result = readBackupCsv(csv)
    expect(result.errors).toEqual([])
    const input = result.years["fy2025-26"]!.input
    expect(input.salary.gross).toBe(r(13_75_000))
    expect(input.salary.basicDa).toBe(r(6_00_000))
    expect(input.deductions.parentsSenior).toBe(true)
    expect(input.hra.city).toBe("mumbai")
  })

  it("lists every row it couldn't use, with the line number and why", () => {
    const csv = [
      "tax_year,section,field,value",
      "all,backup,format_version,1",
      "fy2025-26,salary,gross,abc",
      "fy2025-26,salary,bonus,5000",
      "fy2019-20,salary,gross,5000",
      "fy2025-26,salary,lta,-500",
      "fy2025-26,hra,city,Paris",
      "fy2025-26,salary,basicDa,100,extra",
      "fy2025-26,salary,professionalTax,2500",
      "fy2025-26,salary,professionalTax,2400",
    ].join("\n")
    const result = readBackupCsv(csv)
    expect(result.errors.map((e) => e.line)).toEqual([3, 4, 5, 6, 7, 8, 10])
    expect(result.errors[0].reason).toContain("isn't an amount")
    expect(result.errors[1].reason).toContain("doesn't know this field")
    expect(result.errors[2].reason).toContain("isn't a tax year")
    expect(result.errors[3].reason).toContain("negative")
    expect(result.errors[4].reason).toContain("Use one of")
    expect(result.errors[5].reason).toContain("Expected 4 columns")
    expect(result.errors[6].reason).toContain("appears twice")
    // The good row still came in, and the first of the repeated values was kept.
    expect(result.imported).toBe(1)
    expect(result.years["fy2025-26"]!.input.salary.professionalTax).toBe(r(2_500))
  })

  it("fills fields missing from older backups with their empty values", () => {
    const csv = "tax_year,section,field,value\nall,backup,format_version,1\nfy2025-26,salary,gross,900000\n"
    const year = readBackupCsv(csv).years["fy2025-26"]!
    expect(year.input.salary.gross).toBe(r(9_00_000))
    expect(year.input.deductions.claim80GG).toBe(false)
  })

  it("refuses files that aren't backups, have no version, or come from a newer version", () => {
    expect(() => readBackupCsv("name,amount\nrent,5000")).toThrow(BackupFileError)
    expect(() => readBackupCsv("tax_year,section,field,value\nfy2025-26,salary,gross,1")).toThrow(/format_version/)
    expect(() => readBackupCsv("tax_year,section,field,value\nall,backup,format_version,7")).toThrow(/newer version/)
  })
})

describe("parseCsv", () => {
  it("handles quotes, doubled quotes, line breaks in quotes and Windows line endings", () => {
    const rows = parseCsv('a,"b, c","say ""hi"""\r\n"two\nlines",x,y\r\n')
    expect(rows).toEqual([
      { line: 1, cells: ["a", "b, c", 'say "hi"'] },
      { line: 2, cells: ["two\nlines", "x", "y"] },
    ])
  })
})
