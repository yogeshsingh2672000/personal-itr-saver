import { z } from "zod"

import { emptyTaxInput, TAX_YEARS, TaxInputSchema, type TaxYearId } from "@/lib/tax/input"

/**
 * The decrypted contents of one user's vault. Bump VAULT_SCHEMA_VERSION and add a
 * migration in `parseVaultData` whenever this shape changes.
 */
export const VAULT_SCHEMA_VERSION = 1

const YearDataSchema = z.object({
  input: TaxInputSchema,
  /** The step the user was last on, so they come back to the same place. */
  step: z.string().optional(),
  updatedAt: z.string(),
})

export const VaultDataSchema = z.object({
  schemaVersion: z.literal(VAULT_SCHEMA_VERSION),
  years: z.partialRecord(z.enum(TAX_YEARS), YearDataSchema),
})

export type YearData = z.infer<typeof YearDataSchema>
export type VaultData = z.infer<typeof VaultDataSchema>

export function emptyVaultData(): VaultData {
  return { schemaVersion: VAULT_SCHEMA_VERSION, years: {} }
}

export function emptyYearData(): YearData {
  return { input: emptyTaxInput(), updatedAt: new Date().toISOString() }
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

/** Parses decrypted JSON, running migrations for older versions first. */
export function parseVaultData(json: string): VaultData {
  let raw: unknown
  try {
    raw = JSON.parse(json)
  } catch {
    throw new VaultDataError("Your saved data couldn't be read.")
  }
  const result = VaultDataSchema.safeParse(raw)
  if (!result.success) {
    throw new VaultDataError("Your saved data is in a format this version can't read.")
  }
  return result.data
}
