import "server-only"

import type { TaxYearId } from "@/lib/tax/input"

import { FY2025_26 } from "./fy2025-26"
import type { YearRules } from "./types"

const RULES: Record<TaxYearId, YearRules> = {
  "fy2025-26": FY2025_26,
}

export function getRules(year: TaxYearId): YearRules {
  return RULES[year]
}
