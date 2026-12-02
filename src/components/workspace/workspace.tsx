"use client"

import { useCallback, useEffect, useRef, type ReactNode } from "react"
import { cn } from "cn"
import { ArrowLeft, ArrowRight, Check } from "lucide-react"
import { Button as AriaButton, Form } from "react-aria-components"

import { Button } from "@/components/ui/button"
import { Progress } from "@/components/ui/progress"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { useVault } from "@/components/vault/vault-provider"
import { TAX_YEAR_LABELS, type TaxInput, type TaxYearId } from "@/lib/tax/input"
import { getYear, type VaultData, type YearData } from "@/lib/vault/data"

import { GuideStep } from "./guide-step"
import { ResultView } from "./result-view"
import { SavingsStep } from "./savings-step"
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
import { LiveAnnouncement, MobileBar, SummaryPanel, type SavingsHint } from "./summary"
import { useTaxResult } from "./use-tax-result"

const YEAR: TaxYearId = "fy2025-26"
const FORM_ID = "step-form"

/** Steps that are plain forms of fields. */
const FORM_BODIES: Partial<Record<StepId, (props: StepProps) => ReactNode>> = {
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

function nextLabel(id: StepId): string {
  if (id === "savings") return "Find savings"
  if (id === "result") return "See my result"
  if (id === "guide") return "Filing guide"
  return "Continue"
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
  const hackerMode = data.settings.hackerMode
  const stepId = toStepId(yearData.step)
  const index = STEPS.findIndex((step) => step.id === stepId)
  const step = STEPS[index]
  const { result, status } = useTaxResult(YEAR, input, hackerMode)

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

  const setHackerMode = useCallback(
    (on: boolean) => updateData((current) => ({ ...current, settings: { ...current.settings, hackerMode: on } })),
    [updateData],
  )

  const openSuggestion = useCallback(
    (id: string) =>
      writeYear((year) =>
        year.openedSuggestions.includes(id) ? year : { ...year, openedSuggestions: [...year.openedSuggestions, id] },
      ),
    [writeYear],
  )

  const changeGuide = useCallback(
    (change: Partial<YearData["guide"]>) => writeYear((year) => ({ ...year, guide: { ...year.guide, ...change } })),
    [writeYear],
  )

  // A new step starts at the top, with focus on its heading so screen readers announce it.
  const headingRef = useRef<HTMLHeadingElement>(null)
  useEffect(() => {
    window.scrollTo({ top: 0 })
    headingRef.current?.focus({ preventScroll: true })
  }, [stepId])

  const isForm = stepId !== "result" && stepId !== "guide"
  const previous = STEPS[index - 1]
  const next = STEPS[index + 1]

  const found = result?.suggestions.filter((s) => s.kind === "found" && s.savingUpTo !== null && s.savingUpTo > s.savingNow) ?? []
  const savingsHint: SavingsHint = {
    count: found.length,
    extra: found.reduce((sum, s) => sum + (s.savingUpTo ?? 0) - s.savingNow, 0),
    onOpen: stepId === "savings" ? undefined : () => goTo("savings"),
  }

  const backButton = (className: string) =>
    previous && (
      <Button variant="outline" size="lg" className={cn("h-10 px-4", className)} onPress={() => goTo(previous.id)}>
        <ArrowLeft data-icon="inline-start" aria-hidden="true" />
        Back
      </Button>
    )

  const continueButton = (className: string) =>
    next &&
    (isForm ? (
      <Button type="submit" form={FORM_ID} size="lg" className={cn("h-10 px-4", className)}>
        {nextLabel(next.id)}
        <ArrowRight data-icon="inline-end" aria-hidden="true" />
      </Button>
    ) : (
      <Button size="lg" className={cn("h-10 px-4", className)} onPress={() => goTo(next.id)}>
        {nextLabel(next.id)}
        <ArrowRight data-icon="inline-end" aria-hidden="true" />
      </Button>
    ))

  // On phones the same buttons live in the bottom bar, so this row shows from tablets up.
  const inlineFooter = (
    <div className="hidden items-center justify-between gap-3 border-t pt-5 md:flex">
      {backButton("") ?? <span />}
      {continueButton("")}
    </div>
  )

  let body: ReactNode
  const FormBody = FORM_BODIES[stepId]
  if (FormBody) {
    body = <FormBody input={input} result={result} update={update} />
  } else if (stepId === "savings") {
    body = (
      <SavingsStep
        input={input}
        result={result}
        update={update}
        hackerMode={hackerMode}
        onHackerMode={setHackerMode}
        opened={yearData.openedSuggestions}
        onOpen={openSuggestion}
        goTo={goTo}
      />
    )
  } else if (stepId === "result") {
    body = <ResultView result={result} onEditSalary={() => goTo("salary")} />
  } else {
    body = <GuideStep year={YEAR} input={input} result={result} guideState={yearData.guide} onGuideChange={changeGuide} />
  }

  return (
    <>
      <div
        className={cn(
          "mx-auto grid w-full max-w-6xl gap-6 px-4 pt-6 md:pb-10",
          isForm
            ? "pb-40 md:grid-cols-[minmax(0,1fr)_260px] lg:grid-cols-[200px_minmax(0,1fr)_280px]"
            : "pb-28 lg:grid-cols-[200px_minmax(0,1fr)]",
        )}
      >
        <StepNav current={stepId} onSelect={goTo} />

        <section aria-labelledby="step-heading" className="flex min-w-0 flex-col gap-5">
          <div className="flex flex-col gap-3">
            <div className="flex flex-col gap-2 lg:hidden">
              <div className="flex items-center justify-between gap-3">
                <span className="text-xs text-muted-foreground">
                  Step {index + 1} of {STEPS.length}
                </span>
                <StepJump current={stepId} onSelect={goTo} />
              </div>
              <Progress
                value={index + 1}
                minValue={0}
                maxValue={STEPS.length}
                valueLabel={`Step ${index + 1} of ${STEPS.length}`}
                aria-label="Progress"
              />
            </div>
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

          {isForm ? (
            <Form
              id={FORM_ID}
              onSubmit={(event) => {
                event.preventDefault()
                if (next) goTo(next.id)
              }}
              className="flex flex-col gap-8"
            >
              {body}
              {inlineFooter}
            </Form>
          ) : (
            <div className="flex flex-col gap-8">
              {body}
              {inlineFooter}
            </div>
          )}
        </section>

        {isForm && (
          <SummaryPanel result={result} status={status} yearLabel={TAX_YEAR_LABELS[YEAR]} savingsHint={savingsHint} />
        )}
      </div>

      <MobileBar
        result={result}
        status={status}
        showTotals={isForm}
        actions={
          <>
            {backButton(next ? "" : "flex-1")}
            {continueButton("flex-1")}
          </>
        }
      />
      <LiveAnnouncement result={result} />
    </>
  )
}

/** On phones and tablets: a menu to jump straight to any step. */
function StepJump({ current, onSelect }: { current: StepId; onSelect: (id: StepId) => void }) {
  return (
    <Select
      aria-label="Jump to a step"
      value={current}
      onChange={(key) => {
        if (key !== null) onSelect(key as StepId)
      }}
    >
      <SelectTrigger className="h-8 max-w-[60vw] text-sm">
        <SelectValue />
      </SelectTrigger>
      <SelectContent>
        {STEPS.map((step, i) => (
          <SelectItem key={step.id} id={step.id} textValue={step.title}>
            {i + 1}. {step.title}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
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
