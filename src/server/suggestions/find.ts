import "server-only"

import type { TaxInput } from "@/lib/tax/input"
import type { ComputeResult } from "@/lib/tax/result"
import type { Suggestion, SuggestionKind } from "@/lib/tax/suggestions"
import { computeBothRegimes, computeOldRegime } from "@/server/engine/compute"
import type { YearRules } from "@/server/rules/types"

import { CATALOG } from "./catalog"

const KIND_ORDER: Record<SuggestionKind, number> = { found: 0, check: 1, info: 2 }

/** The tax you'd actually pay: the cheaper of the two regimes. */
function bestTax(input: TaxInput, rules: YearRules): number {
  const result = computeBothRegimes(input, rules)
  return Math.min(result.old.totalTax, result.new.totalTax)
}

/** The biggest saving a suggestion can show, for sorting. */
function weight(s: Suggestion): number {
  return Math.max(s.savingNow, s.savingUpTo ?? 0, s.oldRegimeUpTo ?? 0)
}

/**
 * Runs every entry of the savings catalogue against the input and measures what each saves
 * by recalculating the tax with and without it.
 *
 * Order: found first, then questions to check, then things worth knowing.
 * Within each group, normal mode puts green before amber. Hacker mode ignores the risk
 * and ranks by rupees only, and never asks for the amber warning.
 */
export function findSavings(input: TaxInput, rules: YearRules, base: ComputeResult, hackerMode: boolean): Suggestion[] {
  const now = Math.min(base.old.totalTax, base.new.totalTax)
  const oldNow = base.old.totalTax

  const suggestions: Suggestion[] = []
  for (const entry of CATALOG) {
    const draft = entry(input, { rules, base })
    if (!draft) continue
    const { without, most, ...rest } = draft

    const withoutInput = without ? without(input) : input
    const before = without ? bestTax(withoutInput, rules) : now
    const oldBefore = without ? computeOldRegime(withoutInput, rules).totalTax : oldNow

    suggestions.push({
      ...rest,
      savingNow: Math.max(0, before - now),
      savingUpTo: most ? Math.max(0, before - bestTax(most(input), rules)) : null,
      oldRegimeUpTo: most ? Math.max(0, oldBefore - computeOldRegime(most(input), rules).totalTax) : null,
      needsWarning: draft.risk === "amber" && draft.kind !== "info" && !hackerMode,
    })
  }

  return suggestions.sort(
    (a, b) =>
      KIND_ORDER[a.kind] - KIND_ORDER[b.kind] ||
      (hackerMode ? 0 : Number(a.risk === "amber") - Number(b.risk === "amber")) ||
      weight(b) - weight(a),
  )
}
