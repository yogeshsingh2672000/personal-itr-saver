"use client"

import { Check, CircleAlert, Loader2, Lock } from "lucide-react"

import { BackupButton } from "@/components/backup/backup-dialog"
import { Button } from "@/components/ui/button"

import { useVault, type SaveState } from "./vault-provider"

function SaveIndicator({ state }: { state: SaveState }) {
  if (state === "error") {
    return (
      <span role="alert" className="flex items-center gap-1 text-sm text-destructive">
        <CircleAlert aria-hidden="true" className="size-4" />
        Not saved
      </span>
    )
  }
  return (
    <span className="flex items-center gap-1 text-sm text-muted-foreground">
      {state === "saving" ? (
        <Loader2 aria-hidden="true" className="size-4 animate-spin motion-reduce:animate-none" />
      ) : (
        <Check aria-hidden="true" className="size-4 text-success" />
      )}
      <span className="sr-only sm:not-sr-only">{state === "saving" ? "Saving…" : "Saved"}</span>
    </span>
  )
}

/** Header controls shown while unlocked: who's signed in, save status and the Lock button. */
export function SessionControls() {
  const { session, saveState, lock } = useVault()
  if (!session) return null

  return (
    <div className="flex items-center gap-2 sm:gap-3">
      <SaveIndicator state={saveState} />
      <span className="hidden text-sm text-muted-foreground md:inline">
        <span className="font-mono">{session.userId}</span>
        {session.label && <> · {session.label}</>}
      </span>
      <BackupButton />
      <Button variant="outline" size="sm" onPress={() => void lock()}>
        <Lock aria-hidden="true" />
        <span className="sr-only sm:not-sr-only">Lock</span>
      </Button>
    </div>
  )
}
