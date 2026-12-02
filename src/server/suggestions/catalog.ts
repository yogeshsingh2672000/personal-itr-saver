import "server-only"

import { formatINRShort } from "@/lib/money"
import type { TaxInput } from "@/lib/tax/input"
import type { ComputeResult } from "@/lib/tax/result"
import type { Suggestion } from "@/lib/tax/suggestions"
import { percentOf } from "@/server/engine/compute"
import type { YearRules } from "@/server/rules/types"

/**
 * Everything the savings finder can suggest. Each entry looks at the input and returns a
 * draft, or null when it doesn't apply. The finder then works out the rupees saved.
 *
 * Rules for writing entries (see CLAUDE.md, "Savings suggestions"):
 * - Filing time only: ask about what already happened in the year. Never "invest now".
 * - Never suggest anything that needs fake, back-dated or unprovable documents.
 * - Every number in the text comes from the year's rules, not from here.
 * - Plain English, with the section in brackets.
 *
 * Section numbers and conditions here are for years under the Income Tax Act 1961.
 * Years under the Income-tax Act 2025 will need their own catalogue.
 */

export type Draft = Omit<Suggestion, "savingNow" | "savingUpTo" | "oldRegimeUpTo" | "needsWarning"> & {
  /** The input without this claim. Used to measure what it saves now. */
  without?: (input: TaxInput) => TaxInput
  /** The input with this claim at its most. Leave out when there's no limit to aim at. */
  most?: (input: TaxInput) => TaxInput
}

type Context = { rules: YearRules; base: ComputeResult }

type Entry = (input: TaxInput, context: Context) => Draft | null

const ACT_1961 = "Income Tax Act 1961"
const YEAR_SPAN = "between April 2025 and March 2026"

/** Shorthand for updating one group of the input. */
function patch<G extends keyof TaxInput>(input: TaxInput, group: G, values: Partial<TaxInput[G]>): TaxInput {
  return { ...input, [group]: { ...(input[group] as object), ...values } }
}

const hasIncome = (input: TaxInput) =>
  input.salary.gross + input.otherIncome.savingsInterest + input.otherIncome.depositInterest + input.otherIncome.dividends + input.otherIncome.other > 0

const sec80CRoom: Entry = (input, { rules }) => {
  const limit = rules.oldRegime.sec80CLimit.value
  if (!hasIncome(input) || input.deductions.sec80C >= limit) return null
  const room = limit - input.deductions.sec80C
  return {
    id: "80c-room",
    kind: "found",
    risk: "green",
    title: `${formatINRShort(room)} of 80C room left`,
    summary: `Many people forget payments that count here. Did you already pay any of these ${YEAR_SPAN}? Add them to your total.`,
    section: "80C",
    legalBasis: `Sections 80C and 80CCE, ${ACT_1961}`,
    regimes: ["old"],
    conditions: [
      "PF cut from your salary (check your payslips or Form 16)",
      "Children's school or college tuition fees, for up to two children (tuition part only)",
      "The principal part of your home loan EMIs",
      "Stamp duty and registration for a house you bought this year",
      "Life insurance premiums for you, your spouse or your children",
      "PPF, Sukanya Samriddhi, NSC, 5-year tax-saver FDs and ELSS mutual funds",
    ],
    documents: ["Fee receipts showing the tuition part", "Premium receipts and investment statements", "Your lender's statement of principal repaid"],
    fields: [
      {
        kind: "money",
        path: "deductions.sec80C",
        label: "Total 80C payments for the year",
        example: "PF ₹57,600 + school fees ₹40,000 → enter 97,600.",
      },
    ],
    claimed: input.deductions.sec80C > 0,
    without: (i) => patch(i, "deductions", { sec80C: 0 }),
    most: (i) => patch(i, "deductions", { sec80C: limit }),
  }
}

