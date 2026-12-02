"use client"

import { useState } from "react"
import { CircleCheck, Download, HardDriveDownload, Loader2, Upload } from "lucide-react"
import { FileTrigger } from "react-aria-components"
import { z } from "zod"

import { Callout } from "@/components/callout"
import { Button } from "@/components/ui/button"
import { Dialog, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog"
import { Separator } from "@/components/ui/separator"
import { useVault } from "@/components/vault/vault-provider"
import { TAX_YEAR_LABELS, TAX_YEARS } from "@/lib/tax/input"
import { SettingsSchema, YearDataSchema } from "@/lib/vault/data"

/** A backup is a few KB; anything far bigger isn't one. Same limit as the server. */
const MAX_FILE_BYTES = 1_000_000

/** What the server sends back after reading a backup. Checked again here before it touches the vault. */
const ImportResultSchema = z.object({
  years: z.partialRecord(z.enum(TAX_YEARS), YearDataSchema),
  settings: SettingsSchema.optional(),
  imported: z.number(),
  errors: z.array(z.object({ line: z.number(), row: z.string(), reason: z.string() })),
})

type ImportResult = z.infer<typeof ImportResultSchema>

function todayStamp(): string {
  return new Intl.DateTimeFormat("en-CA").format(new Date())
}

function ExportSection() {
  const { session } = useVault()
  const [state, setState] = useState<"idle" | "working" | "done" | "error">("idle")
  if (!session) return null

  const download = async () => {
    setState("working")
    try {
      const response = await fetch("/api/backup/export", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ data: session.data }),
      })
      if (!response.ok) throw new Error(`HTTP ${response.status}`)
      const blob = new Blob([await response.text()], { type: "text/csv;charset=utf-8" })
      const url = URL.createObjectURL(blob)
      const link = document.createElement("a")
      link.href = url
      link.download = `saving-on-itr-${session.userId}-${todayStamp()}.csv`
      document.body.append(link)
      link.click()
      link.remove()
      URL.revokeObjectURL(url)
      setState("done")
    } catch {
      setState("error")
    }
  }

  return (
    <section aria-labelledby="export-heading" className="flex flex-col gap-3">
      <h3 id="export-heading" className="font-medium">
        Download a backup
      </h3>
      <p className="text-muted-foreground">All your years, as a CSV file that opens in Excel.</p>
      <p className="text-sm text-warning">The file isn&apos;t encrypted: anyone who opens it can read your figures.</p>
      <Button size="lg" className="h-10 self-start px-4" onPress={download} isDisabled={state === "working"}>
        {state === "working" ? <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Download aria-hidden="true" />}
        Download CSV
      </Button>
      <p aria-live="polite" className="text-sm">
        {state === "done" && "Downloaded. Keep it somewhere safe."}
        {state === "error" && <span className="text-destructive">Couldn&apos;t make the file. Check your internet connection and try again.</span>}
      </p>
    </section>
  )
}

