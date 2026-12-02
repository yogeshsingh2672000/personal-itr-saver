/**
 * What the savings finder returns. Types and small helpers only, so the browser can use them.
 * The finder itself runs on the server (src/server/suggestions).
 */
import type { TaxInput } from "./input"
import type { ComputeResult, Regime } from "./result"

type Group = "salary" | "hra" | "otherIncome" | "houseProperty" | "deductions" | "taxesPaid"

/** A field inside the input, like "deductions.sec80GGC". */
export type FieldPath = { [G in Group]: `${G}.${keyof TaxInput[G] & string}` }[Group]

/** Green: settled in law. Amber: legal, but the tax department often asks for proof. */
export type RiskTag = "green" | "amber"

/**
 * - found: worked out from what you entered.
 * - check: a question to see whether it applies to you.
 * - info: worth knowing; nothing to enter here.
 */
export type SuggestionKind = "found" | "check" | "info"

type FieldHelpText = { label: string; description?: string; example?: string }

export type SuggestionField =
  | (FieldHelpText & { kind: "money"; path: FieldPath })
  | (FieldHelpText & { kind: "boolean"; path: FieldPath })
  | (FieldHelpText & {
      kind: "choice"
      path: FieldPath
      options: { value: string; title: string; description?: string }[]
    })

export type Suggestion = {
  /** Stable, like "80gg". */
  id: string
  kind: SuggestionKind
  risk: RiskTag
  title: string
  summary: string
  /** Section of the Act, like "80GG". */
  section: string
  /** The legal basis in full, like "Section 80GG and rule 11B, Income Tax Act 1961". */
  legalBasis: string
  /** The regimes it lowers tax in. */
  regimes: Regime[]
  /** Who qualifies. */
  conditions: string[]
  /** What to keep in case the department asks. */
  documents: string[]
  /** For amber ones: why it draws questions. */
  amberReason?: string
  /** What to fill in to claim it. Empty for info cards. */
  fields: SuggestionField[]
  /** What it saves now, with what you've entered (in the cheaper regime). */
  savingNow: number
  /** The most it could save if fully claimed. Null when that depends on amounts we can't guess. */
  savingUpTo: number | null
  /** The most it could save in the old regime alone. */
  oldRegimeUpTo: number | null
  /** You've entered something for it. */
  claimed: boolean
  /** Show the amber warning before claiming. Never in hacker mode. */
  needsWarning: boolean
  /** For info cards: the step where the number goes. */
  step?: string
}

export type ComputeResponse = ComputeResult & { suggestions: Suggestion[] }

export function getPath(input: TaxInput, path: FieldPath): unknown {
  const [group, key] = path.split(".") as [Group, string]
  return (input[group] as Record<string, unknown>)[key]
}

export function setPath(input: TaxInput, path: FieldPath, value: unknown): TaxInput {
  const [group, key] = path.split(".") as [Group, string]
  return { ...input, [group]: { ...input[group], [key]: value } }
}
