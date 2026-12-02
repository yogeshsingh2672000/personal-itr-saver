import "server-only"

import { formatINRShort } from "@/lib/money"
import type { DisabilityLevel, TaxInput } from "@/lib/tax/input"
import type { BreakdownLine, ComputeResult, RegimeResult } from "@/lib/tax/result"
import type { Rebate87A, Slab, SurchargeBand, YearRules } from "@/server/rules/types"

// Everything here works in integer paise. See src/lib/money.ts.

const ONE_RUPEE = 100

/** Plain-English notes shown under each line of the breakdown, so nobody needs to know the law. */
const PLAIN = {
  gross: "Your total pay before anything is taken off.",
  hra: "The part of your rent allowance that isn't taxed.",
  lta: "Travel allowance you claimed tax-free.",
  otherExempt: "Allowances the law makes tax-free.",
  standardDeduction: "A flat amount every salaried person gets. No proof needed.",
  professionalTax: "The state tax on jobs, cut from your salary.",
  otherSources: "Interest, dividends and other income.",
  gti: "All your income after the tax-free parts, before deductions.",
  employerNps: "What your employer paid into your NPS pension account.",
  taxable: "What your tax is worked out on. Rounded to the nearest ₹10.",
  slabTax: "Each slice of income is taxed at its own rate.",
  totalTax: "Rounded to the nearest ₹10.",
} as const

/** `amount × rate` for a rate in basis points, rounded to the nearest paisa. */
export function percentOf(amount: number, rateBps: number): number {
  return Math.round((amount * rateBps) / 10_000)
}

/**
 * Sections 288A and 288B: drop the paise, then round to the nearest ₹10
 * (a last digit of 5 or more goes up). Works on the absolute value, keeping the sign.
 */
export function roundToTenRupees(paise: number): number {
  const sign = paise < 0 ? -1 : 1
  const rupees = Math.floor(Math.abs(paise) / ONE_RUPEE)
  const rounded = rupees % 10 >= 5 ? rupees - (rupees % 10) + 10 : rupees - (rupees % 10)
  return sign * rounded * ONE_RUPEE
}

export function slabTax(income: number, slabs: Slab[]): number {
  let tax = 0
  let lower = 0
  for (const slab of slabs) {
    if (income <= lower) break
    const upper = slab.upTo ?? Infinity
    tax += percentOf(Math.min(income, upper) - lower, slab.rateBps)
    lower = upper
  }
  return tax
}

/** Section 87A. Returns the rebate, which is never more than the tax. */
export function rebate87A(taxableIncome: number, tax: number, rule: Rebate87A): number {
  if (taxableIncome <= rule.incomeLimit) return Math.min(tax, rule.maxRebate)
  if (rule.marginalRelief) {
    const excess = taxableIncome - rule.incomeLimit
    if (tax > excess) return tax - excess
  }
  return 0
}

/**
 * Surcharge with marginal relief: tax plus surcharge may go up by no more than the
 * income above the threshold that triggered the higher rate.
 */
export function surchargeWithRelief(
  income: number,
  taxOn: (income: number) => number,
  bands: SurchargeBand[],
): number {
  const index = bands.findLastIndex((band) => income > band.above)
  if (index === -1) return 0
  const band = bands[index]
  const tax = taxOn(income)
  const surcharge = percentOf(tax, band.rateBps)

  const threshold = band.above
  const taxAtThreshold = taxOn(threshold)
  const previousRate = index > 0 ? bands[index - 1].rateBps : 0
  const ceiling = taxAtThreshold + percentOf(taxAtThreshold, previousRate) + (income - threshold)
  return tax + surcharge > ceiling ? Math.max(0, ceiling - tax) : surcharge
}

/** HRA exemption, section 10(13A) with rule 2A: the smallest of the three amounts. */
export function hraExemption(input: TaxInput, rules: YearRules): number {
  const { received, rentPaid, city } = input.hra
  const basic = input.salary.basicDa
  const rule = rules.oldRegime.hra.value
  if (received === 0 || rentPaid === 0) return 0
  const rentAboveLimit = rentPaid - percentOf(basic, rule.rentAbovePercent * 100)
  const percent = rule.metroCities.includes(city) ? rule.metroPercent : rule.otherPercent
  return Math.max(0, Math.min(received, rentAboveLimit, percentOf(basic, percent * 100)))
}

