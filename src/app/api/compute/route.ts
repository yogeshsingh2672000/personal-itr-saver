import { ComputeRequestSchema } from "@/lib/tax/input"
import { computeBothRegimes } from "@/server/engine/compute"
import { getRules } from "@/server/rules"

/**
 * Calculates tax under both regimes. Stateless: the request carries all the data, nothing
 * is stored, and nothing about the request is logged.
 */
export async function POST(request: Request) {
  let body: unknown
  try {
    body = await request.json()
  } catch {
    return Response.json({ error: "The request wasn't valid JSON." }, { status: 400 })
  }

  const parsed = ComputeRequestSchema.safeParse(body)
  if (!parsed.success) {
    return Response.json(
      {
        error: "Some values aren't valid.",
        issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
      },
      { status: 400 },
    )
  }

  const { year, input } = parsed.data
  return Response.json(computeBothRegimes(input, getRules(year)))
}