const healthFamily: Entry = (input, { rules }) => {
  const r = rules.oldRegime
  const limits = r.sec80D.value
  const familySenior = input.ageGroup !== "below60" || input.deductions.spouseSenior
  const limit = familySenior ? limits.selfSenior : limits.self
  if (!hasIncome(input) || input.deductions.healthSelf >= limit) return null
  return {
    id: "80d-family",
    kind: input.deductions.healthSelf > 0 ? "found" : "check",
    risk: "green",
    title: input.deductions.healthSelf > 0 ? `${formatINRShort(limit - input.deductions.healthSelf)} of health-insurance room left` : "Health insurance or check-ups for your family?",
    summary: `Premiums for you, your spouse and children, and health check-ups (up to ${formatINRShort(r.healthCheckupMax.value)}, even paid in cash), all count.`,
    section: "80D",
    legalBasis: `Section 80D, ${ACT_1961}`,
    regimes: ["old"],
    conditions: [
      "Premiums paid by you (not your employer), by any method except cash",
      `Preventive health check-ups up to ${formatINRShort(r.healthCheckupMax.value)} a year, cash allowed`,
      `If you or your spouse are 60 or older and have no health insurance, medical bills count too`,
      `Limit ${formatINRShort(limits.self)}, or ${formatINRShort(limits.selfSenior)} if you or your spouse are 60 or older`,
    ],
    documents: ["Premium receipts", "Bills for check-ups or medical treatment"],
    fields: [
      {
        kind: "money",
        path: "deductions.healthSelf",
        label: "Health insurance, check-ups and medical bills for your family",
        example: "Policy ₹18,000 + a ₹3,000 check-up → enter 21,000.",
      },
      { kind: "boolean", path: "deductions.spouseSenior", label: "My spouse is 60 or older" },
    ],
    claimed: input.deductions.healthSelf > 0,
    without: (i) => patch(i, "deductions", { healthSelf: 0 }),
    most: (i) => patch(i, "deductions", { healthSelf: limit }),
  }
}

const healthParents: Entry = (input, { rules }) => {
  const limits = rules.oldRegime.sec80D.value
  const limit = input.deductions.parentsSenior ? limits.parentsSenior : limits.parents
  if (!hasIncome(input) || input.deductions.healthParents >= limit) return null
  return {
    id: "80d-parents",
    kind: input.deductions.healthParents > 0 ? "found" : "check",
    risk: "green",
    title: "Paid for your parents' health insurance or medical bills?",
    summary: "Your parents don't need to depend on you. If they're 60 or older with no insurance, their medical bills you paid count too.",
    section: "80D",
    legalBasis: `Section 80D, ${ACT_1961}`,
    regimes: ["old"],
    conditions: [
      "You paid it yourself, by any method except cash (check-ups can be cash)",
      `Limit ${formatINRShort(limits.parents)}, or ${formatINRShort(limits.parentsSenior)} if a parent is 60 or older`,
      "Medical bills count only for parents aged 60 or more without health insurance",
    ],
    documents: ["Premium receipts or hospital and pharmacy bills", "Bank statement showing you paid"],
    fields: [
      {
        kind: "money",
        path: "deductions.healthParents",
        label: "Health insurance and medical bills for your parents",
        example: "Father is 64, no insurance; you paid ₹38,000 of hospital bills → enter 38,000 and tick the box.",
      },
      { kind: "boolean", path: "deductions.parentsSenior", label: "At least one parent is 60 or older" },
    ],
    claimed: input.deductions.healthParents > 0,
    without: (i) => patch(i, "deductions", { healthParents: 0 }),
    most: (i) => patch(i, "deductions", { healthParents: limit }),
  }
}

