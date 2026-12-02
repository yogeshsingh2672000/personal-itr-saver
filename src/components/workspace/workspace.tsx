"use client"

import { useCallback, useEffect, useRef, type ReactNode } from "react"
import { cn } from "cn"
import { ArrowLeft, ArrowRight, Check } from "lucide-react"
import { Button as AriaButton, Form } from "react-aria-components"

import { Button } from "@/components/ui/button"
import { Progress, ProgressValue } from "@/components/ui/progress"
import { useVault } from "@/components/vault/vault-provider"
import { TAX_YEAR_LABELS, type TaxInput, type TaxYearId } from "@/lib/tax/input"
import { getYear, type VaultData, type YearData } from "@/lib/vault/data"

import { ResultView } from "./result-view"
import {
  AboutStep,
  DeductionsStep,
  OtherIncomeStep,
  RentStep,
  SalaryStep,
  STEPS,
  TaxesPaidStep,
  type StepId,
  type StepProps,
} from "./steps"
import { LiveAnnouncement, MobileSummaryBar, SummaryPanel } from "./summary"
import { useTaxResult } from "./use-tax-result"

const YEAR: TaxYearId = "fy2025-26"

const STEP_BODIES: Record<Exclude<StepId, "result">, (props: StepProps) => ReactNode> = {
  about: AboutStep,
  salary: SalaryStep,
  rent: RentStep,
  "other-income": OtherIncomeStep,
  deductions: DeductionsStep,
  "taxes-paid": TaxesPaidStep,
}

function toStepId(value: string | undefined): StepId {
  return STEPS.find((step) => step.id === value)?.id ?? "about"
}

export function Workspace() {
  const { session } = useVault()
  if (!session) return null
  return <YearWorkspace data={session.data} />
}

function YearWorkspace({ data }: { data: VaultData }) {
  const { updateData } = useVault()
  const yearData = getYear(data, YEAR)
  const input = yearData.input
  const stepId = toStepId(yearData.step)
  const index = STEPS.findIndex((step) => step.id === stepId)
  const step = STEPS[index]
  const { result, status } = useTaxResult(YEAR, input)

  const writeYear = useCallback(
    (change: (year: YearData) => YearData) =>
      updateData((current) => ({
        ...current,
        years: {
          ...current.years,
          [YEAR]: { ...change(getYear(current, YEAR)), updatedAt: new Date().toISOString() },
        },
      })),
    [updateData],
  )

  const update = useCallback(
    (change: (input: TaxInput) => TaxInput) => writeYear((year) => ({ ...year, input: change(year.input) })),
    [writeYear],
  )

  const goTo = useCallback((id: StepId) => writeYear((year) => ({ ...year, step: id })), [writeYear])

  // A new step starts at the top, with focus on its heading so screen readers announce it.
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo({ top: 0 })
    headingRef.current?.focus({ preventScroll: true })
  }, [stepId])

  const isResult = stepId === "result"
  const previous = STEPS[index - 1]
  const next = STEPS[index + 1]
  const Body = isResult ? null : STEP_BODIES[stepId]

  return (
    <>
      <div
        className={cn(
          "mx-auto grid w-full max-w-6xl gap-6 px-4 pt-6 md:pb-10",
          isResult
            ? "pb-10 lg:grid-cols-[200px_minmax(0,1fr)]"
            : "pb-28 md:grid-cols-[minmax(0,1fr)_260px] lg:grid-cols-[200px_minmax(0,1fr)_280px]",
        )}
      >
        <StepNav current={stepId} onSelect={goTo} />

        <section aria-labelledby="step-heading" className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-3">
            <Progress
              value={index + 1}
              minValue={0}
              maxValue={STEPS.length}
              valueLabel={`Step ${index + 1} of ${STEPS.length}`}
              aria-label="Progress"
              className="gap-2 lg:hidden"
            >
              <ProgressValue className="ml-0 text-xs" />
            </Progress>
            <div className="flex flex-col gap-1">
              <h1
                id="step-heading"
                ref={headingRef}
                tabIndex={-1}
                className="font-heading text-2xl font-semibold tracking-tight outline-none"
              >
                {step.title}
              </h1>
              <p className="text-muted-foreground">{step.intro}</p>
            </div>
          </div>

          {Body ? (
            <Form
              onSubmit={(event) => {
                event.preventDefault()
                if (next) goTo(next.id)
              }}
              className="flex flex-col gap-8"
            >
              <Body input={input} result={result} update={update} />
              <div className="flex items-center justify-between gap-3 border-t pt-5">
                {previous ? (
                  <Button variant="outline" size="lg" className="h-10 px-4" onPress={() => goTo(previous.id)}>
                    <ArrowLeft data-icon="inline-start" aria-hidden="true" />
                    Back
                  </Button>
                ) : (
                  <span />
                )}
                <Button type="submit" size="lg" className="h-10 px-4">
                  {next?.id === "result" ? "See my result" : "Continue"}
                  <ArrowRight data-icon="inline-end" aria-hidden="true" />
                </Button>
              </div>
            </Form>
          ) : (
            <ResultView
              result={result}
              onBack={() => previous && goTo(previous.id)}
              onEditSalary={() => goTo("salary")}
            />
          )}
        </section>

        {!isResult && <SummaryPanel result={result} status={status} yearLabel={TAX_YEAR_LABELS[YEAR]} />}
      </div>

      {!isResult && <MobileSummaryBar result={result} status={status} />}
      <LiveAnnouncement result={result} />
    </>
  )
}

/** The list of steps on wide screens. Any step can be opened directly. */
function StepNav({ current, onSelect }: { current: StepId; onSelect: (id: StepId) => void }) {
  const currentIndex = STEPS.findIndex((step) => step.id === current)
  return (
    <nav aria-label="Steps" className="hidden lg:block">
      <ol className="sticky top-6 flex flex-col gap-1">
        {STEPS.map((step, i) => {
          const isCurrent = step.id === current
          const isDone = i < currentIndex
          const Icon = step.icon
          return (
            <li key={step.id}>
              <AriaButton
                onPress={() => onSelect(step.id)}
                aria-current={isCurrent ? "step" : undefined}
                className={cn(
                  "flex w-full items-center gap-2.5 rounded-lg px-2.5 py-2 text-left text-sm outline-none transition-colors hover:bg-muted focus-visible:ring-3 focus-visible:ring-ring/50",
                  isCurrent ? "bg-muted font-medium text-foreground" : "text-muted-foreground",
                )}
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    "flex size-6 shrink-0 items-center justify-center rounded-full border",
                    isCurrent && "border-primary bg-primary text-primary-foreground",
                    isDone && "border-success/40 bg-success-soft text-success",
                  )}
                >
                  {isDone ? <Check className="size-3.5" /> : <Icon className="size-3.5" />}
                </span>
                {step.title}
                {isDone && <span className="sr-only">(visited)</span>}
              </AriaButton>
            </li>
          )
        })}
      </ol>
    </nav>
  )
}
