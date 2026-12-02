import "server-only"

import { z } from "zod"

import { parseINR } from "@/lib/money"
import { TAX_YEARS, TaxInputSchema, type TaxInput, type TaxYearId } from "@/lib/tax/input"
import { emptyYearData, REGIMES, type Settings, type VaultData, type YearData } from "@/lib/vault/data"

/**
 * CSV backup: one row per value, `tax_year, section, field, value`.
 *
 * The second row carries the format version so old backups still import. Bump
 * CSV_FORMAT_VERSION only when old files would be read wrongly; adding fields doesn't need it,
 * because missing fields simply keep their empty values.
 *
 * Amounts are written in rupees with two decimals (1375000.00) so Excel shows them as numbers.
 * On import, every row is checked and every bad row is reported. Nothing is dropped silently.
 */

export const CSV_FORMAT_VERSION = 1
const HEADER = ["tax_year", "section", "field", "value"] as const
/** Rows that apply to the whole backup rather than one year. */
const ALL_YEARS = "all"
/** Top-level input values that aren't inside a group, like ageGroup. */
const GENERAL = "general"
const ID_PATTERN = /^[a-z0-9-]{1,40}$/

type FieldKind = { type: "money" } | { type: "boolean" } | { type: "choice"; options: readonly string[] }

/** Every input field, found by reading the input schema, so new fields are backed up automatically. */
const INPUT_FIELDS: Map<string, { group: string | null; key: string; kind: FieldKind }> = (() => {
  const fields = new Map<string, { group: string | null; key: string; kind: FieldKind }>()
  const kindOf = (schema: z.ZodType): FieldKind => {
    if (schema instanceof z.ZodNumber) return { type: "money" }
    if (schema instanceof z.ZodBoolean) return { type: "boolean" }
    if (schema instanceof z.ZodEnum) return { type: "choice", options: schema.options as readonly string[] }
    throw new Error("The CSV backup doesn't know how to store this field type yet.")
  }
  for (const [name, schema] of Object.entries(TaxInputSchema.shape)) {
    if (schema instanceof z.ZodObject) {
      for (const [key, inner] of Object.entries(schema.shape as Record<string, z.ZodType>)) {
        fields.set(`${name}.${key}`, { group: name, key, kind: kindOf(inner) })
      }
    } else {
      fields.set(`${GENERAL}.${name}`, { group: null, key: name, kind: kindOf(schema as z.ZodType) })
    }
  }
  return fields
})()

// ---------- Writing ----------

function rupees(paise: number): string {
  return `${Math.floor(paise / 100)}.${String(paise % 100).padStart(2, "0")}`
}

