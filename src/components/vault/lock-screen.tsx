"use client"

import { useRef, useState, useSyncExternalStore, type FormEvent } from "react"
import { KeyRound, LockKeyhole, Plus, Trash2 } from "lucide-react"
import { Form } from "react-aria-components"

import { Callout } from "@/components/callout"
import { PassphraseField, TextField } from "@/components/form/text-field"
import {
  AlertDialog,
  AlertDialogCancel,
  AlertDialogAction,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { Card, CardContent, CardFooter, CardHeader } from "@/components/ui/card"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { WrongPassphraseError } from "@/lib/vault/crypto"
import {
  isStorageAvailable,
  listRecords,
  removeRecord,
  subscribeRecords,
  type VaultRecord,
} from "@/lib/vault/storage"
import {
  labelProblem,
  MIN_PASSPHRASE_LENGTH,
  newUserId,
  passphraseProblem,
} from "@/lib/vault/vault"

import { readLastUserId, useVault } from "./vault-provider"

function displayName(record: Pick<VaultRecord, "id" | "label">): string {
  return record.label ? `${record.label} (${record.id})` : record.id
}

export function LockScreen() {
  // null during server render and hydration: localStorage only exists in the browser.
  const records = useSyncExternalStore(subscribeRecords, listRecords, () => null)
  const [creating, setCreating] = useState(false)

  let content
  if (records === null) {
    content = <LoadingCard />
  } else if (!isStorageAvailable()) {
    content = <StorageBlockedCard />
  } else if (creating || records.length === 0) {
    content = <CreateUserForm canGoBack={records.length > 0} onBack={() => setCreating(false)} />
  } else {
    content = <UnlockForm records={records} onStartFresh={() => setCreating(true)} />
  }

  return (
    <div className="flex flex-1 items-start justify-center px-4 py-10 sm:items-center sm:py-16">
      <div className="w-full max-w-md">{content}</div>
    </div>
  )
}

function CardIntro({
  icon: Icon,
  title,
  children,
}: {
  icon: typeof LockKeyhole
  title: string
  children: string
}) {
  return (
    <CardHeader className="justify-items-center px-6 text-center sm:px-8">
      <div className="mb-2 flex size-12 items-center justify-center rounded-full bg-primary/10 text-primary">
        <Icon aria-hidden="true" className="size-6" />
      </div>
      <h1 className="font-heading text-xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{children}</p>
    </CardHeader>
  )
}

function StorageBlockedCard() {
  return (
    <Card className="gap-6 py-6 sm:py-8">
      <CardIntro icon={LockKeyhole} title="This browser is blocking storage">
        The app keeps your encrypted data in this browser, so it needs site storage to work.
      </CardIntro>
      <CardContent className="px-6 sm:px-8">
        <Callout tone="warning" title="How to fix it">
          Leave private or incognito mode, or allow site data for this website in your browser
          settings, then reload the page.
        </Callout>
      </CardContent>
    </Card>
  )
}

function LoadingCard() {
  return (
    <Card aria-busy="true" className="gap-6 py-8">
      <span className="sr-only">Loading…</span>
      <div className="flex flex-col items-center gap-3 px-8" aria-hidden="true">
        <div className="size-12 animate-pulse rounded-full bg-muted" />
        <div className="h-5 w-48 animate-pulse rounded bg-muted" />
        <div className="h-4 w-64 animate-pulse rounded bg-muted" />
        <div className="mt-4 h-10 w-full animate-pulse rounded-lg bg-muted" />
        <div className="h-10 w-full animate-pulse rounded-lg bg-muted" />
      </div>
    </Card>
  )
}

function UnlockForm({
  records,
  onStartFresh,
}: {
  records: VaultRecord[]
  onStartFresh: () => void
}) {
  const { unlock, lockReason } = useVault()
  const [userId, setUserId] = useState(() => {
    const last = readLastUserId()
    return records.some((r) => r.id === last) ? last : null
  })
  const selected = records.find((r) => r.id === userId) ?? records[records.length - 1]
  const [passphrase, setPassphrase] = useState("")
  const [error, setError] = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const passphraseRef = useRef<HTMLInputElement>(null)

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!passphrase) {
      setError("Enter your passphrase.")
      passphraseRef.current?.focus()
      return
    }
    setPending(true)
    setError(null)
    try {
      await unlock(selected.id, passphrase)
    } catch (err) {
      setError(
        err instanceof WrongPassphraseError
          ? "Wrong passphrase. Check Caps Lock and try again."
          : err instanceof Error
            ? err.message
            : "Something went wrong. Try again.",
      )
      setPending(false)
      passphraseRef.current?.select()
    }
  }

  return (
    <Card className="gap-6 py-6 sm:py-8">
      <CardIntro icon={LockKeyhole} title="Unlock your tax workspace">
        Your data is encrypted in this browser. Only your passphrase can open it.
      </CardIntro>
      <CardContent className="flex flex-col gap-4 px-6 sm:px-8">
        {lockReason === "idle" && (
          <Callout>Locked after 15 minutes of no activity. Everything you entered was saved.</Callout>
        )}
        <Form onSubmit={onSubmit} className="flex flex-col gap-4" validationBehavior="aria">
          <Select
            value={selected.id}
            onChange={(key) => {
              if (key !== null) setUserId(String(key))
              setError(null)
            }}
            className="flex w-full flex-col gap-1.5"
          >
            <Label>User ID</Label>
            <SelectTrigger className="h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {records.map((record) => (
                <SelectItem key={record.id} id={record.id} textValue={displayName(record)}>
                  <span className="font-mono">{record.id}</span>
                  {record.label && <span className="text-muted-foreground">{record.label}</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <PassphraseField
            label="Passphrase"
            value={passphrase}
            onChange={(value) => {
              setPassphrase(value)
              setError(null)
            }}
            error={error}
            autoFocus
            autoComplete="current-password"
            inputRef={passphraseRef}
          />
          <Button type="submit" size="lg" className="h-10 w-full" isPending={pending}>
            {pending ? "Unlocking…" : "Unlock"}
          </Button>
        </Form>
      </CardContent>
      <CardFooter className="flex-col items-stretch gap-3 px-6 sm:px-8">
        <p className="text-sm text-muted-foreground">
          Forgot your passphrase? Nobody can recover it, not even us. Start fresh as a new user, then use Backup to restore your last CSV backup.
        </p>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <Button variant="outline" onPress={onStartFresh}>
            <Plus aria-hidden="true" />
            Start fresh
          </Button>
          <DeleteUserButton record={selected} />
        </div>
      </CardFooter>
    </Card>
  )
}

