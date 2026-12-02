"use client"

import { cn } from "cn"
import { ArrowLeft, Check, ChevronDown, Sparkles } from "lucide-react"

import { Callout } from "@/components/callout"
import { useCountUp } from "@/components/use-count-up"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { formatINR } from "@/lib/money"
import type { BreakdownLine, ComputeResult, Regime, RegimeResult } from "@/lib/tax/result"

import { balanceText, isEmptyResult, REGIME_LABEL } from "./summary"

const REGIME_NOTE: Record<Regime, string> = {
  new: "The default. Lower rates, very few deductions (section 115BAC).",
  old: "Higher rates, but allows HRA, 80C, 80D and other deductions.",
}

/** Amounts in the breakdown: minus sign for anything that reduces income or tax. */
function signed(paise: number): string {
  return paise < 0 ? `−${formatINR(-paise)}` : formatINR(paise)
}

function Breakdown({ regime, lines }: { regime: Regime; lines: BreakdownLine[] }) {
  return (
    <details className="group rounded-lg border">
      <summary className="flex cursor-pointer list-none items-center justify-between gap-2 rounded-lg px-3 py-2.5 text-sm font-medium outline-none hover:bg-muted/60 focus-visible:ring-3 focus-visible:ring-ring/50 [&::-webkit-details-marker]:hidden">
        How we worked it out
        <ChevronDown
          aria-hidden="true"
          className="size-4 text-muted-foreground transition-transform duration-200 group-open:rotate-180 motion-reduce:transition-none"
        />
      </summary>
      <table className="w-full border-t text-sm">
        <caption className="sr-only">Step-by-step calculation for the {REGIME_LABEL[regime].toLowerCase()}</caption>
        <tbody>
          {lines.map((line) => {
            const strong = line.kind === "subtotal" || line.kind === "total"
            return (
              <tr key={line.key} className={cn(strong && "border-t")}>
                <th scope="row" className={cn("px-3 py-1.5 text-left align-top", strong ? "font-medium" : "font-normal")}>
                  {line.label}
                  {line.section && (
                    <span className="ml-1.5 text-xs whitespace-nowrap text-muted-foreground">s. {line.section}</span>
                  )}
                  {line.note && <span className="block text-xs font-normal text-muted-foreground">{line.note}</span>}
                </th>
                <td
                  className={cn(
                    "px-3 py-1.5 text-right align-top whitespace-nowrap tabular-nums",
                    strong && "font-medium",
                    line.amount < 0 && "text-muted-foreground",
                  )}
                >
                  {signed(line.amount)}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </details>
  )
}

function RegimeCard({ regime, result }: { regime: Regime; result: ComputeResult }) {
  const r: RegimeResult = result[regime]
  const best = result.recommended === regime
  return (
    <article
      aria-labelledby={`regime-${regime}`}
      className={cn("flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground", best && "border-primary/60")}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-0.5">
          <h2 id={`regime-${regime}`} className="font-heading text-base font-semibold">
            {REGIME_LABEL[regime]}
          </h2>
          <p className="text-xs text-muted-foreground">{REGIME_NOTE[regime]}</p>
        </div>
        {best && (
          <Badge>
            <Check data-icon="inline-start" aria-hidden="true" />
            {result.saving > 0 ? "Lower tax" : "Recommended"}
          </Badge>
        )}
      </div>
      <div>
        <p className="font-heading text-3xl font-semibold tabular-nums">{formatINR(r.totalTax)}</p>
        <p className="text-sm text-muted-foreground">
          Total tax on a taxable income of <span className="tabular-nums">{formatINR(r.taxableIncome)}</span>
        </p>
      </div>
      <p className="text-sm font-medium tabular-nums">{balanceText(r)}</p>
      <Breakdown regime={regime} lines={r.lines} />
    </article>
  )
}

function balanceSentence(result: ComputeResult): string {
  const regime = result.recommended
  const { balance } = result[regime]
  if (balance < 0) return `With the ${regime} regime you get a refund of ${formatINR(-balance)}.`
  if (balance > 0) {
    return `With the ${regime} regime you still owe ${formatINR(balance)}. Pay it as self-assessment tax (challan 280) before you file.`
  }
  return `With the ${regime} regime your tax is already fully paid.`
}

function Headline({ result }: { result: ComputeResult }) {
  const saving = useCountUp(result.saving)
  return (
    <div className="flex flex-col gap-2 rounded-xl border bg-card p-5 text-card-foreground sm:p-6">
      {result.saving > 0 ? (
        <>
          <p className="flex items-center gap-1.5 text-sm font-medium text-success">
            <Sparkles aria-hidden="true" className="size-4" />
            Saving found
          </p>
          <p className="font-heading text-2xl font-semibold text-balance sm:text-3xl">
            The {result.recommended} regime saves you <span className="tabular-nums">{formatINR(saving)}</span>
          </p>
        </>
      ) : (
        <>
          <p className="font-heading text-2xl font-semibold sm:text-3xl">Both regimes cost the same</p>
          <p className="text-muted-foreground">Go with the new regime: it&apos;s the default and needs no investment proofs.</p>
        </>
      )}
      <p className="text-muted-foreground">{balanceSentence(result)}</p>
    </div>
  )
}

export function ResultView({
  result,
  onBack,
  onEditSalary,
}: {
  result: ComputeResult | null
  onBack: () => void
  onEditSalary: () => void
}) {
  if (!result) {
    return (
      <div className="flex flex-col gap-4" aria-busy="true">
        <p className="sr-only">Working out your tax…</p>
        <div className="h-32 animate-pulse rounded-xl bg-muted" />
        <div className="grid gap-4 md:grid-cols-2">
          <div className="h-56 animate-pulse rounded-xl bg-muted" />
          <div className="h-56 animate-pulse rounded-xl bg-muted" />
        </div>
      </div>
    )
  }

  if (isEmptyResult(result)) {
    return (
      <div className="flex flex-col items-start gap-4">
        <Callout title="Nothing to calculate yet">Enter your salary first, then come back here.</Callout>
        <Button size="lg" onPress={onEditSalary}>
          Go to Salary
        </Button>
      </div>
    )
  }

  const order: Regime[] = result.recommended === "new" ? ["new", "old"] : ["old", "new"]

  return (
    <div className="flex flex-col gap-6">
      <Headline result={result} />
      <div className="grid items-start gap-4 md:grid-cols-2">
        {order.map((regime) => (
          <RegimeCard key={regime} regime={regime} result={result} />
        ))}
      </div>
      {result.notes.length > 0 && (
        <section aria-labelledby="notes-heading" className="flex flex-col gap-2">
          <h2 id="notes-heading" className="font-heading text-base font-semibold">
            Worth knowing
          </h2>
          {result.notes.map((note) => (
            <Callout key={note}>{note}</Callout>
          ))}
        </section>
      )}
      <Callout title="Coming next">
        A savings finder that checks every legal deduction you can still claim, a screen-by-screen guide
        for filing on the income tax portal, and CSV backup.
      </Callout>
      <div>
        <Button variant="outline" size="lg" className="h-10 px-4" onPress={onBack}>
          <ArrowLeft data-icon="inline-start" aria-hidden="true" />
          Back
        </Button>
      </div>
    </div>
  )
}
