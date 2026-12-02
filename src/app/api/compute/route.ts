import { ComputeRequestSchema } from "@/lib/tax/input"
import type { ComputeResponse } from "@/lib/tax/suggestions"
import { computeBothRegimes } from "@/server/engine/compute"
import { readBody } from "@/server/http"
import { getRules } from "@/server/rules"
import { findSavings } from "@/server/suggestions/find"

/**
 * Calculates tax under both regimes and finds savings. Stateless: the request carries all
 * the data, nothing is stored, and nothing about the request is logged.
 */
export async function POST(request: Request) {
  const body = await readBody(request, ComputeRequestSchema)
  if (!body.ok) return body.response

  const { year, input, hackerMode } = body.data
  const rules = getRules(year)
  const result = computeBothRegimes(input, rules)
  const response: ComputeResponse = { ...result, suggestions: findSavings(input, rules, result, hackerMode) }
  return Response.json(response)
}