function ImportSection() {
  const { updateData } = useVault()
  const [state, setState] = useState<
    | { kind: "idle" }
    | { kind: "reading" }
    | { kind: "error"; message: string }
    | { kind: "review"; result: ImportResult; fileName: string }
    | { kind: "done"; imported: number }
  >({ kind: "idle" })

  const read = async (file: File) => {
    if (file.size > MAX_FILE_BYTES) {
      setState({ kind: "error", message: "That file is too big to be a backup from this app (over 1 MB)." })
      return
    }
    setState({ kind: "reading" })
    try {
      const response = await fetch("/api/backup/import", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ csv: await file.text() }),
      })
      const json: unknown = await response.json()
      if (!response.ok) {
        const message = z.object({ error: z.string() }).safeParse(json)
        setState({ kind: "error", message: message.success ? message.data.error : "That file couldn't be read." })
        return
      }
      const parsed = ImportResultSchema.safeParse(json)
      if (!parsed.success) throw new Error("Unexpected reply")
      setState({ kind: "review", result: parsed.data, fileName: file.name })
    } catch {
      setState({ kind: "error", message: "Couldn't read the file. Check your internet connection and try again." })
    }
  }

  const apply = (result: ImportResult) => {
    updateData((current) => ({
      ...current,
      settings: result.settings ?? current.settings,
      years: { ...current.years, ...result.years },
    }))
    setState({ kind: "done", imported: result.imported })
  }

  const years = state.kind === "review" ? (Object.keys(state.result.years) as (keyof typeof TAX_YEAR_LABELS)[]) : []

  return (
    <section aria-labelledby="import-heading" className="flex flex-col gap-3">
      <h3 id="import-heading" className="font-medium">
        Restore from a backup
      </h3>
      <p className="text-muted-foreground">
        Loads a CSV backup into this user. It replaces the data for the years in the file.
      </p>

      {state.kind !== "review" && (
        <FileTrigger
          acceptedFileTypes={[".csv", "text/csv"]}
          onSelect={(files) => {
            const file = files?.[0]
            if (file) void read(file)
          }}
        >
          <Button variant="outline" size="lg" className="h-10 self-start px-4" isDisabled={state.kind === "reading"}>
            {state.kind === "reading" ? <Loader2 aria-hidden="true" className="animate-spin motion-reduce:animate-none" /> : <Upload aria-hidden="true" />}
            Choose CSV file
          </Button>
        </FileTrigger>
      )}

      <div aria-live="polite" className="flex flex-col gap-3">
        {state.kind === "error" && <Callout tone="danger">{state.message}</Callout>}

        {state.kind === "done" && (
          <p className="flex items-center gap-2 text-sm">
            <CircleCheck aria-hidden="true" className="size-4 text-success" />
            Restored {state.imported} values. Your data now matches the backup.
          </p>
        )}

        {state.kind === "review" && (
          <>
            <p className="text-sm">
              <span className="font-medium">{state.fileName}</span>: {state.result.imported} values ready
              {years.length > 0 && <> for {years.map((y) => TAX_YEAR_LABELS[y]).join(", ")}</>}.
            </p>
            {state.result.errors.length > 0 && (
              <Callout tone="warning" title={`${state.result.errors.length} ${state.result.errors.length === 1 ? "row" : "rows"} couldn't be read`}>
                <ul className="mt-1 max-h-48 space-y-1.5 overflow-y-auto pr-1">
                  {state.result.errors.map((error) => (
                    <li key={`${error.line}-${error.row}`}>
                      <span className="font-medium text-foreground">Line {error.line}</span>: {error.reason}
                      <span className="block truncate font-mono text-xs">{error.row}</span>
                    </li>
                  ))}
                </ul>
                <p className="mt-2">These rows will be skipped. Everything else comes in.</p>
              </Callout>
            )}
            <div className="flex flex-wrap gap-2">
              <Button
                size="lg"
                className="h-10 px-4"
                isDisabled={state.result.imported === 0}
                onPress={() => apply(state.result)}
              >
                Replace my data
              </Button>
              <Button variant="outline" size="lg" className="h-10 px-4" onPress={() => setState({ kind: "idle" })}>
                Cancel
              </Button>
            </div>
          </>
        )}
      </div>
    </section>
  )
}

/** The Backup button in the header, with export and import in one dialog. */
export function BackupButton() {
  return (
    <DialogTrigger>
      <Button variant="outline" size="sm">
        <HardDriveDownload aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Backup</span>
      </Button>
      <Dialog className="max-h-[90dvh] overflow-y-auto sm:max-w-md">
        <DialogHeader>
          <DialogTitle>Back up your data</DialogTitle>
          <DialogDescription>
            Your data lives only in this browser. A backup lets you move to another laptop, or start again if you
            forget your passphrase.
          </DialogDescription>
        </DialogHeader>
        <ExportSection />
        <Separator />
        <ImportSection />
      </Dialog>
    </DialogTrigger>
  )
}
