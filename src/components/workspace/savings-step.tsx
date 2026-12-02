"use client"

import { useId } from "react"
import { cn } from "cn"
import { ArrowRight, FileCheck2, ShieldCheck, Sparkles, TriangleAlert, Zap } from "lucide-react"
import { Switch as AriaSwitch } from "react-aria-components"

import { Callout } from "@/components/callout"
import { CheckboxField, ChoiceCards } from "@/components/form/choice-cards"
import { MoneyField } from "@/components/form/money-field"
import { useCountUp } from "@/components/use-count-up"
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
  AlertDialogTrigger,
} from "@/components/ui/alert-dialog"
import { Button } from "@/components/ui/button"
import { formatINR } from "@/lib/money"
import type { TaxInput } from "@/lib/tax/input"
import {
  getPath,
  setPath,
  type ComputeResponse,
  type RiskTag,
  type Suggestion,
  type SuggestionField,
} from "@/lib/tax/suggestions"

import { STEPS, type StepId, type StepProps } from "./steps"

export type SavingsStepProps = Omit<StepProps, "result"> & {
  result: ComputeResponse | null
  hackerMode: boolean
  onHackerMode: (on: boolean) => void
  /** Cards the user chose to claim. */
  opened: string[]
  onOpen: (id: string) => void
  goTo: (id: StepId) => void
}

const RISK: Record<RiskTag, { label: string; Icon: typeof ShieldCheck; className: string }> = {
  green: { label: "Safe to claim", Icon: ShieldCheck, className: "bg-success-soft text-success" },
  amber: { label: "Often questioned", Icon: TriangleAlert, className: "bg-warning-soft text-warning" },
}

function RiskBadge({ risk }: { risk: RiskTag }) {
  const { label, Icon, className } = RISK[risk]
  return (
    <span className={cn("inline-flex shrink-0 items-center gap-1 rounded-full px-2 py-0.5 text-xs font-medium", className)}>
      <Icon aria-hidden="true" className="size-3.5" />
      {label}
    </span>
  )
}

function HackerModeSwitch({ isSelected, onChange }: { isSelected: boolean; onChange: (on: boolean) => void }) {
  const helpId = useId()
  return (
    <div
      className={cn(
        "flex flex-col gap-2 rounded-xl border p-4 transition-colors",
        isSelected ? "border-warning/50 bg-warning-soft" : "bg-card",
      )}
    >
      <AriaSwitch
        isSelected={isSelected}
        onChange={onChange}
        aria-describedby={helpId}
        className="group flex cursor-pointer items-center justify-between gap-4 rounded-md outline-none"
      >
        {({ isSelected: on, isFocusVisible }) => (
          <>
            <span className="flex items-center gap-2 font-medium">
              <Zap aria-hidden="true" className={cn("size-4", on ? "text-warning" : "text-muted-foreground")} />
              Hacker mode
            </span>
            <span
              aria-hidden="true"
              className={cn(
                "inline-flex h-6 w-11 shrink-0 items-center rounded-full p-0.5 transition-colors motion-reduce:transition-none",
                on ? "bg-primary" : "bg-input",
                isFocusVisible && "ring-3 ring-ring/50",
              )}
            >
              <span
                className={cn(
                  "size-5 rounded-full bg-background shadow-sm transition-transform motion-reduce:transition-none",
                  on && "translate-x-5",
                )}
              />
            </span>
          </>
        )}
      </AriaSwitch>
      <p id={helpId} className="text-sm text-muted-foreground">
        {isSelected
          ? "On: savings are ranked only by rupees saved, and often-questioned claims don't ask for an extra confirmation. It still only claims what you actually did, so keep the documents listed on each card."
          : "Turn on to rank savings only by rupees saved and skip the extra confirmation on often-questioned claims. It never adds a claim for something that didn't happen."}
      </p>
    </div>
  )
}

