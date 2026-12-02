"use client"

import { LockScreen } from "@/components/vault/lock-screen"
import { useVault } from "@/components/vault/vault-provider"
import { Workspace } from "@/components/workspace/workspace"

/** Locked: the lock screen. Unlocked: the tax workspace. */
export function AppHome() {
  const { session } = useVault()
  return session ? <Workspace /> : <LockScreen />
}
