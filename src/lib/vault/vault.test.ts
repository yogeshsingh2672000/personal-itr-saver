import { afterAll, beforeEach, describe, expect, it, vi } from "vitest"

import { emptyTaxInput } from "@/lib/tax/input"

import { MemoryStorage } from "../../../test/memory-storage"
import { deriveKey, newKdfParams, open, seal, WrongPassphraseError } from "./crypto"
import { emptyYearData } from "./data"
import { generateUserId, isUserId } from "./ids"
import { getRecord, listRecords, refreshRecords } from "./storage"
import {
  createUser,
  labelProblem,
  passphraseProblem,
  saveVault,
  unlockUser,
  UnknownUserError,
} from "./vault"

// Cheap settings so tests run fast. The app uses DEFAULT_KDF_COST.
const TEST_COST = { memoryKiB: 1024, iterations: 1, parallelism: 1 }
const PASS = "correct horse battery"

const storage = new MemoryStorage()
vi.stubGlobal("localStorage", storage)

beforeEach(() => {
  storage.clear()
  refreshRecords()
})

afterAll(() => {
  vi.unstubAllGlobals()
})

describe("generateUserId", () => {
  it("makes IDs like ITR-XXXX-XXXX-XXXX", () => {
    for (let i = 0; i < 50; i++) expect(isUserId(generateUserId())).toBe(true)
  })

  it("maps random bytes onto the Crockford alphabet", () => {
    const bytes = new Uint8Array([0, 1, 2, 3, 31, 32, 63, 255, 10, 11, 12, 13])
    expect(generateUserId(() => bytes)).toBe("ITR-0123-Z0ZZ-ABCD")
  })

  it("never uses I, L, O or U", () => {
    const symbols = Array.from({ length: 200 }, () => generateUserId().slice(4).replaceAll("-", ""))
    expect(symbols.join("")).not.toMatch(/[ILOU]/)
  })
})

describe("seal and open", () => {
  it("round-trips text", async () => {
    const key = await deriveKey(PASS, newKdfParams(TEST_COST))
    const sealed = await seal(key, "hello ₹1,23,456", "ITR-AAAA-BBBB-CCCC")
    expect(await open(key, sealed, "ITR-AAAA-BBBB-CCCC")).toBe("hello ₹1,23,456")
  })

  it("rejects the wrong passphrase", async () => {
    const kdf = newKdfParams(TEST_COST)
    const sealed = await seal(await deriveKey(PASS, kdf), "secret", "ctx")
    const wrongKey = await deriveKey("wrong horse battery", kdf)
    await expect(open(wrongKey, sealed, "ctx")).rejects.toBeInstanceOf(WrongPassphraseError)
  })

  it("rejects data moved to another user's slot", async () => {
    const key = await deriveKey(PASS, newKdfParams(TEST_COST))
    const sealed = await seal(key, "secret", "ITR-AAAA-BBBB-CCCC")
    await expect(open(key, sealed, "ITR-DDDD-EEEE-FFFF")).rejects.toBeInstanceOf(WrongPassphraseError)
  })

  it("rejects tampered ciphertext", async () => {
    const key = await deriveKey(PASS, newKdfParams(TEST_COST))
    const sealed = await seal(key, "secret", "ctx")
    const bytes = atob(sealed.data)
    const flipped = String.fromCharCode(bytes.charCodeAt(0) ^ 1) + bytes.slice(1)
    await expect(open(key, { ...sealed, data: btoa(flipped) }, "ctx")).rejects.toBeInstanceOf(
      WrongPassphraseError,
    )
  })

  it("uses a fresh IV every time", async () => {
    const key = await deriveKey(PASS, newKdfParams(TEST_COST))
    const a = await seal(key, "same", "ctx")
    const b = await seal(key, "same", "ctx")
    expect(a.iv).not.toBe(b.iv)
    expect(a.data).not.toBe(b.data)
  })
})

describe("createUser and unlockUser", () => {
  const userId = "ITR-7K3M-Q9XA-2PDF"

  it("creates a user that unlocks with the same passphrase", async () => {
    const created = await createUser({ userId, passphrase: PASS, label: "Mom", kdfCost: TEST_COST })
    const unlocked = await unlockUser(userId, PASS)

    expect(unlocked.userId).toBe(userId)
    expect(unlocked.label).toBe("Mom")
    expect(unlocked.data).toEqual(created.data)
    expect(listRecords().map((r) => r.id)).toEqual([userId])
  })

  it("refuses the wrong passphrase", async () => {
    await createUser({ userId, passphrase: PASS, label: "", kdfCost: TEST_COST })
    await expect(unlockUser(userId, "not the passphrase")).rejects.toBeInstanceOf(WrongPassphraseError)
  })

  it("refuses an unknown user", async () => {
    await expect(unlockUser(userId, PASS)).rejects.toBeInstanceOf(UnknownUserError)
  })

  it("keeps personal data out of plain text", async () => {
    const vault = await createUser({ userId, passphrase: PASS, label: "", kdfCost: TEST_COST })
    await saveVault(vault, {
      ...vault.data,
      years: {
        "fy2025-26": {
          ...emptyYearData(),
          input: { ...emptyTaxInput(), ageGroup: "60to79" },
        },
      },
    })

    const stored = storage.getItem(`itr:user:${userId}`) ?? ""
    expect(stored).not.toContain("60to79")
    expect(stored).not.toContain("ageGroup")
    expect(stored).not.toContain(PASS)

    const reopened = await unlockUser(userId, PASS)
    expect(reopened.data.years["fy2025-26"]?.input.ageGroup).toBe("60to79")
  })

  it("rejects a weak passphrase", async () => {
    await expect(
      createUser({ userId, passphrase: "short", label: "", kdfCost: TEST_COST }),
    ).rejects.toThrow(/at least 12/)
    expect(getRecord(userId)).toBeNull()
  })
})

describe("passphraseProblem", () => {
  it("needs 12 characters and not one repeated character", () => {
    expect(passphraseProblem("short")).toMatch(/12/)
    expect(passphraseProblem("aaaaaaaaaaaaaa")).toMatch(/repeat/)
    expect(passphraseProblem(PASS)).toBeNull()
  })
})

describe("labelProblem", () => {
  it("blocks PAN and Aadhaar numbers in labels", () => {
    expect(labelProblem("Mom")).toBeNull()
    expect(labelProblem("ABCDE1234F")).toMatch(/PAN/)
    expect(labelProblem("my 1234 5678 9012")).toMatch(/Aadhaar/)
    expect(labelProblem("x".repeat(31))).toMatch(/30/)
  })
})

describe("listRecords", () => {
  it("skips entries that aren't valid vault records", async () => {
    storage.setItem("itr:user:junk", "{not json")
    storage.setItem("theme", "dark")
    await createUser({ userId, passphrase: PASS, label: "", kdfCost: TEST_COST })
    refreshRecords()
    expect(listRecords().map((r) => r.id)).toEqual([userId])
  })
})

const userId = "ITR-7K3M-Q9XA-2PDF"
