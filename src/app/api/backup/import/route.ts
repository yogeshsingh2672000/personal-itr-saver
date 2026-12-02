import { z } from "zod"

import { BackupFileError, readBackupCsv } from "@/server/backup/csv"
import { readBody } from "@/server/http"

/** A backup is a few KB. 1 MB leaves plenty of room for many years. */
const MAX_CSV_CHARS = 1_000_000

const ImportRequestSchema = z.object({
  csv: z.string().max(MAX_CSV_CHARS, "The file is too big to be a backup from this app."),
})

/** Reads a CSV backup and reports every row it couldn't use. Nothing is stored. */
export async function POST(request: Request) {
  const body = await readBody(request, ImportRequestSchema)
  if (!body.ok) return body.response

  try {
    return Response.json(readBackupCsv(body.data.csv), { headers: { "cache-control": "no-store" } })
  } catch (error) {
    if (error instanceof BackupFileError) return Response.json({ error: error.message }, { status: 422 })
    throw error
  }
}