const rentWithoutHra: Entry = (input, { rules }) => {
  if (!hasIncome(input) || input.hra.received > 0) return null
  const g = rules.oldRegime.sec80GG.value
  const paidRent = input.hra.rentPaid > 0
  return {
    id: "80gg",
    kind: paidRent ? "found" : "check",
    risk: "green",
    title: "Paid rent, but your salary has no HRA?",
    summary: `You can still claim up to ${formatINRShort(g.perMonth * 12)} a year (${formatINRShort(g.perMonth)} a month) for the rent you paid.`,
    section: "80GG",
    legalBasis: `Section 80GG and rule 11B, ${ACT_1961}`,
    regimes: ["old"],
    conditions: [
      "You got no house rent allowance at any time during the year",
      "You, your spouse and your minor children don't own a house in the city where you live or work",
      "If you own a house elsewhere, you don't claim it as the house you live in",
      "You file Form 10BA on the income tax portal before your return",
      `The deduction is the smallest of ${formatINRShort(g.perMonth * 12)}, ${g.percentOfIncome}% of your income, or rent above ${g.rentAbovePercent}% of your income`,
    ],
    documents: ["Rent receipts and the rent agreement", "Landlord's PAN if the year's rent is over ₹1 lakh", "Form 10BA acknowledgement"],
    fields: [
      {
        kind: "money",
        path: "hra.rentPaid",
        label: "Rent you paid for the year",
        example: "₹15,000 a month for all 12 months → enter 1,80,000.",
      },
      { kind: "boolean", path: "deductions.claim80GG", label: "I meet all the conditions above" },
    ],
    claimed: input.deductions.claim80GG && paidRent,
    without: (i) => patch(i, "deductions", { claim80GG: false }),
    // The engine caps it, so a very large rent shows the most it can be worth.
    most: (i) => patch(patch(i, "deductions", { claim80GG: true }), "hra", { rentPaid: Math.max(i.hra.rentPaid, 1_00_00_000_00) }),
  }
}

const preConstruction: Entry = (input, { rules }) => {
  const hp = input.houseProperty
  if (hp.selfOccupiedInterest === 0 && hp.preConstructionInterest === 0) return null
  const r = rules.oldRegime
  if (hp.selfOccupiedInterest >= r.selfOccupiedInterestMax.value && hp.preConstructionInterest === 0) return null
  const parts = r.preConstructionInstalments.value
  return {
    id: "pre-construction",
    kind: hp.preConstructionInterest > 0 ? "found" : "check",
    risk: "green",
    title: "Paid home-loan interest before you got the house?",
    summary: `Interest paid while the house was being built is claimed in ${parts} equal parts, starting the year you got possession. Many people forget the later parts.`,
    section: "24(b)",
    legalBasis: `Section 24(b) and its Explanation, ${ACT_1961}`,
    regimes: ["old"],
    conditions: [
      "You got possession of the house in FY 2021-22 or later, so this year is one of the five",
      "Construction finished within 5 years from the end of the year you took the loan (if not, the total limit is ₹30,000)",
      `It shares the ${formatINRShort(r.selfOccupiedInterestMax.value)} limit with this year's interest`,
    ],
    documents: ["Your lender's certificate of interest paid before possession", "Possession letter or completion certificate"],
    fields: [
      {
        kind: "money",
        path: "houseProperty.preConstructionInterest",
        label: "Total interest paid before possession",
        description: `Enter the full amount; we take 1/${parts} of it for this year.`,
        example: `₹2,50,000 of interest before possession → enter 2,50,000 (₹50,000 counts each year).`,
      },
    ],
    claimed: hp.preConstructionInterest > 0,
    without: (i) => patch(i, "houseProperty", { preConstructionInterest: 0 }),
    most: (i) => patch(i, "houseProperty", { preConstructionInterest: Math.max(i.houseProperty.preConstructionInterest, r.selfOccupiedInterestMax.value * parts) }),
  }
}