type Ctx = { lines: BreakdownLine[] }

function line(ctx: Ctx, entry: BreakdownLine): number {
  if (entry.amount !== 0 || entry.kind === "subtotal" || entry.kind === "total") ctx.lines.push(entry)
  return entry.amount
}

function otherSourcesIncome(input: TaxInput): number {
  const o = input.otherIncome
  return o.savingsInterest + o.depositInterest + o.dividends + o.other
}

function taxesPaid(input: TaxInput): number {
  const t = input.taxesPaid
  return t.tdsSalary + t.tdsOther + t.advanceTax
}

function finish(
  ctx: Ctx,
  regime: "old" | "new",
  input: TaxInput,
  grossTotalIncome: number,
  totalDeductions: number,
  slabs: Slab[],
  rebateRule: Rebate87A,
  surchargeBands: SurchargeBand[],
  rules: YearRules,
): RegimeResult {
  const taxableIncome = roundToTenRupees(Math.max(0, grossTotalIncome - totalDeductions))
  line(ctx, { key: "taxable", label: "Taxable income", amount: taxableIncome, kind: "subtotal", section: "288A", note: PLAIN.taxable })

  const slab = slabTax(taxableIncome, slabs)
  line(ctx, { key: "slabTax", label: "Tax on slabs", amount: slab, kind: "tax", note: PLAIN.slabTax })

  const rebate = rebate87A(taxableIncome, slab, rebateRule)
  const rebateLimit = formatINRShort(rebateRule.incomeLimit)
  line(ctx, {
    key: "rebate",
    label: "Tax rebate",
    amount: -rebate,
    kind: "relief",
    section: "87A",
    note:
      taxableIncome <= rebateRule.incomeLimit
        ? `Tax is cancelled when taxable income is ${rebateLimit} or less.`
        : `Cut so your tax is no more than your income above ${rebateLimit}.`,
  })

  const afterRebate = (income: number) => {
    const tax = slabTax(income, slabs)
    return tax - rebate87A(income, tax, rebateRule)
  }
  let surcharge = surchargeWithRelief(taxableIncome, afterRebate, surchargeBands)
  const surchargeBand = surchargeBands.findLast((band) => taxableIncome > band.above)
  // The surcharge rate on the tax that dividends bring is capped (15%).
  const capBps = rules.dividendSurchargeCapBps.value
  const dividends = Math.min(input.otherIncome.dividends, taxableIncome)
  let dividendCapped = false
  if (surchargeBand && surchargeBand.rateBps > capBps && dividends > 0) {
    const tax = afterRebate(taxableIncome)
    const taxOnDividends = tax - afterRebate(taxableIncome - dividends)
    // The higher rates apply to the rest only if the income without dividends is itself in that band.
    const bandWithoutDividends = surchargeBands.findLast((band) => taxableIncome - dividends > band.above)
    const restRate = Math.max(capBps, bandWithoutDividends?.rateBps ?? 0)
    const split = percentOf(tax - taxOnDividends, restRate) + percentOf(taxOnDividends, capBps)
    if (split < surcharge) {
      surcharge = split
      dividendCapped = true
    }
  }
  line(ctx, {
    key: "surcharge",
    label: "Surcharge",
    amount: surcharge,
    kind: "tax",
    note:
      surchargeBand &&
      `An extra charge because income is above ${formatINRShort(surchargeBand.above)}.` +
        (dividendCapped ? ` On dividends it's at most ${capBps / 100}%.` : ""),
  })

  const cess = percentOf(slab - rebate + surcharge, rules.cessBps.value)
  line(ctx, { key: "cess", label: "Health & education cess", amount: cess, kind: "tax", note: `An extra ${rules.cessBps.value / 100}% on your tax.` })

  const totalTax = roundToTenRupees(slab - rebate + surcharge + cess)
  line(ctx, { key: "totalTax", label: "Total tax for the year", amount: totalTax, kind: "total", section: "288B", note: PLAIN.totalTax })

  const paid = taxesPaid(input)
  line(ctx, { key: "paid", label: "Already paid (TDS and advance tax)", amount: -paid, kind: "paid" })

  const balance = roundToTenRupees(totalTax - paid)
  line(ctx, {
    key: "balance",
    label: balance >= 0 ? "Still to pay" : "Refund due",
    amount: Math.abs(balance),
    kind: "total",
  })

  return {
    regime,
    lines: ctx.lines,
    grossTotalIncome,
    totalDeductions,
    taxableIncome,
    slabTax: slab,
    rebate,
    surcharge,
    cess,
    totalTax,
    taxesPaid: paid,
    balance,
  }
}