function cell(value: string): string {
  return /[",\r\n]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value
}

function yesNo(value: boolean): string {
  return value ? "yes" : "no"
}

function inputRows(year: TaxYearId, input: TaxInput): string[][] {
  const rows: string[][] = []
  for (const [id, field] of INPUT_FIELDS) {
    const [section] = id.split(".")
    const value = field.group
      ? (input[field.group as keyof TaxInput] as Record<string, unknown>)[field.key]
      : input[field.key as keyof TaxInput]
    const text =
      field.kind.type === "money" ? rupees(value as number) : field.kind.type === "boolean" ? yesNo(value as boolean) : String(value)
    rows.push([year, section, field.key, text])
  }
  return rows
}

/** Builds the backup file. Starts with a byte-order mark so Excel reads it as UTF-8. */
export function buildBackupCsv(data: VaultData, exportedAt: Date): string {
  const rows: string[][] = [
    [...HEADER],
    [ALL_YEARS, "backup", "format_version", String(CSV_FORMAT_VERSION)],
    [ALL_YEARS, "backup", "exported_at", exportedAt.toISOString()],
    [ALL_YEARS, "settings", "hacker_mode", yesNo(data.settings.hackerMode)],
  ]
  for (const year of TAX_YEARS) {
    const y = data.years[year]
    if (!y) continue
    rows.push(...inputRows(year, y.input))
    if (y.step) rows.push([year, "progress", "step", y.step])
    rows.push([year, "progress", "updated_at", y.updatedAt])
    for (const id of y.openedSuggestions) rows.push([year, "savings_opened", id, "yes"])
    if (y.guide.regime) rows.push([year, "guide", "regime", y.guide.regime])
    rows.push([year, "guide", "revising", yesNo(y.guide.revising)])
    for (const id of y.guide.done) rows.push([year, "guide_done", id, "yes"])
  }
  return "﻿" + rows.map((row) => row.map(cell).join(",")).join("\r\n") + "\r\n"
}

// ---------- Reading ----------

/** RFC 4180 parsing: quoted cells, doubled quotes, commas and line breaks inside quotes. */
export function parseCsv(text: string): { line: number; cells: string[] }[] {
  const rows: { line: number; cells: string[] }[] = []
  let cells: string[] = []
  let value = ""
  let quoted = false
  let line = 1
  let rowStart = 1
  const src = text.replace(/^﻿/, "")

  const endRow = () => {
    cells.push(value)
    rows.push({ line: rowStart, cells })
    cells = []
    value = ""
  }

  for (let i = 0; i < src.length; i++) {
    const ch = src[i]
    if (quoted) {
      if (ch === '"' && src[i + 1] === '"') {
        value += '"'
        i++
      } else if (ch === '"') {
        quoted = false
      } else {
        if (ch === "\n") line++
        value += ch
      }
    } else if (ch === '"' && value === "") {
      quoted = true
    } else if (ch === ",") {
      cells.push(value)
      value = ""
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && src[i + 1] === "\n") i++
      endRow()
      line++
      rowStart = line
    } else {
      value += ch
    }
  }
  if (value !== "" || cells.length > 0) endRow()
  return rows
}

export type RowError = { line: number; row: string; reason: string }

export type ImportResult = {
  /** The years found in the file, ready to replace the ones in the vault. */
  years: Partial<Record<TaxYearId, YearData>>
  /** Present when the file has a settings row. */
  settings?: Settings
  /** How many values were read successfully. */
  imported: number
  errors: RowError[]
}

export class BackupFileError extends Error {
  constructor(message: string) {
    super(message)
    this.name = "BackupFileError"
  }
}

function readBoolean(text: string): boolean | null {
  const t = text.trim().toLowerCase()
  if (["yes", "true", "1", "y"].includes(t)) return true
  if (["no", "false", "0", "n"].includes(t)) return false
  return null
}

const MAX_PAISE = 1_000_00_00_000_00

function readValue(kind: FieldKind, text: string): { value: unknown } | { reason: string } {
  if (text.trim() === "") return { reason: "The value is empty." }
  if (kind.type === "money") {
    const paise = parseINR(text)
    if (paise === null) return { reason: `"${text}" isn't an amount. Use numbers like 125000.00.` }
    if (paise < 0) return { reason: "Amounts can't be negative." }
    if (paise > MAX_PAISE) return { reason: "The amount is more than ₹1,000 crore." }
    return { value: paise }
  }
  if (kind.type === "boolean") {
    const value = readBoolean(text)
    return value === null ? { reason: `Use yes or no, not "${text}".` } : { value }
  }
  const match = kind.options.find((option) => option.toLowerCase() === text.trim().toLowerCase())
  return match ? { value: match } : { reason: `Use one of: ${kind.options.join(", ")}.` }
}

