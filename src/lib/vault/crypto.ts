import { argon2id } from "hash-wasm"

import { fromBase64, randomBytes, toBase64 } from "./encoding"

/**
 * Key derivation settings, stored next to each user's data so they can be raised later
 * without breaking existing vaults.
 */
export type KdfParams = {
  algorithm: "argon2id"
  /** Memory cost in KiB. */
  memoryKiB: number
  iterations: number
  parallelism: number
  /** 16 random bytes, base64. */
  salt: string
}

export type Sealed = {
  /** 12 random bytes, base64. New for every save. */
  iv: string
  /** AES-256-GCM ciphertext with its authentication tag, base64. */
  data: string
}

/** 64 MiB, 3 passes: deliberately slow (about a second) so guessing passphrases is expensive. */
export const DEFAULT_KDF_COST = { memoryKiB: 64 * 1024, iterations: 3, parallelism: 1 } as const

export class WrongPassphraseError extends Error {
  constructor() {
    super("Wrong passphrase")
    this.name = "WrongPassphraseError"
  }
}

export function newKdfParams(
  cost: Pick<KdfParams, "memoryKiB" | "iterations" | "parallelism"> = DEFAULT_KDF_COST,
): KdfParams {
  return { algorithm: "argon2id", ...cost, salt: toBase64(randomBytes(16)) }
}

/** Turns a passphrase into an AES-256 key. The key can't be exported from the browser. */
export async function deriveKey(passphrase: string, params: KdfParams): Promise<CryptoKey> {
  const raw = await argon2id({
    password: passphrase.normalize("NFC"),
    salt: fromBase64(params.salt),
    memorySize: params.memoryKiB,
    iterations: params.iterations,
    parallelism: params.parallelism,
    hashLength: 32,
    outputType: "binary",
  })
  const keyBytes = new Uint8Array(raw)
  raw.fill(0)
  try {
    return await crypto.subtle.importKey("raw", keyBytes, "AES-GCM", false, ["encrypt", "decrypt"])
  } finally {
    keyBytes.fill(0)
  }
}

const encoder = new TextEncoder()
const decoder = new TextDecoder()

/**
 * `context` (the user ID) is bound into the ciphertext, so one user's data can't be
 * swapped into another user's slot.
 */
export async function seal(key: CryptoKey, plaintext: string, context: string): Promise<Sealed> {
  const iv = randomBytes(12)
  const ciphertext = await crypto.subtle.encrypt(
    { name: "AES-GCM", iv, additionalData: encoder.encode(context) },
    key,
    encoder.encode(plaintext),
  )
  return { iv: toBase64(iv), data: toBase64(new Uint8Array(ciphertext)) }
}

/** Throws `WrongPassphraseError` if the key is wrong or the data was tampered with. */
export async function open(key: CryptoKey, sealed: Sealed, context: string): Promise<string> {
  try {
    const plaintext = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: fromBase64(sealed.iv), additionalData: encoder.encode(context) },
      key,
      fromBase64(sealed.data),
    )
    return decoder.decode(plaintext)
  } catch {
    throw new WrongPassphraseError()
  }
}
