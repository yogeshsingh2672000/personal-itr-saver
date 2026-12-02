/**
 * The screen-by-screen filing guide. Types only, so the browser can use them.
 * The guide is built on the server (src/server/guide).
 */
import { z } from "zod"

import { TAX_YEARS, TaxInputSchema } from "./input"
import type { Regime } from "./result"

export const GuideRequestSchema = z.object({
  year: z.enum(TAX_YEARS),
  input: TaxInputSchema,
  /** The regime to file in. Unset: the cheaper one. */
  regime: z.enum(["old", "new"]).optional(),
  /** Revising a return already filed. */
  revising: z.boolean(),
})

export type GuideRequest = z.infer<typeof GuideRequestSchema>

/** One value to type into the portal. */
export type GuideValue = {
  /** The portal's own label for the field. */
  label: string
  /** Paise for amounts; text for choices. */
  value: number | string
  /** What to paste: whole rupees without commas for amounts. */
  copy: string
  note?: string
}

export type GuideScreen = {
  /** Stable id, used to tick the screen off. */
  id: string
  title: string
  /** Where it is on the portal, like "Gross Total Income > Salary". */
  where?: string
  steps: string[]
  values: GuideValue[]
  tips: string[]
}

export type FilingSection = "139(1)" | "139(4)" | "139(5)"

export type Guide = {
  form: "ITR-1"
  /** False when ITR-1 can't be used, with the reasons. */
  eligible: boolean
  ineligibleReasons: string[]
  /** Things that rule ITR-1 out, for the user to check. */
  eligibilityChecklist: string[]
  filing: {
    section: FilingSection
    /** The portal's option, like "139(4)-Belated". */
    portalOption: string
    deadline: string
    /** False once a return can't be filed at all this way. */
    open: boolean
    oldRegimeAllowed: boolean
    /** Late fee (234F) or revision fee (234-I), in paise. */
    fee: number
    message: string
  }
  regime: Regime
  /** Why the regime differs from the one asked for, if it does. */
  regimeNote?: string
  totals: { totalTax: number; taxesPaid: number; balance: number }
  screens: GuideScreen[]
}