export function computeOldRegime(input: TaxInput, rules: YearRules): RegimeResult {
  const r = rules.oldRegime
  const ctx: Ctx = { lines: [] }
  const s = input.salary

  line(ctx, { key: "gross", label: "Gross salary", amount: s.gross, kind: "income", section: "17", note: PLAIN.gross })
  const hra = hraExemption(input, rules)
  const requestedExemptions = hra + s.lta + s.otherExemptOldRegime + s.exemptBothRegimes
  const exemptions = Math.min(s.gross, requestedExemptions)
  line(ctx, { key: "hra", label: "HRA exemption", amount: -Math.min(hra, s.gross), kind: "exemption", section: "10(13A)", note: PLAIN.hra })
  line(ctx, { key: "lta", label: "Leave travel allowance", amount: -s.lta, kind: "exemption", section: "10(5)", note: PLAIN.lta })
  line(ctx, { key: "otherExempt", label: "Other tax-free allowances", amount: -(s.otherExemptOldRegime + s.exemptBothRegimes), kind: "exemption", section: "10", note: PLAIN.otherExempt })

  const afterExemptions = s.gross - exemptions
  const standardDeduction = Math.min(r.standardDeduction.value, afterExemptions)
  line(ctx, { key: "standardDeduction", label: "Standard deduction", amount: -standardDeduction, kind: "deduction", section: "16(ia)", note: PLAIN.standardDeduction })
  const professionalTax = Math.min(s.professionalTax, r.professionalTaxMax.value, afterExemptions - standardDeduction)
  line(ctx, { key: "professionalTax", label: "Professional tax", amount: -professionalTax, kind: "deduction", section: "16(iii)", note: PLAIN.professionalTax })
  const salaryIncome = afterExemptions - standardDeduction - professionalTax
  line(ctx, { key: "salaryIncome", label: "Income from salary", amount: salaryIncome, kind: "subtotal" })

  const hp = input.houseProperty
  const preConstruction = Math.round(hp.preConstructionInterest / r.preConstructionInstalments.value)
  const interestThisYear = hp.selfOccupiedInterest + preConstruction
  const homeLoan = Math.min(interestThisYear, r.selfOccupiedInterestMax.value)
  line(ctx, {
    key: "homeLoan",
    label: "Home loan interest (house you live in)",
    amount: -homeLoan,
    kind: "deduction",
    section: "24(b)",
    note:
      `Interest only, up to ${formatINRShort(r.selfOccupiedInterestMax.value)}.` +
      (preConstruction > 0
        ? ` Includes 1/${r.preConstructionInstalments.value} of the interest paid before you got the house.`
        : ""),
  })
  // 80EEA covers this year's interest that the 24(b) cap left out. The same rupee is never claimed twice.
  const interestLeftOver = Math.min(hp.selfOccupiedInterest, interestThisYear - homeLoan)

  const otherSources = otherSourcesIncome(input)
  line(ctx, { key: "otherSources", label: "Income from other sources", amount: otherSources, kind: "income", note: PLAIN.otherSources })

  const grossTotalIncome = Math.max(0, salaryIncome - homeLoan + otherSources)
  line(ctx, { key: "gti", label: "Gross total income", amount: grossTotalIncome, kind: "subtotal", note: PLAIN.gti })

  const d = input.deductions
  const senior = input.ageGroup !== "below60"
  const familySenior = senior || d.spouseSenior
  const limits80D = r.sec80D.value
  const disability = (level: DisabilityLevel, limits: { disability: number; severe: number }) =>
    level === "none" ? 0 : limits[level]
  const claimed = [
    { key: "80C", label: "Tax-saving investments (PF, PPF, ELSS, insurance…)", amount: Math.min(d.sec80C, r.sec80CLimit.value) },
    { key: "80CCD(1B)", label: "Your own extra NPS", amount: Math.min(d.sec80CCD1B, r.sec80CCD1BLimit.value) },
    {
      key: "80CCD(2)",
      label: "Employer's NPS contribution",
      amount: Math.min(
        input.employerNps,
        percentOf(s.basicDa, (s.governmentEmployer ? r.employerNpsPercent.value.government : r.employerNpsPercent.value.other) * 100),
      ),
    },
    { key: "80D", label: "Health insurance (you and family)", amount: Math.min(d.healthSelf, familySenior ? limits80D.selfSenior : limits80D.self) },
    { key: "80D-parents", label: "Health insurance (parents)", amount: Math.min(d.healthParents, d.parentsSenior ? limits80D.parentsSenior : limits80D.parents) },
    { key: "80DD", label: "Care of a dependant with a disability", amount: disability(d.dependentDisability, r.sec80DD.value) },
    {
      key: "80DDB",
      label: "Treatment of a serious illness",
      amount: Math.min(d.sec80DDB, d.sec80DDBSenior ? r.sec80DDB.value.senior : r.sec80DDB.value.normal),
    },
    { key: "80E", label: "Education loan interest", amount: d.sec80E },
    { key: "80EEA", label: "Extra home loan interest (first home)", amount: hp.firstHomeLoan80EEA ? Math.min(interestLeftOver, r.sec80EEA.value) : 0 },
    { key: "80EEB", label: "Electric vehicle loan interest", amount: Math.min(d.sec80EEB, r.sec80EEB.value) },
    { key: "80G", label: "Donations", amount: d.sec80G },
    { key: "80GGC", label: "Donations to political parties", amount: d.sec80GGC },
    senior
      ? { key: "80TTB", label: "Interest on deposits (senior citizen)", amount: Math.min(input.otherIncome.savingsInterest + input.otherIncome.depositInterest, r.sec80TTB.value) }
      : { key: "80TTA", label: "Savings account interest", amount: Math.min(input.otherIncome.savingsInterest, r.sec80TTA.value) },
    { key: "80U", label: "Your own disability", amount: disability(d.selfDisability, r.sec80U.value) },
  ]
  let totalDeductions = 0
  for (const c of claimed) {
    // Section 80A: deductions can't take income below zero.
    const allowed = Math.min(c.amount, grossTotalIncome - totalDeductions)
    totalDeductions += allowed
    line(ctx, { key: `ded-${c.key}`, label: c.label, amount: -allowed, kind: "deduction", section: c.key.replace("-parents", "") })
  }

  // 80GG comes last: its limits depend on income after every other deduction.
  // Only for people who got no HRA at all during the year.
  if (d.claim80GG && input.hra.received === 0 && input.hra.rentPaid > 0) {
    const g = r.sec80GG.value
    const adjustedIncome = grossTotalIncome - totalDeductions
    const amount = Math.max(
      0,
      Math.min(
        g.perMonth * 12,
        percentOf(adjustedIncome, g.percentOfIncome * 100),
        input.hra.rentPaid - percentOf(adjustedIncome, g.rentAbovePercent * 100),
      ),
    )
    const allowed = Math.min(amount, adjustedIncome)
    totalDeductions += allowed
    line(ctx, {
      key: "ded-80GG",
      label: "Rent paid without HRA",
      amount: -allowed,
      kind: "deduction",
      section: "80GG",
      note: `The smallest of ${formatINRShort(g.perMonth * 12)} a year, ${g.percentOfIncome}% of your income, or rent above ${g.rentAbovePercent}% of your income.`,
    })
  }

  return finish(ctx, "old", input, grossTotalIncome, totalDeductions, r.slabs.value[input.ageGroup], r.rebate87A.value, r.surcharge.value, rules)
}

