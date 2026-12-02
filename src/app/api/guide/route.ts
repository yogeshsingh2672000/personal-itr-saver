import { GuideRequestSchema } from "@/lib/tax/guide"
import { buildItr1Guide } from "@/server/guide/itr1"
import { readBody } from "@/server/http"
import { getRules } from "@/server/rules"

/** Today's date in India, as YYYY-MM-DD. Deadlines end at midnight IST. */
function todayInIndia(): string {
  return new Intl.DateTimeFormat("en-CA", { timeZone: "Asia/Kolkata" }).format(new Date())
}

/** Builds the screen-by-screen ITR-1 guide. Stateless: nothing is stored or logged. */
export async function POST(request: Request) {
  const body = await readBody(request, GuideRequestSchema)
  if (!body.ok) return body.response

  const { year, input, regime, revising } = body.data
  return Response.json(buildItr1Guide(input, getRules(year), { regime, revising, today: todayInIndia() }))
}
