import { z } from "zod"

import { VaultDataSchema } from "@/lib/vault/data"
import { buildBackupCsv } from "@/server/backup/csv"
import { readBody } from "@/server/http"

const ExportRequestSchema = z.object({ data: VaultDataSchema })

/** Turns the user's data into a readable CSV. Nothing is stored; the file goes straight back. */
export async function POST(request: Request) {
  const body = await readBody(request, ExportRequestSchema)
  if (!body.ok) return body.response

  return new Response(buildBackupCsv(body.data.data, new Date()), {
    headers: { "content-type": "text/csv; charset=utf-8", "cache-control": "no-store" },
  })
}
