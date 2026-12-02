"use client"

import { useEffect, useId, useState } from "react"
import { cn } from "cn"
import { Check, Copy, PartyPopper } from "lucide-react"
import { Button as AriaButton } from "react-aria-components"

import { Callout } from "@/components/callout"
import { CheckboxField, ChoiceCards } from "@/components/form/choice-cards"
import { Progress, ProgressValue } from "@/components/ui/progress"
import { formatINR } from "@/lib/money"
import type { Guide, GuideScreen, GuideValue } from "@/lib/tax/guide"
import type { TaxInput, TaxYearId } from "@/lib/tax/input"
import type { ComputeResult, Regime } from "@/lib/tax/result"
import type { YearData } from "@/lib/vault/data"

/** Fetches the guide from the server a moment after the inputs settle. */
function useGuide(year: TaxYearId, input: TaxInput, regime: Regime | undefined, revising: boolean) {
  const [guide, setGuide] = useState<Guide | null>(null)
  const [failed, setFailed] = useState(false)
  const body = JSON.stringify({ year, input, regime, revising })

  useEffect(() => {
    const controller = new AbortController()
    const timer = setTimeout(async () => {
      try {
        const response = await fetch("/api/guide", {
          method: "POST",
          headers: { "content-type": "application/json" },
          body,
          signal: controller.signal,
        })
        if (!response.ok) throw new Error(`HTTP ${response.status}`)
        setGuide((await response.json()) as Guide)
        setFailed(false)
      } catch {
        if (!controller.signal.aborted) setFailed(true)
      }
    }, 200)
    return () => {
      clearTimeout(timer)
      controller.abort()
    }
  }, [body])

  return { guide, failed }
}

function CopyButton({ value }: { value: GuideValue }) {
  const [copied, setCopied] = useState(false)
  useEffect(() => {
    if (!copied) return
    const timer = setTimeout(() => setCopied(false), 1500)
    return () => clearTimeout(timer)
  }, [copied])

  return (
    <AriaButton
      aria-label={copied ? "Copied" : `Copy ${value.copy}`}
      onPress={async () => {
        try {
          await navigator.clipboard.writeText(value.copy)
          setCopied(true)
        } catch {
          // Clipboard blocked: the value is on screen to type in.
        }
      }}
      className="flex size-9 shrink-0 items-center justify-center rounded-md border text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
    >
      {copied ? <Check aria-hidden="true" className="size-4 text-success" /> : <Copy aria-hidden="true" className="size-4" />}
    </AriaButton>
  )
}

function ValueRow({ value }: { value: GuideValue }) {
  const shown = typeof value.value === "number" ? formatINR(value.value) : value.value
  return (
    <li className="flex flex-col gap-2 border-t py-2.5 first:border-t-0 sm:flex-row sm:items-start sm:justify-between sm:gap-4">
      <div className="flex min-w-0 flex-col gap-0.5">
        <span className="text-sm">{value.label}</span>
        {value.note && <span className="text-xs text-muted-foreground">{value.note}</span>}
      </div>
      <div className="flex shrink-0 items-center gap-2 sm:justify-end">
        <span className="font-medium tabular-nums">{shown}</span>
        <CopyButton value={value} />
      </div>
    </li>
  )
}

function ScreenCard({
  screen,
  number,
  done,
  onDone,
}: {
  screen: GuideScreen
  number: number
  done: boolean
  onDone: (done: boolean) => void
}) {
  const headingId = useId()
  return (
    <section
      aria-labelledby={headingId}
      className={cn("flex flex-col gap-3 rounded-xl border bg-card p-4 text-card-foreground", done && "border-success/40")}
    >
      <div className="flex items-start gap-3">
        <span
          aria-hidden="true"
          className={cn(
            "flex size-7 shrink-0 items-center justify-center rounded-full border text-sm font-medium",
            done ? "border-success/40 bg-success-soft text-success" : "bg-muted",
          )}
        >
          {done ? <Check className="size-4" /> : number}
        </span>
        <div className="flex min-w-0 flex-col gap-0.5">
          <h2 id={headingId} className="font-heading text-base font-semibold">
            <span className="sr-only">Screen {number}: </span>
            {screen.title}
          </h2>
          {screen.where && <p className="text-xs text-muted-foreground">On the portal: {screen.where}</p>}
        </div>
      </div>

      {screen.steps.length > 0 && (
        <ol className="list-decimal space-y-1.5 pl-5 text-sm">
          {screen.steps.map((step) => (
            <li key={step}>{step}</li>
          ))}
        </ol>
      )}

      {screen.values.length > 0 && (
        <div className="rounded-lg border px-3">
          <ul aria-label={`Values for ${screen.title}`}>
            {screen.values.map((value) => (
              <ValueRow key={value.label} value={value} />
            ))}
          </ul>
        </div>
      )}

      {screen.tips.map((tip) => (
        <Callout key={tip}>{tip}</Callout>
      ))}

      <CheckboxField isSelected={done} onChange={onDone}>
        Done with this screen
      </CheckboxField>
    </section>
  )
}