const firstHome: Entry = (input, { rules }) => {
  const r = rules.oldRegime
  const hp = input.houseProperty
  const interest = hp.selfOccupiedInterest + Math.round(hp.preConstructionInterest / r.preConstructionInstalments.value)
  if (interest <= r.selfOccupiedInterestMax.value) return null
  return {
    id: "80eea",
    kind: "found",
    risk: "green",
    title: `Interest above ${formatINRShort(r.selfOccupiedInterestMax.value)}: claim it for a first home`,
    summary: `Your home-loan interest is over the ${formatINRShort(r.selfOccupiedInterestMax.value)} limit. If the loan qualifies, up to ${formatINRShort(r.sec80EEA.value)} more counts.`,
    section: "80EEA",
    legalBasis: `Section 80EEA, ${ACT_1961}`,
    regimes: ["old"],
    conditions: [
      "The loan was sanctioned between 1 April 2019 and 31 March 2022, by a bank or housing finance company",
      "The house's stamp duty value was ₹45 lakh or less",
      "You owned no other house on the date the loan was sanctioned",
      "You're not claiming section 80EE for the same loan",
    ],
    documents: ["Loan sanction letter", "Sale deed or stamp duty valuation", "Interest certificate for the year"],
    fields: [{ kind: "boolean", path: "houseProperty.firstHomeLoan80EEA", label: "My loan meets all the conditions above" }],
    claimed: hp.firstHomeLoan80EEA,
    without: (i) => patch(i, "houseProperty", { firstHomeLoan80EEA: false }),
    most: (i) => patch(i, "houseProperty", { firstHomeLoan80EEA: true }),
  }
}

const electricVehicle: Entry = (input, { rules }) => {
  if (!hasIncome(input)) return null
  const limit = rules.oldRegime.sec80EEB.value
  return {
    id: "80eeb",
    kind: input.deductions.sec80EEB > 0 ? "found" : "check",
    risk: "green",
    title: "Paying a loan on an electric vehicle?",
    summary: `Interest on a loan for an electric car or two-wheeler counts, up to ${formatINRShort(limit)} a year.`,
    section: "80EEB",
    legalBasis: `Section 80EEB, ${ACT_1961}`,
    regimes: ["old"],
    conditions: ["The loan was sanctioned between 1 April 2019 and 31 March 2023", "From a bank or a non-banking finance company", "The vehicle is in your name"],
    documents: ["Loan sanction letter", "Interest certificate for the year", "Vehicle registration"],
    fields: [
      {
        kind: "money",
        path: "deductions.sec80EEB",
        label: "Interest paid on the vehicle loan this year",
        example: "The lender's certificate shows ₹42,000 interest → enter 42,000.",
      },
    ],
    claimed: input.deductions.sec80EEB > 0,
    without: (i) => patch(i, "deductions", { sec80EEB: 0 }),
    most: (i) => patch(i, "deductions", { sec80EEB: limit }),
  }
}

const DISABILITY_OPTIONS = (limits: { disability: number; severe: number }) => [
  { value: "none", title: "No" },
  { value: "disability", title: "40% to 79%", description: `${formatINRShort(limits.disability)} flat` },
  { value: "severe", title: "80% or more", description: `${formatINRShort(limits.severe)} flat` },
]

const dependantDisability: Entry = (input, { rules }) => {
  if (!hasIncome(input)) return null
  const limits = rules.oldRegime.sec80DD.value
  return {
    id: "80dd",
    kind: input.deductions.dependentDisability !== "none" ? "found" : "check",
    risk: "green",
    title: "Caring for a family member with a disability?",
    summary: `A flat ${formatINRShort(limits.disability)} (${formatINRShort(limits.severe)} for severe disability), whatever you actually spent.`,
    section: "80DD",
    legalBasis: `Section 80DD, ${ACT_1961}`,
    regimes: ["old"],
    conditions: [
      "Your spouse, child, parent, brother or sister depends on you",
      "A medical authority has certified the disability (40% or more)",
      "You paid for their treatment, care or training, or for an insurance scheme for them",
      "They don't claim section 80U for themselves",
    ],
    documents: ["Disability certificate from a medical authority (Form 10-IA for autism, cerebral palsy or multiple disabilities)", "Proof of what you paid"],
    fields: [{ kind: "choice", path: "deductions.dependentDisability", label: "Certified disability of your dependant", options: DISABILITY_OPTIONS(limits) }],
    claimed: input.deductions.dependentDisability !== "none",
    without: (i) => patch(i, "deductions", { dependentDisability: "none" }),
    most: (i) => patch(i, "deductions", { dependentDisability: i.deductions.dependentDisability === "none" ? "severe" : i.deductions.dependentDisability }),
  }
}

