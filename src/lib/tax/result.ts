/**
 * What the server returns for a tax calculation. Types only, so the browser can use them.
 * All amounts are integer paise.
 */

export type Regime = "old" | "new"

export type LineKind = "income" | "exemption" | "deduction" | "subtotal" | "tax" | "relief" | "paid" | "total"

export type BreakdownLine = {
  key: string
  label: string
  amount: number
  kind: LineKind
  /** Section of the Act, like "80C" or "10(13A)". */
  section?: string
  note?: string
}

export type RegimeResult = {
  regime: Regime
  lines: BreakdownLine[]
  grossTotalIncome: number
  totalDeductions: number
  taxableIncome: number
  /** Tax on the slabs, before rebate, surcharge and cess. */
  slabTax: number
  rebate: number
  surcharge: number
  cess: number
  /** Final tax for the year, rounded under section 288B. */
  totalTax: number
  taxesPaid: number
  /** Positive: still to pay. Negative: refund due. */
  balance: number
}

export type ComputeResult = {
  year: string
  old: RegimeResult
  new: RegimeResult
  recommended: Regime
  /** How much less tax the recommended regime costs. Zero when they're equal. */
  saving: number
  notes: string[]
}
