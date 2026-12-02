import { z } from "zod"

import { USER_ID_PATTERN } from "./ids"

/**
 * One localStorage entry per user. Only the ID, label, KDF settings and ciphertext are
 * stored. Everything personal is inside the ciphertext.
 */
const KEY_PREFIX = "itr:user:"

const VaultRecordSchema = z.object({
  format: z.literal(1),
  id: z.string().regex(USER_ID_PATTERN),
  label: z.string().max(40),
  createdAt: z.string(),
  kdf: z.object({
    algorithm: z.literal("argon2id"),
    memoryKiB: z.number().int().positive(),
    iterations: z.number().int().positive(),
    parallelism: z.number().int().positive(),
    salt: z.string(),
  }),
  sealed: z.object({ iv: z.string(), data: z.string() }),
})

export type VaultRecord = z.infer<typeof VaultRecordSchema>

export class StorageFullError extends Error {
  constructor() {
    super("This browser's storage is full, so your changes couldn't be saved.")
    this.name = "StorageFullError"
  }
}

let available: boolean | null = null

/** False when the browser blocks site storage (some private modes, strict privacy settings). */
export function isStorageAvailable(): boolean {
  if (available === null) {
    try {
      const probe = `${KEY_PREFIX}probe`
      localStorage.setItem(probe, "1")
      localStorage.removeItem(probe)
      available = true
    } catch {
      available = false
    }
  }
  return available
}

function readAll(): VaultRecord[] {
  if (!isStorageAvailable()) return []
  const records: VaultRecord[] = []
  for (let i = 0; i < localStorage.length; i++) {
    const key = localStorage.key(i)
    if (!key?.startsWith(KEY_PREFIX)) continue
    try {
      const parsed = VaultRecordSchema.safeParse(JSON.parse(localStorage.getItem(key) ?? ""))
      if (parsed.success) records.push(parsed.data)
    } catch {
      // Not ours or damaged: skip it rather than break the lock screen.
    }
  }
  return records.sort((a, b) => a.createdAt.localeCompare(b.createdAt))
}

// Cached list for useSyncExternalStore, which needs the same array until something changes.
let cache: VaultRecord[] | null = null
const listeners = new Set<() => void>()

function changed(): void {
  cache = null
  listeners.forEach((listener) => listener())
}

/** Re-reads localStorage, for changes made outside this module. */
export function refreshRecords(): void {
  changed()
}

export function listRecords(): VaultRecord[] {
  cache ??= readAll()
  return cache
}

export function getRecord(id: string): VaultRecord | null {
  return listRecords().find((record) => record.id === id) ?? null
}

export function putRecord(record: VaultRecord): void {
  try {
    localStorage.setItem(KEY_PREFIX + record.id, JSON.stringify(VaultRecordSchema.parse(record)))
  } catch (error) {
    if (error instanceof DOMException && error.name === "QuotaExceededError") {
      throw new StorageFullError()
    }
    throw error
  }
  changed()
}

export function removeRecord(id: string): void {
  localStorage.removeItem(KEY_PREFIX + id)
  changed()
}

/** For useSyncExternalStore. Also picks up changes made in other tabs. */
export function subscribeRecords(onChange: () => void): () => void {
  listeners.add(onChange)
  const onStorage = (event: StorageEvent) => {
    if (event.key === null || event.key.startsWith(KEY_PREFIX)) changed()
  }
  window.addEventListener("storage", onStorage)
  return () => {
    listeners.delete(onChange)
    window.removeEventListener("storage", onStorage)
  }
}
