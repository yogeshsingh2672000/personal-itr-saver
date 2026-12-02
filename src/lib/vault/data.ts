import { z } from "zod"

import { emptyTaxInput, TAX_YEARS, TaxInputSchema, type TaxYearId } from "@/lib/tax/input"

/**
 * The decrypted contents of one user's vault. Bump VAULT_SCHEMA_VERSION and add a
 * migration in `migrate` whenever this shape changes.
 *
 * Version history:
 * 1. First version: input and step per year.
 * 2. Adds settings (hacker mode), savings the user opened, filing-guide progress,
 *    and new input fields (80GG, 80DD, 80DDB, 80U, 80EEA, 80EEB, 80GGC, spouse's age).
 */
export const VAULT_SCHEMA_VERSION = 2

export const REGIMES = ["old", "new"] as const

export const YearDataSchema = z.object({
  input: TaxInputSchema,
  /** The step the user was last on, so they come back to the same place. */
  step: z.string().optional(),
  updatedAt: z.string(),
  /** Savings-finder cards the user chose to claim (after any warning). */
  openedSuggestions: z.array(z.string()),
  guide: z.object({
    /** Screens of the filing guide the user ticked off. */
    done: z.array(z.string()),
    /** The regime the guide is written for. Unset: the cheaper one. */
    regime: z.enum(REGIMES).optional(),
    /** Revising a return already filed, rather than filing for the first time. */
    revising: z.boolean(),
  }),
})

export const SettingsSchema = z.object({
  /** Rank savings by rupees only and skip the warning on often-questioned claims. */
  hackerMode: z.boolean(),
})

export const VaultDataSchema = z.object({
  schemaVersion: z.literal(VAULT_SCHEMA_VERSION),
  settings: SettingsSchema,
  years: z.partialRecord(z.enum(TAX_YEARS), YearDataSchema),
})

export type YearData = z.infer<typeof YearDataSchema>
export type VaultData = z.infer<typeof VaultDataSchema>
export type Settings = z.infer<typeof SettingsSchema>

export function emptySettings(): Settings {
  return { hackerMode: false }
}

export function emptyVaultData(): VaultData {
  return { schemaVersion: VAULT_SCHEMA_VERSION, settings: emptySettings(), years: {} }
}

export function emptyYearData(): YearData {
  return {
    input: emptyTaxInput(),
    updatedAt: new Date().toISOString(),
    openedSuggestions: [],
    guide: { done: [], revising: false },
  }
}

export function getYear(data: VaultData, year: TaxYearId): YearData {
  return data.years[year] ?? emptyYearData()
}

export class VaultDataError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "VaultDataError"
  }
}

function isPlainObject(value: unknown): value is Record<string, unknown> {
  return typeof value === "object" && value !== null && !Array.isArray(value)
}

/**
 * Fills in anything missing from `value` with `defaults`, recursively.
 * Keeps every value that's already there, so nothing the user entered is lost.
 */
export function withDefaults<T>(defaults: T, value: unknown): T {
  if (!isPlainObject(defaults) || !isPlainObject(value)) return (value === undefined ? defaults : value) as T
  const merged: Record<string, unknown> = { ...value }
  for (const [key, fallback] of Object.entries(defaults)) {
    merged[key] = withDefaults(fallback, value[key])
  }
  return merged as T
}

/** Version 1 to 2: new settings, per-year savings and guide state, and new input fields. */
function migrateV1(raw: Record<string, unknown>): unknown {
  const years: Record<string, unknown> = {}
  for (const [year, data] of Object.entries(isPlainObject(raw.years) ? raw.years : {})) {
    years[year] = withDefaults(emptyYearData(), data)
  }
  return { schemaVersion: 2, settings: emptySettings(), years }
}

function migrate(raw: unknown): unknown {
  if (!isPlainObject(raw)) return raw
  let current: unknown = raw
  if (raw.schemaVersion === 1) current = migrateV1(raw)
  return current
}

/** Parses decrypted JSON, running migrations for older versions first. */
export function parseVaultData(json: string): VaultData {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new VaultDataError("Your saved data couldn't be read.")
  }
  if (isPlainObject(raw) && typeof raw.schemaVersion === "number" && raw.schemaVersion > VAULT_SCHEMA_VERSION) {
    throw new VaultDataError("Your saved data was made by a newer version of this app. Reload the page to update.")
  }
  const result = VaultDataSchema.safeParse(migrate(raw))
  if (!result.success) {
    throw new VaultDataError("Your saved data is in a format this version can't read.")
  }
  return result.data
}
