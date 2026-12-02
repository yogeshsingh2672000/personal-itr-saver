import "server-only"

import type { z } from "zod"

/** Vercel accepts about 4.5 MB per request. Stay under it with a friendly message. */
export const MAX_REQUEST_BYTES = 4 * 1024 * 1024

export type BodyResult<T> = { ok: true; data: T } | { ok: false; response: Response }

/**
 * Reads a JSON body and validates it against a schema. Errors say what's wrong without
 * echoing the values back, so nothing personal ends up in a log or an error report.
 */
export async function readBody<S extends z.ZodType>(
  request: Request,
  schema: S,
  maxBytes = MAX_REQUEST_BYTES,
): Promise<BodyResult<z.output<S>>> {
  const declared = Number(request.headers.get("content-length") ?? 0)
  if (declared > maxBytes) return { ok: false, response: tooLarge(maxBytes) }

  const text = await request.text()
  if (new TextEncoder().encode(text).length > maxBytes) return { ok: false, response: tooLarge(maxBytes) }

  let body: unknown
  try {
    body = JSON.parse(text)
  } catch {
    return { ok: false, response: Response.json({ error: "The request wasn't valid JSON." }, { status: 400 }) }
  }

  const parsed = schema.safeParse(body)
  if (!parsed.success) {
    return {
      ok: false,
      response: Response.json(
        {
          error: "Some values aren't valid.",
          issues: parsed.error.issues.map((issue) => ({ path: issue.path.join("."), message: issue.message })),
        },
        { status: 400 },
      ),
    }
  }
  return { ok: true, data: parsed.data }
}

function tooLarge(maxBytes: number): Response {
  const mb = (maxBytes / (1024 * 1024)).toFixed(0)
  return Response.json({ error: `That's too big to send. Keep it under ${mb} MB.` }, { status: 413 })
}