function SavingText({ s }: { s: Suggestion }) {
  const now = useCountUp(s.savingNow)
  if (s.claimed && s.savingNow > 0) {
    return (
      <p className="flex items-center gap-1.5 text-sm font-medium text-success">
        <Sparkles aria-hidden="true" className="size-4" />
        <span>
          Saving you <span className="tabular-nums">{formatINR(now)}</span>
          {s.savingUpTo !== null && s.savingUpTo > s.savingNow && (
            <span className="font-normal text-muted-foreground"> of up to {formatINR(s.savingUpTo)}</span>
          )}
        </span>
      </p>
    )
  }
  if (s.savingUpTo !== null && s.savingUpTo > 0) {
    return <p className="text-sm font-medium">Could save up to {formatINR(s.savingUpTo)}</p>
  }
  if (s.oldRegimeUpTo !== null && s.oldRegimeUpTo > 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Up to {formatINR(s.oldRegimeUpTo)} in the old regime. The new regime is still cheaper for you, so your tax
        wouldn&apos;t change.
      </p>
    )
  }
  if (s.savingUpTo === null && s.kind !== "info") {
    return <p className="text-sm text-muted-foreground">Saves tax on whatever you enter, at your tax rate.</p>
  }
  if (s.kind === "info") return null
  return <p className="text-sm text-muted-foreground">Wouldn&apos;t lower your tax with your current numbers.</p>
}

function FieldInput({ field, input, update }: { field: SuggestionField; input: TaxInput; update: StepProps["update"] }) {
  const value = getPath(input, field.path)
  const set = (next: unknown) => update((i) => setPath(i, field.path, next))
  if (field.kind === "money") {
    return (
      <MoneyField
        label={field.label}
        description={field.description}
        example={field.example}
        value={value as number}
        onChange={set}
      />
    )
  }
  if (field.kind === "boolean") {
    return (
      <CheckboxField isSelected={value as boolean} onChange={set} description={field.description} example={field.example}>
        {field.label}
      </CheckboxField>
    )
  }
  return (
    <ChoiceCards
      label={field.label}
      description={field.description}
      example={field.example}
      options={field.options}
      value={value as string}
      onChange={set}
    />
  )
}

function Documents({ s, folded }: { s: Suggestion; folded: boolean }) {
  if (s.documents.length === 0) return null
  const list = (
    <ul className="flex flex-col gap-1.5 text-sm">
      {s.documents.map((doc) => (
        <li key={doc} className="flex gap-2">
          <FileCheck2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
          {doc}
        </li>
      ))}
    </ul>
  )
  if (!folded) {
    return (
      <div className="flex flex-col gap-2 rounded-lg bg-muted/60 p-3">
        <p className="text-sm font-medium">Keep these documents</p>
        {list}
      </div>
    )
  }
  return (
    <details className="group rounded-lg bg-muted/60">
      <summary className="cursor-pointer rounded-lg px-3 py-2 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
        Documents to keep
      </summary>
      <div className="px-3 pb-3">{list}</div>
    </details>
  )
}

