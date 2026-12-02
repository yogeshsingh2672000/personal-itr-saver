"use client"

import { useEffect, useState, type ReactNode } from "react"
import { cn } from "cn"
import { Check, CircleAlert, Loader2, Sparkles } from "lucide-react"

import { useCountUp } from "@/components/use-count-up"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatINR } from "@/lib/money"
import type { ComputeResult, Regime, RegimeResult } from "@/lib/tax/result"

import type { ResultStatus } from "./use-tax-result"

export const REGIME_LABEL: Record<Regime, string> = { new: "New regime", old: "Old regime" }

/** True until there's some income to tax. */
export function isEmptyResult(result: ComputeResult): boolean {
  return result.new.grossTotalIncome === 0 && result.old.grossTotalIncome === 0
}

export function balanceText(regime: RegimeResult): string {
  if (regime.balance < 0) return `Refund due: ${formatINR(-regime.balance)}`
  if (regime.balance > 0) return `Still to pay: ${formatINR(regime.balance)}`
  return "Nothing more to pay"
}

function StatusText({ status }: { status: ResultStatus }) {
  if (status === "error") {
    return (
      <p className="flex items-center gap-1.5 text-xs text-destructive">
        <CircleAlert aria-hidden="true" className="size-3.5" />
        Couldn&apos;t update. Check your internet connection.
      </p>
    )
  }
  return (
    <p className="flex min-h-4 items-center gap-1.5 text-xs text-muted-foreground">
      {status === "loading" && (
        <>
          <Loader2 aria-hidden="true" className="size-3.5 animate-spin motion-reduce:animate-none" />
          Updating…
        </>
      )}
    </p>
  )
}

function RegimeTotal({ regime, result }: { regime: Regime; result: ComputeResult }) {
  const total = useCountUp(result[regime].totalTax)
  const best = result.recommended === regime && !isEmptyResult(result)
  return (
    <div className={cn("flex flex-col gap-0.5 rounded-lg border p-3", best && "border-primary/60 bg-primary/5")}>
      <div className="flex items-center justify-between gap-2">
        <span className="text-sm text-muted-foreground">{REGIME_LABEL[regime]}</span>
        {best && (
          <Badge>
            <Check data-icon="inline-start" aria-hidden="true" />
            {result.saving > 0 ? "Lower tax" : "Recommended"}
          </Badge>
        )}
      </div>
      <span className="font-heading text-2xl font-semibold tabular-nums">{formatINR(total)}</span>
    </div>
  )
}

function SavingNote({ result }: { result: ComputeResult }) {
  const saving = useCountUp(result.saving)
  if (isEmptyResult(result)) {
    return <p className="text-sm text-muted-foreground">Enter your salary to see your tax.</p>
  }
  if (result.saving === 0) {
    return (
      <p className="text-sm text-muted-foreground">
        Both regimes cost the same. The new regime needs no investment proofs.
      </p>
    )
  }
  return (
    <p className="flex items-start gap-2 rounded-lg bg-success-soft p-3 text-sm">
      <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
      <span>
        The {result.recommended} regime saves you{" "}
        <strong className="font-semibold tabular-nums">{formatINR(saving)}</strong>
      </span>
    </p>
  )
}

/** The side panel on tablets and desktops. */
export type SavingsHint = { count: number; extra: number; onOpen?: () => void }

function SavingsHintLine({ hint }: { hint: SavingsHint }) {
  if (hint.count === 0) return null
  const text = `${hint.count} ${hint.count === 1 ? "way" : "ways"} to save found, up to ${formatINR(hint.extra)} more`
  return (
    <div className="flex flex-col items-start gap-1.5 rounded-lg border border-dashed p-3 text-sm">
      <span className="flex items-start gap-2">
        <Sparkles aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-success" />
        {text}
      </span>
      {hint.onOpen && (
        <Button variant="link" className="h-auto p-0" onPress={hint.onOpen}>
          See savings
        </Button>
      )}
    </div>
  )
}