const ownDisability: Entry = (input, { rules }) => {
  if (!hasIncome(input)) return null
  const limits = rules.oldRegime.sec80U.value
  return {
    id: "80u",
    kind: input.deductions.selfDisability !== "none" ? "found" : "check",
    risk: "green",
    title: "Do you have a certified disability?",
    summary: `A flat ${formatINRShort(limits.disability)} (${formatINRShort(limits.severe)} for severe disability), with no bills needed.`,
    section: "80U",
    legalBasis: `Section 80U, ${ACT_1961}`,
    regimes: ["old"],
    conditions: ["A medical authority has certified your disability (40% or more)", "The certificate is valid for this year"],
    documents: ["Disability certificate from a medical authority"],
    fields: [{ kind: "choice", path: "deductions.selfDisability", label: "Your certified disability", options: DISABILITY_OPTIONS(limits) }],
    claimed: input.deductions.selfDisability !== "none",
    without: (i) => patch(i, "deductions", { selfDisability: "none" }),
    most: (i) => patch(i, "deductions", { selfDisability: i.deductions.selfDisability === "none" ? "severe" : i.deductions.selfDisability }),
  }
}

const seriousIllness: Entry = (input, { rules }) => {
  if (!hasIncome(input)) return null
  const limits = rules.oldRegime.sec80DDB.value
  return {
    id: "80ddb",
    kind: input.deductions.sec80DDB > 0 ? "found" : "check",
    risk: "green",
    title: "Paid for treatment of a serious illness?",
    summary: `Treatment of illnesses like cancer, chronic kidney failure or Parkinson's, for you or a dependant, counts up to ${formatINRShort(limits.normal)} (${formatINRShort(limits.senior)} if the patient is 60 or older).`,
    section: "80DDB",
    legalBasis: `Section 80DDB and rule 11DD, ${ACT_1961}`,
    regimes: ["old"],
    conditions: [
      "The illness is on the official list (rule 11DD): for example cancer, chronic kidney failure, AIDS, thalassaemia, haemophilia, or neurological diseases like dementia or Parkinson's",
      "A specialist (for example an oncologist or neurologist) gave a prescription",
      "The patient is you, or a family member who depends on you",
      "Subtract anything your insurance paid back",
    ],
    documents: ["Specialist's prescription", "Treatment bills", "Insurance settlement letter, if any"],
    fields: [
      {
        kind: "money",
        path: "deductions.sec80DDB",
        label: "Treatment cost, minus insurance payouts",
        example: "Bills of ₹90,000, insurance paid ₹30,000 → enter 60,000.",
      },
      { kind: "boolean", path: "deductions.sec80DDBSenior", label: "The patient is 60 or older" },
    ],
    claimed: input.deductions.sec80DDB > 0,
    without: (i) => patch(i, "deductions", { sec80DDB: 0 }),
    most: (i) => patch(i, "deductions", { sec80DDB: i.deductions.sec80DDBSenior ? limits.senior : limits.normal }),
  }
}

const politicalDonation: Entry = (input) => {
  if (!hasIncome(input)) return null
  return {
    id: "80ggc",
    kind: input.deductions.sec80GGC > 0 ? "found" : "check",
    risk: "amber",
    title: "Donated to a political party?",
    summary: "Donations to a registered political party or electoral trust are fully deductible, if not paid in cash.",
    section: "80GGC",
    legalBasis: `Section 80GGC, ${ACT_1961}`,
    regimes: ["old"],
    amberReason: "The tax department has sent many notices about fake political donations, so genuine ones get checked closely too.",
    conditions: [
      "The party is registered with the Election Commission, or it's an approved electoral trust",
      "You paid by bank transfer, cheque or UPI: never cash",
      "You really gave the money, and nothing came back to you",
    ],
    documents: ["Receipt with the party's name, registration number and PAN", "Bank statement showing the payment"],
    fields: [
      {
        kind: "money",
        path: "deductions.sec80GGC",
        label: "Donations to political parties this year",
        example: "₹10,000 by UPI to a registered party → enter 10,000.",
      },
    ],
    claimed: input.deductions.sec80GGC > 0,
    without: (i) => patch(i, "deductions", { sec80GGC: 0 }),
  }
}

