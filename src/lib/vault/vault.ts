import {
  deriveKey,
  DEFAULT_KDF_COST,
  newKdfParams,
  open,
  seal,
  type KdfParams,
} from "./crypto"
import { emptyVaultData, parseVaultData, type VaultData } from "./data"
import { generateUserId } from "./ids"
import { getRecord, putRecord, type VaultRecord } from "./storage"

export const MIN_PASSPHRASE_LENGTH = 12
export const MAX_LABEL_LENGTH = 30

/** An unlocked vault. Lives in memory only, and is dropped when the app locks. */
export type UnlockedVault = {
  userId: string
  label: string
  createdAt: string
  kdf: KdfParams
  key: CryptoKey
  data: VaultData
}

export class UnknownUserError extends Error {
  constructor() {
    super("That user isn't saved in this browser.")
    this.name = "UnknownUserError"
  }
}

export function passphraseProblem(passphrase: string): string | null {
  if (passphrase.length < MIN_PASSPHRASE_LENGTH) {
    return `Use at least ${MIN_PASSPHRASE_LENGTH} characters.`
  }
  if (/^(.)\1+$/.test(passphrase)) return "Don't repeat a single character."
  return null
}

const PAN_PATTERN = /[A-Z]{5}[0-9]{4}[A-Z]/i
const AADHAAR_PATTERN = /\d{4}\s?\d{4}\s?\d{4}/

/** Labels are stored unencrypted, so keep identifying details out of them. */
export function labelProblem(label: string): string | null {
  if (label.length > MAX_LABEL_LENGTH) return `Keep it under ${MAX_LABEL_LENGTH} characters.`
  if (PAN_PATTERN.test(label) || AADHAAR_PATTERN.test(label)) {
    return "This looks like a PAN or Aadhaar number. Labels aren't encrypted, so use something like \"Mom\"."
  }
  return null
}

export function newUserId(): string {
  let id = generateUserId()
  while (getRecord(id)) id = generateUserId()
  return id
}

type CreateOptions = {
  userId: string
  passphrase: string
  label: string
  kdfCost?: Pick<KdfParams, "memoryKiB" | "iterations" | "parallelism">
}

export async function createUser({
  userId,
  passphrase,
  label,
  kdfCost = DEFAULT_KDF_COST,
}: CreateOptions): Promise<UnlockedVault> {
  const problem = passphraseProblem(passphrase) ?? labelProblem(label.trim())
  if (problem) throw new Error(problem)

  const kdf = newKdfParams(kdfCost)
  const key = await deriveKey(passphrase, kdf)
  const vault: UnlockedVault = {
    userId,
    label: label.trim(),
    createdAt: new Date().toISOString(),
    kdf,
    key,
    data: emptyVaultData(),
  }
  await saveVault(vault, vault.data)
  return vault
}

/** Throws `WrongPassphraseError` when the passphrase doesn't match. */
export async function unlockUser(userId: string, passphrase: string): Promise<UnlockedVault> {
  const record = getRecord(userId)
  if (!record) throw new UnknownUserError()

  const key = await deriveKey(passphrase, record.kdf)
  const data = parseVaultData(await open(key, record.sealed, record.id))
  return {
    userId: record.id,
    label: record.label,
    createdAt: record.createdAt,
    kdf: record.kdf,
    key,
    data,
  }
}

/** Encrypts and stores the data. Every save uses a fresh IV. */
export async function saveVault(vault: UnlockedVault, data: VaultData): Promise<void> {
  const record: VaultRecord = {
    format: 1,
    id: vault.userId,
    label: vault.label,
    createdAt: vault.createdAt,
    kdf: vault.kdf,
    sealed: await seal(vault.key, JSON.stringify(data), vault.userId),
  }
  putRecord(record)
}