export function SummaryPanel({
  result,
  status,
  yearLabel,
  savingsHint,
}: {
  result: ComputeResult | null
  status: ResultStatus
  yearLabel: string
  savingsHint?: SavingsHint
}) {
  return (
    <aside aria-labelledby="summary-heading" className="hidden md:block">
      <div className="sticky top-6 flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground shadow-xs">
        <div className="flex flex-col gap-0.5">
          <h2 id="summary-heading" className="font-heading text-sm font-semibold">
            Your tax
          </h2>
          <p className="text-xs text-muted-foreground">{yearLabel}</p>
        </div>
        {result ? (
          <>
            <RegimeTotal regime="new" result={result} />
            <RegimeTotal regime="old" result={result} />
            <SavingNote result={result} />
            {!isEmptyResult(result) && (
              <p className="text-sm">
                <span className="text-muted-foreground">With the {result.recommended} regime: </span>
                <span className="font-medium tabular-nums">{balanceText(result[result.recommended])}</span>
              </p>
            )}
            {savingsHint && <SavingsHintLine hint={savingsHint} />}
          </>
        ) : (
          <div className="flex flex-col gap-3" aria-hidden="true">
            <div className="h-[74px] animate-pulse rounded-lg bg-muted" />
            <div className="h-[74px] animate-pulse rounded-lg bg-muted" />
          </div>
        )}
        <StatusText status={status} />
      </div>
    </aside>
  )
}

function MiniTotal({ regime, result }: { regime: Regime; result: ComputeResult }) {
  const total = useCountUp(result[regime].totalTax)
  const best = result.recommended === regime && result.saving > 0
  return (
    <div className="flex min-w-0 flex-col">
      <span className="flex items-center gap-1 text-xs text-muted-foreground">
        {REGIME_LABEL[regime]}
        {best && (
          <>
            <Check aria-hidden="true" className="size-3.5 text-success" />
            <span className="sr-only">(lower)</span>
          </>
        )}
      </span>
      <span className={cn("truncate font-semibold tabular-nums", best && "text-success")}>{formatINR(total)}</span>
    </div>
  )
}

/**
 * The bar fixed to the bottom of the screen on phones: the tax totals, and the Back and
 * Continue buttons, so moving between steps never needs a scroll.
 */
export function MobileBar({
  result,
  status,
  showTotals,
  actions,
}: {
  result: ComputeResult | null
  status: ResultStatus
  showTotals: boolean
  actions: ReactNode
}) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-20 border-t bg-background/95 pb-[env(safe-area-inset-bottom)] backdrop-blur md:hidden">
      {showTotals && <MobileTotals result={result} status={status} />}
      <div className="mx-auto flex max-w-6xl items-center gap-3 px-4 pt-1 pb-3">{actions}</div>
    </div>
  )
}

function MobileTotals({ result, status }: { result: ComputeResult | null; status: ResultStatus }) {
  const saving = useCountUp(result?.saving ?? 0)
  return (
    <section aria-label="Tax summary">
      <div className="mx-auto grid max-w-6xl grid-cols-3 items-center gap-3 px-4 py-2 text-sm">
        {result ? (
          <>
            <MiniTotal regime="new" result={result} />
            <MiniTotal regime="old" result={result} />
            <div className="flex min-w-0 flex-col text-right">
              <span className="flex items-center justify-end gap-1 text-xs text-muted-foreground">
                {status === "loading" && (
                  <Loader2 aria-hidden="true" className="size-3 animate-spin motion-reduce:animate-none" />
                )}
                {status === "error" ? "Not updated" : "You save"}
              </span>
              <span className="truncate font-semibold tabular-nums">
                {formatINR(saving)}
              </span>
            </div>
          </>
        ) : (
          <div className="col-span-3 h-9 animate-pulse rounded-md bg-muted" aria-hidden="true" />
        )}
      </div>
    </section>
  )
}

/**
 * Reads the latest totals to screen readers once the numbers settle,
 * not on every keystroke.
 */
export function LiveAnnouncement({ result }: { result: ComputeResult | null }) {
  const text =
    result && !isEmptyResult(result)
      ? `New regime ${formatINR(result.new.totalTax)}. Old regime ${formatINR(result.old.totalTax)}. ` +
        (result.saving > 0
          ? `The ${result.recommended} regime saves ${formatINR(result.saving)}.`
          : "Both cost the same.")
      : ""
  const [announced, setAnnounced] = useState("")

  useEffect(() => {
    const timer = setTimeout(() => setAnnounced(text), 1000)
    return () => clearTimeout(timer)
  }, [text])

  return (
    <p aria-live="polite" className="sr-only">
      {announced}
    </p>
  )
}