function SuggestionCard({
  s,
  input,
  update,
  isOpen,
  onOpen,
  goTo,
  hackerMode,
}: {
  s: Suggestion
  input: TaxInput
  update: StepProps["update"]
  isOpen: boolean
  onOpen: (id: string) => void
  goTo: (id: StepId) => void
  hackerMode: boolean
}) {
  const headingId = useId()
  const open = s.kind === "found" || s.claimed || isOpen
  const step = s.step ? STEPS.find((candidate) => candidate.id === s.step) : undefined
  const claimButton = (
    <Button variant="outline" size="lg" className="h-10 self-start px-4" onPress={s.needsWarning ? undefined : () => onOpen(s.id)}>
      This applies to me
    </Button>
  )

  return (
    <article aria-labelledby={headingId} className="flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground">
      <div className="flex flex-wrap items-start justify-between gap-2">
        <h3 id={headingId} className="font-heading text-base font-semibold text-balance">
          {s.title}
        </h3>
        <RiskBadge risk={s.risk} />
      </div>
      <p className="text-sm text-muted-foreground">{s.summary}</p>
      <SavingText s={s} />
      {s.risk === "amber" && s.amberReason && (
        <p className="flex gap-2 text-sm">
          <TriangleAlert aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-warning" />
          <span>{s.amberReason}</span>
        </p>
      )}

      {(open || s.kind === "info") && s.conditions.length > 0 && (
        <div className="flex flex-col gap-1.5">
          <p className="text-sm font-medium">{s.kind === "found" && s.id === "80c-room" ? "Things that count" : "Who can claim"}</p>
          <ul className="list-disc space-y-1 pl-5 text-sm text-muted-foreground">
            {s.conditions.map((condition) => (
              <li key={condition}>{condition}</li>
            ))}
          </ul>
        </div>
      )}

      {open && s.fields.length > 0 && (
        <div className="flex flex-col gap-5 rounded-lg border p-3 sm:p-4">
          {s.fields.map((field) => (
            <FieldInput key={field.path} field={field} input={input} update={update} />
          ))}
        </div>
      )}

      {(open || s.kind === "info") && <Documents s={s} folded={hackerMode || s.risk === "green"} />}

      <p className="text-xs text-muted-foreground">Legal basis: {s.legalBasis}</p>

      {!open && s.kind === "check" &&
        (s.needsWarning ? (
          <AlertDialogTrigger>
            {claimButton}
            <AlertDialog size="default">
              <AlertDialogHeader>
                <AlertDialogTitle>This claim is often questioned</AlertDialogTitle>
                <AlertDialogDescription>
                  {s.amberReason} It&apos;s legal, and you can claim it if it&apos;s true for you. Keep these documents in
                  case the tax department asks:
                </AlertDialogDescription>
              </AlertDialogHeader>
              <ul className="flex flex-col gap-1.5 text-sm">
                {s.documents.map((doc) => (
                  <li key={doc} className="flex gap-2">
                    <FileCheck2 aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    {doc}
                  </li>
                ))}
              </ul>
              <AlertDialogFooter>
                <AlertDialogCancel>Not now</AlertDialogCancel>
                <AlertDialogAction onPress={() => onOpen(s.id)}>I understand, claim it</AlertDialogAction>
              </AlertDialogFooter>
            </AlertDialog>
          </AlertDialogTrigger>
        ) : (
          claimButton
        ))}

      {s.kind === "info" && step && (
        <Button variant="outline" size="lg" className="h-10 self-start px-4" onPress={() => goTo(step.id)}>
          Go to {step.title}
          <ArrowRight data-icon="inline-end" aria-hidden="true" />
        </Button>
      )}
    </article>
  )
}

function Group({
  title,
  intro,
  items,
  ...card
}: {
  title: string
  intro: string
  items: Suggestion[]
} & Omit<Parameters<typeof SuggestionCard>[0], "s" | "isOpen"> & { opened: string[] }) {
  const headingId = useId()
  if (items.length === 0) return null
  const { opened, ...rest } = card
  return (
    <section aria-labelledby={headingId} className="flex flex-col gap-3">
      <div className="flex flex-col gap-0.5">
        <h2 id={headingId} className="font-heading text-lg font-semibold">
          {title}
        </h2>
        <p className="text-sm text-muted-foreground">{intro}</p>
      </div>
      {items.map((s) => (
        <SuggestionCard key={s.id} s={s} isOpen={opened.includes(s.id)} {...rest} />
      ))}
    </section>
  )
}

export function SavingsStep({ input, result, update, hackerMode, onHackerMode, opened, onOpen, goTo }: SavingsStepProps) {
  const suggestions = result?.suggestions

  const shared = { input, update, onOpen, goTo, hackerMode, opened }

  return (
    <div className="flex flex-col gap-8">
      <HackerModeSwitch isSelected={hackerMode} onChange={onHackerMode} />

      {!suggestions ? (
        <div className="flex flex-col gap-3" aria-busy="true">
          <p className="sr-only">Looking for savings…</p>
          <div className="h-40 animate-pulse rounded-xl bg-muted" />
          <div className="h-40 animate-pulse rounded-xl bg-muted" />
        </div>
      ) : suggestions.length === 0 ? (
        <Callout title="Nothing to look at yet">Enter your salary first, then come back here.</Callout>
      ) : (
        <>
          <Group
            title="Found for you"
            intro="Worked out from what you entered."
            items={suggestions.filter((s) => s.kind === "found")}
            {...shared}
          />
          <Group
            title="Check if these apply"
            intro="Claim only what actually happened between April 2025 and March 2026."
            items={suggestions.filter((s) => s.kind === "check")}
            {...shared}
          />
          <Group
            title="Good to know"
            intro="Nothing to enter here, but worth checking."
            items={suggestions.filter((s) => s.kind === "info")}
            {...shared}
          />
        </>
      )}
    </div>
  )
}