export function GuideStep({
  year,
  input,
  result,
  guideState,
  onGuideChange,
}: {
  year: TaxYearId
  input: TaxInput
  result: ComputeResult | null
  guideState: YearData["guide"]
  onGuideChange: (change: Partial<YearData["guide"]>) => void
}) {
  const { guide, failed } = useGuide(year, input, guideState.regime, guideState.revising)

  const regimeOptions = (["new", "old"] as const).map((regime) => ({
    value: regime,
    title: regime === "new" ? "New regime" : "Old regime",
    description: result
      ? `${formatINR(result[regime].totalTax)} tax${result.recommended === regime && result.saving > 0 ? " · cheaper" : ""}`
      : undefined,
  }))

  const doneCount = guide ? guide.screens.filter((s) => guideState.done.includes(s.id)).length : 0
  const allDone = guide !== null && doneCount === guide.screens.length

  return (
    <div className="flex flex-col gap-6">
      <div className="flex flex-col gap-5 rounded-xl border bg-card p-4">
        <ChoiceCards
          label="Have you already filed your return for this year?"
          options={[
            { value: "first", title: "No, this is my first return" },
            { value: "revise", title: "Yes, I want to revise it", description: "Fix or add something" },
          ]}
          value={guideState.revising ? "revise" : "first"}
          onChange={(answer) => onGuideChange({ revising: answer === "revise" })}
          columns={2}
        />
        <ChoiceCards
          label="Which regime will you file in?"
          description={guide?.filing.oldRegimeAllowed === false ? "A late return can only use the new regime." : undefined}
          options={regimeOptions}
          value={guide?.regime ?? guideState.regime ?? result?.recommended ?? "new"}
          onChange={(regime) => onGuideChange({ regime })}
          columns={2}
        />
      </div>

      {failed && !guide && (
        <Callout tone="danger" title="Couldn't load the guide">
          Check your internet connection. We&apos;ll try again when you change an answer.
        </Callout>
      )}

      {!guide ? (
        !failed && (
          <div className="flex flex-col gap-3" aria-busy="true">
            <p className="sr-only">Preparing your guide…</p>
            <div className="h-24 animate-pulse rounded-xl bg-muted" />
            <div className="h-56 animate-pulse rounded-xl bg-muted" />
          </div>
        )
      ) : (
        <>
          <Callout
            tone={!guide.filing.open ? "danger" : guide.filing.fee > 0 || guide.filing.section === "139(4)" ? "warning" : "info"}
            title={`Filing as ${guide.filing.portalOption}`}
          >
            {guide.filing.message}
            {guide.regimeNote && <span className="mt-1 block">{guide.regimeNote}</span>}
          </Callout>

          {!guide.eligible ? (
            <Callout tone="danger" title="ITR-1 isn't the right form for you">
              {guide.ineligibleReasons.join(" ")}
            </Callout>
          ) : (
            <>
              <details className="rounded-xl border bg-card">
                <summary className="cursor-pointer rounded-xl px-4 py-3 text-sm font-medium outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
                  Check that ITR-1 is right for you
                </summary>
                <ul className="list-disc space-y-1 px-4 pb-4 pl-9 text-sm text-muted-foreground">
                  {guide.eligibilityChecklist.map((line) => (
                    <li key={line}>{line}</li>
                  ))}
                </ul>
              </details>

              <Progress
                value={doneCount}
                minValue={0}
                maxValue={guide.screens.length}
                valueLabel={`${doneCount} of ${guide.screens.length} screens done`}
                aria-label="Filing progress"
                className="gap-2"
              >
                <ProgressValue className="ml-0 text-sm" />
              </Progress>

              {guide.screens.map((screen, index) => (
                <ScreenCard
                  key={screen.id}
                  screen={screen}
                  number={index + 1}
                  done={guideState.done.includes(screen.id)}
                  onDone={(isDone) =>
                    onGuideChange({
                      done: isDone ? [...new Set([...guideState.done, screen.id])] : guideState.done.filter((id) => id !== screen.id),
                    })
                  }
                />
              ))}

              {allDone && (
                <p role="status" className="flex items-center gap-2 rounded-xl bg-success-soft p-4 text-sm font-medium">
                  <PartyPopper aria-hidden="true" className="size-5 text-success" />
                  All done. Your return counts as filed once it&apos;s e-verified.
                </p>
              )}

              <Callout title="If a label doesn't match">
                The portal&apos;s wording can change a little from year to year. Look for the closest match, and trust
                Form 16, AIS and 26AS over anything pre-filled that looks wrong.
              </Callout>
            </>
          )}
        </>
      )}
    </div>
  )
}