function DeleteUserButton({ record }: { record: VaultRecord }) {
  return (
    <AlertDialogTrigger>
      <Button variant="ghost" className="text-destructive hover:text-destructive">
        <Trash2 aria-hidden="true" />
        Delete this user
      </Button>
      <AlertDialog size="sm">
        <AlertDialogHeader>
          <AlertDialogTitle>Delete {displayName(record)}?</AlertDialogTitle>
          <AlertDialogDescription>
            All tax data saved for this user in this browser will be erased. This can&apos;t be undone.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction variant="destructive" onPress={() => removeRecord(record.id)}>
            Delete user
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialog>
    </AlertDialogTrigger>
  )
}

function strengthHint(passphrase: string): string {
  const missing = MIN_PASSPHRASE_LENGTH - passphrase.length
  if (missing > 0) {
    return `At least ${MIN_PASSPHRASE_LENGTH} characters (${missing} more to go). A few random words is easy to remember and hard to guess.`
  }
  return passphrase.length >= 20 ? "Strong passphrase." : "Good. Longer is even stronger."
}

function CreateUserForm({ canGoBack, onBack }: { canGoBack: boolean; onBack: () => void }) {
  const { create } = useVault()
  const [userId] = useState(newUserId)
  const [label, setLabel] = useState("")
  const [passphrase, setPassphrase] = useState("")
  const [confirm, setConfirm] = useState("")
  const [submitted, setSubmitted] = useState(false)
  const [pending, setPending] = useState(false)
  const [formError, setFormError] = useState<string | null>(null)

  const labelRef = useRef<HTMLInputElement>(null)
  const passphraseRef = useRef<HTMLInputElement>(null)
  const confirmRef = useRef<HTMLInputElement>(null)

  const labelError = labelProblem(label.trim())
  const passphraseError = submitted ? passphraseProblem(passphrase) : null
  const confirmError = submitted && confirm !== passphrase ? "The two passphrases don't match." : null

  async function onSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    setSubmitted(true)
    setFormError(null)
    if (labelError) return labelRef.current?.focus()
    if (passphraseProblem(passphrase)) return passphraseRef.current?.focus()
    if (confirm !== passphrase) return confirmRef.current?.focus()

    setPending(true)
    try {
      await create({ userId, passphrase, label })
    } catch (err) {
      setFormError(err instanceof Error ? err.message : "Something went wrong. Try again.")
      setPending(false)
    }
  }

  return (
    <Card className="gap-6 py-6 sm:py-8">
      <CardIntro icon={KeyRound} title="Create your user">
        Your tax data will be encrypted with a passphrase only you know.
      </CardIntro>
      <CardContent className="px-6 sm:px-8">
        <Form onSubmit={onSubmit} className="flex flex-col gap-5" validationBehavior="aria">
          <div className="rounded-lg border bg-muted/40 p-3">
            <p className="text-sm font-medium">Your user ID</p>
            <p className="mt-1 font-mono text-lg tracking-wide">{userId}</p>
            <p className="mt-1 text-sm text-muted-foreground">
              You&apos;ll pick this on the lock screen. It&apos;s random, so it says nothing about you.
            </p>
          </div>
          <TextField
            label="Label (optional)"
            value={label}
            onChange={setLabel}
            error={labelError}
            placeholder="Me, Mom, Dad…"
            description="Shown next to your user ID. It isn't encrypted, so don't use your full name or PAN."
            inputRef={labelRef}
            autoComplete="off"
          />
          <PassphraseField
            label="Passphrase"
            value={passphrase}
            onChange={setPassphrase}
            error={passphraseError}
            description={strengthHint(passphrase)}
            autoComplete="new-password"
            inputRef={passphraseRef}
          />
          <PassphraseField
            label="Type the passphrase again"
            value={confirm}
            onChange={setConfirm}
            error={confirmError}
            autoComplete="new-password"
            inputRef={confirmRef}
          />
          <Callout tone="warning" title="Write your passphrase down somewhere safe">
            If you forget it, nobody can recover your data, not even us. Download a CSV backup from time to time (the Backup button at the top) so you can always start again.
          </Callout>
          {formError && (
            <p role="alert" className="text-sm text-destructive">
              {formError}
            </p>
          )}
          <div className="flex flex-col gap-2">
            <Button type="submit" size="lg" className="h-10 w-full" isPending={pending}>
              {pending ? "Encrypting…" : "Create and unlock"}
            </Button>
            {canGoBack && (
              <Button variant="ghost" onPress={onBack} isDisabled={pending}>
                Back to unlock
              </Button>
            )}
          </div>
        </Form>
      </CardContent>
    </Card>
  )
}