/** Reads a backup file. Throws BackupFileError when the whole file can't be used. */
export function readBackupCsv(text: string): ImportResult {
  const rows = parseCsv(text).filter((row) => row.cells.some((c) => c.trim() !== ""))
  const [header, ...body] = rows
  if (!header || header.cells.map((c) => c.trim().toLowerCase()).join(",") !== HEADER.join(",")) {
    throw new BackupFileError("This doesn't look like a backup from this app. The first row should be: tax_year, section, field, value.")
  }

  const versionRow = body.find((row) => row.cells[0]?.trim() === ALL_YEARS && row.cells[2]?.trim() === "format_version")
  if (!versionRow) throw new BackupFileError("The backup has no format_version row, so it can't be read safely.")
  const version = Number(versionRow.cells[3])
  if (!Number.isInteger(version) || version < 1) throw new BackupFileError("The backup's format_version isn't valid.")
  if (version > CSV_FORMAT_VERSION) {
    throw new BackupFileError("This backup was made by a newer version of the app. Reload the page to update, then try again.")
  }

  const years: Partial<Record<TaxYearId, YearData>> = {}
  let settings: Settings | undefined
  const errors: RowError[] = []
  const seen = new Set<string>()
  let imported = 0

  for (const { line, cells } of body) {
    const raw = cells.join(",")
    const fail = (reason: string) => errors.push({ line, row: raw.length > 120 ? `${raw.slice(0, 117)}...` : raw, reason })
    if (cells.length !== 4) {
      fail(`Expected 4 columns, found ${cells.length}.`)
      continue
    }
    const [yearText, section, field, value] = cells.map((c) => c.trim())
    const key = `${yearText}|${section}|${field}`
    if (seen.has(key)) {
      fail("This value appears twice. The first one was kept.")
      continue
    }
    seen.add(key)

    if (yearText === ALL_YEARS) {
      if (section === "backup") continue
      if (section === "settings" && field === "hacker_mode") {
        const flag = readBoolean(value)
        if (flag === null) fail(`Use yes or no, not "${value}".`)
        else {
          settings = { hackerMode: flag }
          imported++
        }
        continue
      }
      fail("This app doesn't know this setting.")
      continue
    }

    const year = TAX_YEARS.find((y) => y === yearText)
    if (!year) {
      fail(`"${yearText}" isn't a tax year this app supports.`)
      continue
    }
    const y = (years[year] ??= emptyYearData())

    const inputField = INPUT_FIELDS.get(`${section}.${field}`)
    if (inputField) {
      const parsed = readValue(inputField.kind, value)
      if ("reason" in parsed) {
        fail(parsed.reason)
        continue
      }
      if (inputField.group) {
        const group = inputField.group as keyof TaxInput
        y.input = { ...y.input, [group]: { ...(y.input[group] as object), [inputField.key]: parsed.value } }
      } else {
        y.input = { ...y.input, [inputField.key]: parsed.value }
      }
      imported++
      continue
    }

    if (section === "progress" && field === "step") {
      if (ID_PATTERN.test(value)) {
        y.step = value
        imported++
      } else fail("The saved step isn't valid.")
    } else if (section === "progress" && field === "updated_at") {
      if (!Number.isNaN(Date.parse(value))) {
        y.updatedAt = new Date(value).toISOString()
        imported++
      } else fail("The date isn't valid.")
    } else if (section === "savings_opened" || section === "guide_done") {
      if (!ID_PATTERN.test(field) || readBoolean(value) === null) {
        fail("This progress row isn't valid.")
      } else {
        if (readBoolean(value)) {
          if (section === "savings_opened") y.openedSuggestions.push(field)
          else y.guide.done.push(field)
        }
        imported++
      }
    } else if (section === "guide" && field === "regime") {
      const regime = REGIMES.find((r) => r === value.toLowerCase())
      if (regime) {
        y.guide.regime = regime
        imported++
      } else fail("Use old or new.")
    } else if (section === "guide" && field === "revising") {
      const flag = readBoolean(value)
      if (flag === null) fail(`Use yes or no, not "${value}".`)
      else {
        y.guide.revising = flag
        imported++
      }
    } else {
      fail("This app doesn't know this field.")
    }
  }

  return { years, settings, imported, errors }
}