export function computeNewRegime(input: TaxInput, rules: YearRules): RegimeResult {
  const r = rules.newRegime
  const ctx: Ctx = { lines: [] }
  const s = input.salary

  line(ctx, { key: "gross", label: "Gross salary", amount: s.gross, kind: "income", section: "17", note: PLAIN.gross })
  const exemptions = Math.min(s.gross, s.exemptBothRegimes)
  line(ctx, { key: "otherExempt", label: "Tax-free gratuity or leave encashment", amount: -exemptions, kind: "exemption", section: "10", note: PLAIN.otherExempt })
  const afterExemptions = s.gross - exemptions
  const standardDeduction = Math.min(r.standardDeduction.value, afterExemptions)
  line(ctx, { key: "standardDeduction", label: "Standard deduction", amount: -standardDeduction, kind: "deduction", section: "16(ia)", note: PLAIN.standardDeduction })
  const salaryIncome = afterExemptions - standardDeduction
  line(ctx, { key: "salaryIncome", label: "Income from salary", amount: salaryIncome, kind: "subtotal" })

  const otherSources = otherSourcesIncome(input)
  line(ctx, { key: "otherSources", label: "Income from other sources", amount: otherSources, kind: "income", note: PLAIN.otherSources })

  const grossTotalIncome = salaryIncome + otherSources
  line(ctx, { key: "gti", label: "Gross total income", amount: grossTotalIncome, kind: "subtotal", note: PLAIN.gti })

  const employerNps = Math.min(input.employerNps, percentOf(s.basicDa, r.employerNpsPercent.value * 100), grossTotalIncome)
  line(ctx, { key: "ded-80CCD(2)", label: "Employer's NPS contribution", amount: -employerNps, kind: "deduction", section: "80CCD(2)", note: PLAIN.employerNps })

  return finish(ctx, "new", input, grossTotalIncome, employerNps, r.slabs.value, r.rebate87A.value, r.surcharge.value, rules)
}

