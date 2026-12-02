import { describe, expect, it } from "vitest"

import { fromRupees as r } from "@/lib/money"
import { emptyTaxInput, type TaxInput } from "@/lib/tax/input"
import { computeBothRegimes } from "@/server/engine/compute"
import { FY2025_26 as rules } from "@/server/rules/fy2025-26"

import { findSavings } from "./find"

type Overrides = { [K in keyof TaxInput]?: TaxInput[K] extends object ? Partial<TaxInput[K]> : TaxInput[K] }

function input(overrides: Overrides = {}): TaxInput {
  const base = emptyTaxInput()
  const merged = { ...base } as Record<string, unknown>
  for (const [key, value] of Object.entries(overrides)) {
    const current = base[key as keyof TaxInput]
    merged[key] = typeof current === "object" ? { ...current, ...(value as object) } : value
  }
  return merged as TaxInput
}

function find(i: TaxInput, hackerMode = false) {
  return findSavings(i, rules, computeBothRegimes(i, rules), hackerMode)
}

const byId = (list: ReturnType<typeof find>, id: string) => list.find((s) => s.id === id)

/** Old regime wins here: old ₹99,320 vs new ₹1,50,800. Taxable (old) ₹9,15,000. */
const OLD_WINS = input({
  salary: { gross: r(18_00_000), basicDa: r(7_20_000) },
  hra: { received: r(3_60_000), rentPaid: r(4_80_000), city: "delhi" },
  deductions: { sec80C: r(1_50_000), sec80CCD1B: r(50_000), healthSelf: r(25_000), healthParents: r(50_000), parentsSenior: true },
  houseProperty: { selfOccupiedInterest: r(2_00_000) },
})

describe("findSavings", () => {
  it("finds nothing when there's no income yet", () => {
    expect(find(emptyTaxInput())).toEqual([])
  })

  it("measures savings in the old regime even when the new regime stays cheaper", () => {
    // ₹8 lakh salary: the new regime's tax is zero, so nothing saves money overall.
    // Old regime: ₹65,000 with no 80C, ₹33,800 with the full ₹1.5 lakh.
    const room = byId(find(input({ salary: { gross: r(8_00_000) } })), "80c-room")!
    expect(room.kind).toBe("found")
    expect(room.savingUpTo).toBe(0)
    expect(room.oldRegimeUpTo).toBe(r(31_200))
    expect(room.title).toBe("₹1.5 lakh of 80C room left")
  })

  it("measures what a claim saves now and at most, in the cheaper regime", () => {
    // Spouse is 60+, so the family 80D limit is ₹50,000 and ₹25,000 is unused.
    // Without 80D the old tax is ₹1,04,520; with ₹25,000 it's ₹99,320; with ₹50,000 it's ₹94,120.
    const health = byId(find({ ...OLD_WINS, deductions: { ...OLD_WINS.deductions, spouseSenior: true } }), "80d-family")!
    expect(health.kind).toBe("found")
    expect(health.claimed).toBe(true)
    expect(health.savingNow).toBe(r(5_200))
    expect(health.savingUpTo).toBe(r(10_400))
  })

  it("hides a suggestion once its limit is used up", () => {
    expect(byId(find(OLD_WINS), "80c-room")).toBeUndefined()
    expect(byId(find(OLD_WINS), "80d-family")).toBeUndefined()
  })

  it("offers 80GG to someone who paid rent with no HRA", () => {
    // Old regime: ₹33,800 without 80GG, ₹21,320 with ₹60,000 of 80GG.
    const rent = byId(
      find(input({ salary: { gross: r(8_00_000) }, hra: { rentPaid: r(2_40_000) }, deductions: { sec80C: r(1_50_000) } })),
      "80gg",
    )!
    expect(rent.kind).toBe("found")
    expect(rent.claimed).toBe(false)
    expect(rent.oldRegimeUpTo).toBe(r(12_480))
    expect(rent.fields.map((field) => field.path)).toEqual(["hra.rentPaid", "deductions.claim80GG"])
  })

  it("doesn't offer 80GG to someone who gets HRA", () => {
    expect(byId(find(OLD_WINS), "80gg")).toBeUndefined()
  })

  it("points out 80EEA when home-loan interest is above ₹2 lakh", () => {
    const list = find({ ...OLD_WINS, houseProperty: { ...OLD_WINS.houseProperty, selfOccupiedInterest: r(3_00_000) } })
    const firstHome = byId(list, "80eea")!
    expect(firstHome.kind).toBe("found")
    // ₹1 lakh more at the old regime's 20% rate, plus 4% cess.
    expect(firstHome.savingUpTo).toBe(r(20_800))
  })

  it("asks about rent paid to parents when there's HRA but no rent", () => {
    const list = find(input({ salary: { gross: r(12_00_000), basicDa: r(5_00_000) }, hra: { received: r(2_00_000) } }))
    const parents = byId(list, "rent-to-parents")!
    expect(parents.kind).toBe("info")
    expect(parents.risk).toBe("amber")
    expect(parents.step).toBe("rent")
    expect(parents.needsWarning).toBe(false)
  })

  it("shows the amber warning in normal mode only", () => {
    const salaryOnly = input({ salary: { gross: r(12_00_000) } })
    expect(byId(find(salaryOnly), "80ggc")!.needsWarning).toBe(true)
    expect(byId(find(salaryOnly, true), "80ggc")!.needsWarning).toBe(false)
    expect(byId(find(salaryOnly), "80eeb")!.needsWarning).toBe(false)
  })

  it("puts green before amber in normal mode, and ranks by rupees only in hacker mode", () => {
    // ₹30 lakh salary in the old regime: the political donation (₹2 lakh, amber) saves far more
    // than the electric-vehicle loan interest (₹20,000, green).
    const i = { ...OLD_WINS, salary: { ...OLD_WINS.salary, gross: r(30_00_000) }, deductions: { ...OLD_WINS.deductions, sec80GGC: r(2_00_000), sec80EEB: r(20_000) } }
    const normal = find(i).filter((s) => s.kind === "found").map((s) => s.id)
    const hacker = find(i, true).filter((s) => s.kind === "found").map((s) => s.id)
    expect(normal.indexOf("80eeb")).toBeLessThan(normal.indexOf("80ggc"))
    expect(hacker.indexOf("80ggc")).toBeLessThan(hacker.indexOf("80eeb"))
  })

  it("lists found savings first, then questions, then things worth knowing", () => {
    const kinds = find(input({ salary: { gross: r(9_00_000) }, deductions: { sec80C: r(50_000) } })).map((s) => s.kind)
    const order = { found: 0, check: 1, info: 2 }
    expect([...kinds].sort((a, b) => order[a] - order[b])).toEqual(kinds)
  })

  it("never claims anything by itself", () => {
    const before = input({ salary: { gross: r(9_00_000) } })
    const copy = structuredClone(before)
    find(before)
    expect(before).toEqual(copy)
  })
})
