"use client"

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react"

import type { VaultData } from "@/lib/vault/data"
import { createUser, saveVault, unlockUser, type UnlockedVault } from "@/lib/vault/vault"

export const IDLE_LOCK_MS = 15 * 60 * 1000
const SAVE_DELAY_MS = 400
const LAST_USER_KEY = "itr:last-user"

export type SaveState = "saved" | "saving" | "error"
export type LockReason = "manual" | "idle"

type VaultContextValue = {
  /** null while locked. */
  session: { userId: string; label: string; data: VaultData } | null
  saveState: SaveState
  lockReason: LockReason | null
  unlock: (userId: string, passphrase: string) => Promise<void>
  create: (options: { userId: string; passphrase: string; label: string }) => Promise<void>
  lock: (reason?: LockReason) => Promise<void>
  /** Changes the data in memory now and saves it (encrypted) shortly after. */
  updateData: (update: (data: VaultData) => VaultData) => void
}

const VaultContext = createContext<VaultContextValue | null>(null)

export function useVault(): VaultContextValue {
  const value = useContext(VaultContext)
  if (!value) throw new Error("useVault must be used inside <VaultProvider>")
  return value
}

export function readLastUserId(): string | null {
  try {
    return localStorage.getItem(LAST_USER_KEY)
  } catch {
    return null
  }
}

function rememberLastUserId(userId: string): void {
  try {
    localStorage.setItem(LAST_USER_KEY, userId)
  } catch {
    // Not important enough to bother the user about.
  }
}

export function VaultProvider({ children }: { children: ReactNode }) {
  const [session, setSession] = useState<VaultContextValue["session"]>(null)
  const [saveState, setSaveState] = useState<SaveState>("saved")
  const [lockReason, setLockReason] = useState<LockReason | null>(null)

  // The key lives only here, in memory, while unlocked.
  const vaultRef = useRef<UnlockedVault | null>(null)
  const dataRef = useRef<VaultData | null>(null)
  const dirtyRef = useRef(false)
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null)
  const saveChainRef = useRef<Promise<void>>(Promise.resolve())

  const flush = useCallback((): Promise<void> => {
    if (timerRef.current) clearTimeout(timerRef.current)
    timerRef.current = null
    // Chain saves so two never run at once and the newest data always lands last.
    saveChainRef.current = saveChainRef.current.then(async () => {
      const vault = vaultRef.current
      const data = dataRef.current
      if (!vault || !data || !dirtyRef.current) return
      dirtyRef.current = false
      setSaveState("saving")
      try {
        await saveVault(vault, data)
        setSaveState(dirtyRef.current ? "saving" : "saved")
      } catch {
        dirtyRef.current = true
        setSaveState("error")
      }
    })
    return saveChainRef.current
  }, [])

  const start = useCallback((vault: UnlockedVault) => {
    vaultRef.current = vault
    dataRef.current = vault.data
    dirtyRef.current = false
    rememberLastUserId(vault.userId)
    setSaveState("saved")
    setLockReason(null)
    setSession({ userId: vault.userId, label: vault.label, data: vault.data })
  }, [])

  const unlock = useCallback(
    async (userId: string, passphrase: string) => start(await unlockUser(userId, passphrase)),
    [start],
  )

  const create = useCallback(
    async (options: { userId: string; passphrase: string; label: string }) =>
      start(await createUser(options)),
    [start],
  )

  const lock = useCallback(
    async (reason: LockReason = "manual") => {
      await flush()
      vaultRef.current = null
      dataRef.current = null
      setSession(null)
      setLockReason(reason)
    },
    [flush],
  )

  const updateData = useCallback(
    (update: (data: VaultData) => VaultData) => {
      const current = dataRef.current
      const vault = vaultRef.current
      if (!current || !vault) return
      const next = update(current)
      dataRef.current = next
      dirtyRef.current = true
      setSession({ userId: vault.userId, label: vault.label, data: next })
      setSaveState("saving")
      if (timerRef.current) clearTimeout(timerRef.current)
      timerRef.current = setTimeout(() => void flush(), SAVE_DELAY_MS)
    },
    [flush],
  )

  const unlocked = session !== null

  // Auto-lock after 15 minutes without activity. Checking on an interval also catches
  // a laptop waking from sleep.
  useEffect(() => {
    if (!unlocked) return
    let lastActivity = Date.now()
    const onActivity = () => {
      lastActivity = Date.now()
    }
    const events = ["pointerdown", "keydown", "wheel", "touchstart"] as const
    events.forEach((name) => window.addEventListener(name, onActivity, { passive: true }))
    const interval = setInterval(() => {
      if (Date.now() - lastActivity >= IDLE_LOCK_MS) void lock("idle")
    }, 15_000)
    return () => {
      events.forEach((name) => window.removeEventListener(name, onActivity))
      clearInterval(interval)
    }
  }, [unlocked, lock])

  // Save straight away when the tab is hidden or closed.
  useEffect(() => {
    if (!unlocked) return
    const onHide = () => {
      if (document.visibilityState === "hidden") void flush()
    }
    document.addEventListener("visibilitychange", onHide)
    window.addEventListener("pagehide", onHide)
    return () => {
      document.removeEventListener("visibilitychange", onHide)
      window.removeEventListener("pagehide", onHide)
    }
  }, [unlocked, flush])

  const value = useMemo(
    () => ({ session, saveState, lockReason, unlock, create, lock, updateData }),
    [session, saveState, lockReason, unlock, create, lock, updateData],
  )

  return <VaultContext.Provider value={value}>{children}</VaultContext.Provider>
}