export function computeBothRegimes(input: TaxInput, rules: YearRules): ComputeResult {
  const oldResult = computeOldRegime(input, rules)
  const newResult = computeNewRegime(input, rules)
  // On a tie, recommend the new regime: it's the default and needs no extra form.
  const recommended = oldResult.totalTax < newResult.totalTax ? "old" : "new"
  const saving = Math.abs(oldResult.totalTax - newResult.totalTax)

  const notes: string[] = []
  if (input.hra.received > 0 && input.salary.basicDa === 0) {
    notes.push("Enter your basic salary + DA to work out the HRA exemption.")
  }
  if ((input.employerNps > 0) && input.salary.basicDa === 0) {
    notes.push("Enter your basic salary + DA: the employer NPS deduction is capped at a percentage of it.")
  }
  const chosen = recommended === "old" ? oldResult : newResult
  // Advance tax is due when tax after TDS/TCS reaches the threshold. Resident seniors without
  // business income don't pay advance tax at all.
  const afterTds = chosen.totalTax - input.taxesPaid.tdsSalary - input.taxesPaid.tdsOther
  if (input.ageGroup === "below60" && afterTds >= rules.advanceTaxThreshold.value && chosen.balance > 0) {
    notes.push(
      "You owe tax that wasn't cut at source. If you didn't pay it as advance tax during the year, the portal adds interest (sections 234B and 234C), which this calculator doesn't include yet.",
    )
  }
  if (recommended === "old") {
    notes.push("To use the old regime, you must file your return by the due date. A late (belated) return is taxed under the new regime.")
  }

  return { year: rules.year, old: oldResult, new: newResult, recommended, saving, notes }
}
