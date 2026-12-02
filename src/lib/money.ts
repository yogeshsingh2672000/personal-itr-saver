/**
 * Money is always stored and calculated as integer paise, never floating-point rupees.
 * Use these helpers whenever an amount is shown to the user or read from user input.
 */

const PAISE_PER_RUPEE = 100
const LAKH = 1_00_000
const CRORE = 1_00_00_000

const wholeRupees = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  maximumFractionDigits: 0,
})

const rupeesAndPaise = new Intl.NumberFormat("en-IN", {
  style: "currency",
  currency: "INR",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})

const shortNumber = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 })

function assertPaise(paise: number): void {
  if (!Number.isSafeInteger(paise)) {
    throw new RangeError(`Expected a whole number of paise, got ${paise}`)
  }
}

/** Whole rupees to paise. For rule values and tests, e.g. `fromRupees(1_50_000)`. */
export function fromRupees(rupees: number): number {
  if (!Number.isSafeInteger(rupees)) {
    throw new RangeError(`Expected whole rupees, got ${rupees}`)
  }
  return rupees * PAISE_PER_RUPEE
}

/** `₹1,23,456`, rounded to the nearest rupee. `₹1,23,456.50` with `showPaise`. */
export function formatINR(paise: number, { showPaise = false } = {}): string {
  assertPaise(paise)
  return (showPaise ? rupeesAndPaise : wholeRupees).format(paise / PAISE_PER_RUPEE)
}

/** Short form for big amounts: `₹12.5 lakh`, `₹1.2 crore`. Smaller amounts use `formatINR`. */
export function formatINRShort(paise: number): string {
  assertPaise(paise)
  const rupees = Math.abs(paise) / PAISE_PER_RUPEE
  const sign = paise < 0 ? "-" : ""
  const round2 = (value: number) => Math.round(value * 100) / 100

  const crores = round2(rupees / CRORE)
  if (crores >= 1) return `${sign}₹${shortNumber.format(crores)} crore`

  const lakhs = round2(rupees / LAKH)
  if (lakhs >= 1) return `${sign}₹${shortNumber.format(lakhs)} lakh`

  return formatINR(paise)
}

/**
 * Reads what a user typed, like `1,23,456.50`, `₹ 1,23,456` or `-500`, into paise.
 * Returns null if it isn't a valid amount. Works on the digits, so no floating-point error.
 */
export function parseINR(input: string): number | null {
  const cleaned = input.replace(/[₹,\s]/g, "")
  const match = /^(-)?(\d+)(?:\.(\d{0,2}))?$/.exec(cleaned)
  if (!match) return null

  const [, minus, whole, fraction = ""] = match
  const paise = Number(whole) * PAISE_PER_RUPEE + Number(fraction.padEnd(2, "0"))
  if (!Number.isSafeInteger(paise)) return null

  return minus && paise !== 0 ? -paise : paise
}
