import "server-only"

import { formatINR } from "@/lib/money"
import type { Guide, GuideScreen, GuideValue } from "@/lib/tax/guide"
import type { TaxInput } from "@/lib/tax/input"
import type { BreakdownLine, Regime, RegimeResult } from "@/lib/tax/result"
import { computeBothRegimes } from "@/server/engine/compute"
import type { YearRules } from "@/server/rules/types"

/**
 * Screen-by-screen instructions for filing ITR-1 on the income tax portal, with the values
 * to enter. Labels follow the AY 2026-27 ITR-1 user manual, schema v1.1 and validation rules.
 * The portal's wording can shift a little each year, so the guide says so.
 */

const DATE = new Intl.DateTimeFormat("en-IN", { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" })

function longDate(iso: string): string {
  return DATE.format(new Date(`${iso}T00:00:00Z`))
}

/** Whole rupees without commas: what the portal's boxes take. */
function copyRupees(paise: number): string {
  return String(Math.round(paise / 100))
}

function money(label: string, paise: number, note?: string): GuideValue {
  return { label, value: paise, copy: copyRupees(paise), note }
}

function choice(label: string, value: string, note?: string): GuideValue {
  return { label, value, copy: value, note }
}

function amountOf(lines: BreakdownLine[], key: string): number {
  return Math.abs(lines.find((line) => line.key === key)?.amount ?? 0)
}

type Filing = Guide["filing"]

function filingStatus(rules: YearRules, today: string, revising: boolean, totalIncome: number): Filing {
  const f = rules.filing.value
  const fee = (limits: { incomeLimit: number; small: number; large: number }) =>
    totalIncome <= limits.incomeLimit ? limits.small : limits.large

  if (revising) {
    const open = today <= f.revisedBy
    const lateRevision = today >= f.revisionFee.from
    return {
      section: "139(5)",
      portalOption: "139(5)-Revised",
      deadline: f.revisedBy,
      open,
      oldRegimeAllowed: true,
      fee: open && lateRevision ? fee(f.revisionFee) : 0,
      message: open
        ? `You can revise your return until ${longDate(f.revisedBy)}.` +
          (lateRevision
            ? ` Revising now carries a fee of ${formatINR(fee(f.revisionFee))} (section 234-I).`
            : ` There's no fee if you revise by ${longDate(f.belatedBy)}; after that a fee applies (section 234-I).`) +
          ` Keep the same regime as your original return: the old regime only if you chose it in a return filed by ${longDate(f.dueDate)}.`
        : `The last day to revise was ${longDate(f.revisedBy)}. An updated return (ITR-U) may still be possible, but this guide doesn't cover it.`,
    }
  }

  if (today <= f.dueDate) {
    return {
      section: "139(1)",
      portalOption: "139(1)-On or before due date",
      deadline: f.dueDate,
      open: true,
      oldRegimeAllowed: true,
      fee: 0,
      message: `File by ${longDate(f.dueDate)} to file on time. That's also the last day you can choose the old regime.`,
    }
  }

  if (today <= f.belatedBy) {
    return {
      section: "139(4)",
      portalOption: "139(4)-Belated",
      deadline: f.belatedBy,
      open: true,
      oldRegimeAllowed: false,
      fee: fee(f.lateFee),
      message:
        `The on-time deadline (${longDate(f.dueDate)}) has passed. You can still file a late (belated) return until ${longDate(f.belatedBy)}. ` +
        `A late return must use the new regime, and has a late fee of ${formatINR(fee(f.lateFee))} (section 234F). ` +
        "If you owe tax, the portal also adds interest for the delay (section 234A).",
    }
  }

  return {
    section: "139(4)",
    portalOption: "139(4)-Belated",
    deadline: f.belatedBy,
    open: false,
    oldRegimeAllowed: false,
    fee: fee(f.lateFee),
    message: `The last day for a late return was ${longDate(f.belatedBy)}. An updated return (ITR-U) may still be possible, but this guide doesn't cover it.`,
  }
}

function eligibility(regime: RegimeResult, rules: YearRules) {
  const f = rules.filing.value
  const reasons: string[] = []
  if (regime.taxableIncome > f.itr1IncomeLimit) {
    reasons.push(`Your total income is over ${formatINR(f.itr1IncomeLimit)}, so ITR-1 can't be used. You'll need ITR-2, which this guide doesn't cover yet.`)
  }
  const checklist = [
    "You lived in India for the year (resident, and not 'not ordinarily resident')",
    `Your total income is up to ${formatINR(f.itr1IncomeLimit)}`,
    `You have at most ${f.itr1HouseProperties} houses, and no losses to carry forward`,
    "You weren't a director of a company, and didn't hold unlisted shares",
    "You have no foreign assets, foreign bank accounts or foreign income",
    `You didn't sell shares or funds at a short-term gain (a long-term gain on listed shares up to ${formatINR(f.itr1LtcgLimit)} is fine)`,
    `No business or freelance income, and agricultural income of ${formatINR(f.itr1AgriculturalLimit)} or less`,
  ]
  return { eligible: reasons.length === 0, reasons, checklist }
}

function beforeYouStart(input: TaxInput, regime: Regime): GuideScreen {
  const d = input.deductions
  const steps = [
    "Keep these open: Form 16 from your employer, your AIS and Form 26AS (both on the portal under Services), and your bank's interest certificates.",
    "Check your refund bank account is pre-validated: Profile > My Bank Account on the portal.",
  ]
  const tips: string[] = []
  if (regime === "old" && d.claim80GG && input.hra.received === 0 && input.hra.rentPaid > 0) {
    steps.push("File Form 10BA first (e-File > Income Tax Forms > File Income Tax Forms). Your return needs its acknowledgement number to claim 80GG.")
  }
  if (regime === "old" && (d.dependentDisability !== "none" || d.selfDisability !== "none")) {
    steps.push("Have the Form 10-IA acknowledgement number and the UDID (disability ID) ready. The 80DD and 80U schedules ask for them.")
  }
  tips.push("Got salary arrears for earlier years? File Form 10E (e-File > Income Tax Forms) before your return to claim relief under section 89.")
  return { id: "before", title: "Before you start", steps, values: [], tips }
}

function startScreen(rules: YearRules): GuideScreen {
  const ay = rules.filing.value.assessmentYear
  return {
    id: "start",
    title: "Start the return",
    where: "e-File > Income Tax Returns > File Income Tax Return",
    steps: [
      "Log in at incometax.gov.in with your PAN and password.",
      "Go to e-File > Income Tax Returns > File Income Tax Return.",
      `Pick Assessment Year ${ay} and the mode Online, then click Continue.`,
      "Click Start New Filing (or Resume Filing to continue a saved draft).",
      "Choose Individual as your status, then Proceed.",
      "Pick ITR-1 from the list and click Proceed with ITR-1, then Let's Get Started.",
      "Tick your reason for filing. Most people pick 'taxable income is more than the basic exemption limit'. Then Continue.",
    ],
    values: [choice("Assessment Year", ay), choice("Mode of filing", "Online"), choice("Status", "Individual"), choice("ITR form", "ITR-1")],
    tips: ["The portal pre-fills a lot from your employer and bank. At each section, check the numbers against the ones below, then click Confirm."],
  }
}

function personalScreen(input: TaxInput, filing: Filing, regime: Regime): GuideScreen {
  const values: GuideValue[] = [
    choice("Filed u/s", filing.portalOption),
    choice(
      'Do you wish to exercise the option u/s 115BAC(6) of Opting out of new tax regime? (default is "No")',
      regime === "old" ? "Yes" : "No",
      regime === "old" ? "Yes means you use the old regime." : "No means you stay in the new regime.",
    ),
    choice("Nature of employment", input.salary.governmentEmployer ? "Central Govt or State Govt (whichever is yours)" : "Others (or PSU, if yours is one)"),
  ]
  const steps = [
    "Check your name, address and contact details. Fix anything wrong.",
    "Under Filing Type Details, pick the filing section and answer the regime question as shown below.",
    "Under Bank Details, keep every account you held in the year (not dormant ones), and tick one for the refund.",
    "Click Confirm.",
  ]
  if (filing.section === "139(5)") {
    steps.splice(2, 0, "For a revised return, enter the 15-digit acknowledgement number and the filing date of your original return.")
  }
  return { id: "personal", title: "Personal information", where: "Personal Information", steps, values, tips: [] }
}

function incomeScreen(input: TaxInput, result: RegimeResult, regime: Regime, rules: YearRules): GuideScreen {
  const lines = result.lines
  const s = input.salary
  const values: GuideValue[] = [
    money(
      "Salary as per section 17(1) + Value of perquisites 17(2) + Profit in lieu of salary 17(3)",
      s.gross,
      "Form 16 pre-fills these three boxes. Together they should add up to this.",
    ),
  ]
  const steps = [
    "Open the Salary section and check the three salary boxes against Form 16.",
    "Under 'Less allowances to the extent exempt u/s 10', add one row per allowance shown below.",
  ]

  const hra = amountOf(lines, "hra")
  if (regime === "old" && hra > 0) {
    const metro = rules.oldRegime.hra.value.metroCities.includes(input.hra.city)
    values.push(
      money("Exempt allowance: 10(13A) Allowance to meet expenditure incurred on house rent", hra, "Choosing this opens the HRA details below."),
      choice("HRA details: Place of work", metro ? "Metro" : "Non-Metro"),
      money("HRA details: Actual HRA received", input.hra.received),
      money("HRA details: Actual rent paid", input.hra.rentPaid),
      money("HRA details: Basic salary + DA", s.basicDa, "If the portal asks for basic and DA separately, split this using your payslip."),
    )
  }
  if (regime === "old" && s.lta > 0) values.push(money("Exempt allowance: 10(5) Leave travel concession", s.lta))
  if (regime === "old" && s.otherExemptOldRegime > 0) {
    values.push(money("Exempt allowance: the matching section 10 option (for example 10(14)(i) or 10(14)(ii))", s.otherExemptOldRegime))
  }
  if (s.exemptBothRegimes > 0) {
    values.push(money("Exempt allowance: 10(10) gratuity or 10(10AA) leave encashment", Math.min(s.exemptBothRegimes, s.gross)))
  }
  values.push(money("Standard deduction u/s 16(ia)", amountOf(lines, "standardDeduction")))
  values.push(
    money(
      "Professional tax u/s 16(iii)",
      regime === "old" ? amountOf(lines, "professionalTax") : 0,
      regime === "new" ? "Must be 0 in the new regime." : undefined,
    ),
  )

  const homeLoan = amountOf(lines, "homeLoan")
  if (regime === "old" && homeLoan > 0) {
    steps.push("Under House Property, add your house as Self-occupied and fill the loan details (lender, account number, sanction date, loan amount, amount outstanding) from your bank's certificate.")
    values.push(money("House property: Interest payable on borrowed capital u/s 24(b)", homeLoan))
  }

  const o = input.otherIncome
  steps.push("Under Income from Other Sources, add one row per type of income shown below.")
  if (o.savingsInterest > 0) values.push(money("Other sources: Interest from Saving Account", o.savingsInterest))
  if (o.depositInterest > 0) values.push(money("Other sources: Interest from Deposit (Bank/Post Office/Cooperative Society)", o.depositInterest))
  if (o.dividends > 0) values.push(money("Other sources: Dividend", o.dividends, "The portal also asks how much came in each quarter. AIS shows the dates."))
  if (o.other > 0) {
    values.push(money("Other sources: Interest from Income Tax Refund, or Any Other", o.other, "Pick the option that matches what it was."))
  }
  steps.push("Click Confirm.")

  return {
    id: "income",
    title: "Gross total income",
    where: "Gross Total Income",
    steps,
    values,
    tips: ["Your AIS lists interest and dividends. If the portal's pre-filled figures are higher than ours, use the AIS figures: the department already knows about them."],
  }
}

const DEDUCTION_HELP: Record<string, { label: string; note?: string }> = {
  "80C": { label: "80C", note: "Add a row for each payment, with its policy or document number. Pension plans go under 80CCC and your own NPS under 80CCD(1) if you have them." },
  "80CCD(1B)": { label: "80CCD(1B)", note: "Needs your NPS account number (PRAN)." },
  "80CCD(2)": { label: "80CCD(2)" },
  "80D": { label: "80D: you, your spouse and children", note: "Fill the 80D schedule: insurer, policy number, premium, and any check-up or medical bills." },
  "80D-parents": { label: "80D: parents", note: "In the same 80D schedule, in the parents' part." },
  "80DD": { label: "80DD", note: "Needs the dependant's details, the Form 10-IA acknowledgement number and the UDID." },
  "80DDB": { label: "80DDB", note: "Pick the illness and whether the patient is a senior citizen." },
  "80E": { label: "80E", note: "Add the loan details from your lender's certificate." },
  "80EEA": { label: "80EEA", note: "Add the loan details. The house's stamp duty value must be ₹45 lakh or less." },
  "80EEB": { label: "80EEB", note: "Add the loan details and the vehicle's registration number." },
  "80G": { label: "80G", note: "Add each donation in the matching category with the charity's name, PAN, address and payment details (from the receipt)." },
  "80GGC": { label: "80GGC", note: "Add each donation: date, amount, transaction reference, IFSC, and the party's name and PAN." },
  "80GG": { label: "80GG", note: "Enter the Form 10BA acknowledgement number." },
  "80TTA": { label: "80TTA" },
  "80TTB": { label: "80TTB" },
  "80U": { label: "80U", note: "Needs the Form 10-IA acknowledgement number and the UDID." },
}

function deductionsScreen(result: RegimeResult, regime: Regime): GuideScreen {
  const values: GuideValue[] = []
  for (const line of result.lines) {
    if (!line.key.startsWith("ded-") || line.amount === 0) continue
    const key = line.key.slice(4)
    const help = DEDUCTION_HELP[key] ?? { label: key }
    values.push(money(`Section ${help.label}`, Math.abs(line.amount), help.note))
  }
  return {
    id: "deductions",
    title: "Deductions",
    where: "Total Deductions",
    steps: [
      regime === "new"
        ? "In the new regime the portal shows only 80CCD(2) and 80CCH. Fill 80CCD(2) if your employer paid into your NPS."
        : "Tick each section below, fill its schedule, and check the total.",
      "Click Confirm.",
    ],
    values,
    tips:
      values.length === 0
        ? ["Nothing to claim here in this regime. Just check that the section is empty and confirm."]
        : ["The portal applies each section's limit itself. If its total differs from ours, check the schedules for typos."],
  }
}

function taxPaidScreen(input: TaxInput): GuideScreen {
  const t = input.taxesPaid
  return {
    id: "taxes-paid",
    title: "Tax paid",
    where: "Tax Paid",
    steps: [
      "Check the TDS on salary tab against Form 16 Part A. It comes pre-filled from your employer's filings.",
      "Check the TDS other than salary and TCS tabs against Form 26AS.",
      "If you paid tax yourself, check the Advance/Self-Assessment Tax tab: BSR code, date of deposit, challan serial number and amount, from your challan receipt.",
      "Click Confirm.",
    ],
    values: [
      money("TDS on salary (total)", t.tdsSalary),
      money("TDS other than salary, and TCS (total)", t.tdsOther),
      money("Advance tax and self-assessment tax (total)", t.advanceTax),
    ],
    tips: ["If a TDS entry is missing, don't add it by hand unless it's in Form 26AS. Ask whoever deducted it to file their TDS return."],
  }
}

function liabilityScreen(result: RegimeResult, filing: Filing, rules: YearRules): GuideScreen {
  const steps = ["Compare the portal's total tax with ours below. Small differences of a few rupees come from rounding."]
  const values: GuideValue[] = [
    money("Total tax (before any late fee or interest)", result.totalTax),
    money("Taxes already paid", result.taxesPaid),
  ]
  if (filing.fee > 0) {
    values.push(money(filing.section === "139(5)" ? "Fee u/s 234-I" : "Fee u/s 234F", filing.fee))
  }
  if (result.balance > 0 || filing.fee > 0) {
    steps.push(
      "If there's an amount payable, click Pay Now. On e-Pay Tax, pick 'Income Tax Act 1961', then New Payment > Income Tax > Proceed.",
      `Choose Assessment Year ${rules.filing.value.assessmentYear} and 'Self-Assessment Tax (300)', fill the amount, and pay by net banking, UPI or card.`,
      "Click Back to Return Filing and check the payment now shows under Tax Paid. If it doesn't, add it from the challan receipt.",
    )
    values.push(money("Tax to pay before filing (more if the portal adds interest or a fee)", Math.max(0, result.balance) + filing.fee))
  } else if (result.balance < 0) {
    values.push(money("Refund due", -result.balance, "It's paid into the bank account you ticked for refunds."))
  }
  steps.push("Click Proceed.")
  const tips = filing.fee > 0 ? ["There's no late fee if your income is below the level where filing is required. The portal works this out."] : []
  return { id: "liability", title: "Total tax and payment", where: "Total Tax Liability", steps, values, tips }
}

function submitScreen(rules: YearRules): GuideScreen {
  const days = rules.filing.value.verifyWithinDays
  return {
    id: "submit",
    title: "Submit and e-verify",
    where: "Preview and Submit Your Return",
    steps: [
      "Tick the declaration and click Proceed to Validation. Fix anything the portal flags.",
      "Click Preview to check everything once more, then Proceed to Verification.",
      "Choose e-Verify Now and use Aadhaar OTP (easiest), net banking, or a bank or demat account's EVC.",
      "Download the acknowledgement (ITR-V) and keep it with this year's papers.",
    ],
    values: [],
    tips: [`You must e-verify within ${days} days of submitting. If you don't, the return doesn't count as filed.`],
  }
}

/** Builds the guide. `today` is an ISO date (YYYY-MM-DD) so tests can pin it. */
export function buildItr1Guide(
  input: TaxInput,
  rules: YearRules,
  options: { regime?: Regime; revising: boolean; today: string },
): Guide {
  const both = computeBothRegimes(input, rules)
  const cheaper: Regime = both.recommended
  let regime: Regime = options.regime ?? cheaper
  // Whether the old regime is allowed depends only on the date; the fee depends on the income.
  const oldRegimeAllowed = filingStatus(rules, options.today, options.revising, 0).oldRegimeAllowed

  let regimeNote: string | undefined
  if (!oldRegimeAllowed && regime === "old") {
    regime = "new"
    regimeNote = "A late return must use the new regime, so this guide uses it."
  } else if (regime !== cheaper && both.saving > 0) {
    regimeNote = `The ${cheaper} regime would cost ${formatINR(both.saving)} less.`
  }

  const result = both[regime]
  const filing = filingStatus(rules, options.today, options.revising, result.taxableIncome)
  const { eligible, reasons, checklist } = eligibility(result, rules)

  return {
    form: "ITR-1",
    eligible,
    ineligibleReasons: reasons,
    eligibilityChecklist: checklist,
    filing,
    regime,
    regimeNote,
    totals: { totalTax: result.totalTax, taxesPaid: result.taxesPaid, balance: result.balance },
    screens: [
      beforeYouStart(input, regime),
      startScreen(rules),
      personalScreen(input, filing, regime),
      incomeScreen(input, result, regime, rules),
      deductionsScreen(result, regime),
      taxPaidScreen(input),
      liabilityScreen(result, filing, rules),
      submitScreen(rules),
    ],
  }
}