const hraWithoutForm16: Entry = (input, { base }) => {
  const hra = base.old.lines.find((line) => line.key === "hra")
  if (!hra || hra.amount === 0) return null
  return {
    id: "hra-in-return",
    kind: "info",
    risk: "amber",
    title: "Employer didn't count your HRA? You can still claim it",
    summary: "If you missed giving rent receipts to your employer, Form 16 won't show the HRA exemption. You can still claim it in your return. It's already in your numbers here.",
    section: "10(13A)",
    legalBasis: `Section 10(13A) and rule 2A, ${ACT_1961}`,
    regimes: ["old"],
    amberReason: "Your return won't match Form 16, so the department may ask for proof of rent.",
    conditions: ["You actually paid the rent you're claiming", "You don't own the house you rent"],
    documents: ["Rent receipts and the rent agreement", "Bank transfers to your landlord", "Landlord's PAN if the year's rent is over ₹1 lakh"],
    fields: [],
    claimed: true,
    without: (i) => patch(i, "hra", { rentPaid: 0 }),
    step: "rent",
  }
}

const rentToParents: Entry = (input, { rules }) => {
  if (input.hra.received === 0 || input.hra.rentPaid > 0) return null
  return {
    id: "rent-to-parents",
    kind: "info",
    risk: "amber",
    title: "Live in your parents' home and pay them rent?",
    summary: "If you actually paid your parents rent during the year, that rent counts for your HRA exemption. Enter it in Rent and allowances.",
    section: "10(13A)",
    legalBasis: `Section 10(13A) and rule 2A, ${ACT_1961}`,
    regimes: ["old"],
    amberReason: "It's legal, but often checked because family arrangements are easy to fake. Without bank proof, the claim fails.",
    conditions: [
      "The house belongs to your parent, not to you",
      "You paid the rent every month by bank transfer",
      "There's a rent agreement",
      "Your parent shows the rent as income in their own return",
    ],
    documents: ["Rent agreement", "Bank statements showing each month's rent", "Rent receipts and your parent's PAN"],
    fields: [],
    claimed: false,
    // Rent that makes the whole HRA tax-free: HRA received plus the part of rent that never counts.
    most: (i) => patch(i, "hra", { rentPaid: i.hra.received + percentOf(i.salary.basicDa, rules.oldRegime.hra.value.rentAbovePercent * 100) }),
    step: "rent",
  }
}

const salaryArrears: Entry = (input) => {
  if (input.salary.gross === 0) return null
  return {
    id: "section-89",
    kind: "info",
    risk: "green",
    title: "Got salary arrears for earlier years?",
    summary: "Arrears are taxed this year, often at a higher rate than when you earned them. Relief under section 89 gives back the extra tax.",
    section: "89",
    legalBasis: `Section 89 and rule 21A, ${ACT_1961}`,
    regimes: ["old", "new"],
    conditions: ["Part of this year's salary was for an earlier year (arrears) or paid in advance", "File Form 10E on the income tax portal before your return"],
    documents: ["Form 10E acknowledgement", "Employer's letter showing the arrears and the years they belong to"],
    fields: [],
    claimed: false,
  }
}

export const CATALOG: Entry[] = [
  sec80CRoom,
  healthFamily,
  healthParents,
  rentWithoutHra,
  firstHome,
  preConstruction,
  electricVehicle,
  dependantDisability,
  ownDisability,
  seriousIllness,
  politicalDonation,
  hraWithoutForm16,
  rentToParents,
  salaryArrears,
]
