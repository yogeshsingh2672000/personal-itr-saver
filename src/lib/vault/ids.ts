import { randomBytes } from "./encoding"

// Crockford base32: no I, L, O or U, so IDs are easy to read aloud and copy by hand.
const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"

export const USER_ID_PATTERN = /^ITR(?:-[0-9A-HJKMNP-TV-Z]{4}){3}$/

/** A random user ID like `ITR-7K3M-Q9XA-2PDF` (60 random bits). */
export function generateUserId(random: (length: number) => Uint8Array = randomBytes): string {
  // 256 is a multiple of 32, so masking each byte keeps every symbol equally likely.
  const symbols = Array.from(random(12), (byte) => ALPHABET[byte & 31])
  const groups = [0, 4, 8].map((start) => symbols.slice(start, start + 4).join(""))
  return `ITR-${groups.join("-")}`
}

export function isUserId(value: string): boolean {
  return USER_ID_PATTERN.test(value)
}
