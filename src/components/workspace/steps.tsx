"use client"

import { useState } from "react"
import {
  Briefcase,
  HandCoins,
  Home,
  PiggyBank,
  Receipt,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react"

import { Callout } from "@/components/callout"
import { CheckboxField, ChoiceCards } from "@/components/form/choice-cards"
import { MoneyField } from "@/components/form/money-field"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatINR } from "@/lib/money"
import { RENT_CITIES, type AgeGroup, type RentCity, type TaxInput } from "@/lib/tax/input"
import type { ComputeResult } from "@/lib/tax/result"

export type StepId = "about" | "salary" | "rent" | "other-income" | "deductions" | "taxes-paid" | "result"

export const STEPS: { id: StepId; title: string; intro: string; icon: LucideIcon }[] = [
  {
    id: "about",
    title: "About you",
    intro: "A couple of quick questions so we use the right tax slabs.",
    icon: UserRound,
  },
  {
    id: "salary",
    title: "Salary",
    intro: "Copy these from Form 16 Part B, which your employer gives you by mid-June.",
    icon: Briefcase,
  },
  {
    id: "rent",
    title: "Rent and allowances",
    intro: "Rent can cut your tax a lot in the old regime. We work out the HRA exemption for you.",
    icon: Home,
  },
  {
    id: "other-income",
    title: "Other income",
    intro: "Interest and dividends are taxable too. Your AIS on the tax portal lists them.",
    icon: PiggyBank,
  },
  {
    id: "deductions",
    title: "Deductions",
    intro: "These lower your tax in the old regime only. Fill them in anyway so we can compare both fairly.",
    icon: HandCoins,
  },
  {
    id: "taxes-paid",
    title: "Taxes already paid",
    intro: "Tax already cut from your salary and elsewhere. This decides your refund.",
    icon: Receipt,
  },
  {
    id: "result",
    title: "Your result",
    intro: "Both regimes side by side, with every step of the calculation.",
    icon: Sparkles,
  },
]

type Group = "salary" | "hra" | "otherIncome" | "houseProperty" | "deductions" | "taxesPaid"

export type StepProps = {
  input: TaxInput
  result: ComputeResult | null
  update: (change: (input: TaxInput) => TaxInput) => void
}

function usePatch(update: StepProps["update"]) {
  return <G extends Group>(group: G, values: Partial<TaxInput[G]>) =>
    update((input) => ({ ...input, [group]: { ...input[group], ...values } }))
}

function resultLine(result: ComputeResult | null, regime: "old" | "new", key: string): number | null {
  const line = result?.[regime].lines.find((l) => l.key === key)
  return line ? Math.abs(line.amount) : null
}

const AGE_OPTIONS: { value: AgeGroup; title: string; description: string }[] = [
  { value: "below60", title: "Below 60", description: "Most people" },
  { value: "60to79", title: "60 to 79", description: "Senior citizen" },
  { value: "80plus", title: "80 or older", description: "Super senior citizen" },
]

export function AboutStep({ input, update }: StepProps) {
  return (
    <div className="flex flex-col gap-6">
      <ChoiceCards
        label="How old were you on 31 March 2026?"
        description="Senior citizens get a higher tax-free limit in the old regime."
        options={AGE_OPTIONS}
        value={input.ageGroup}
        onChange={(ageGroup) => update((i) => ({ ...i, ageGroup }))}
      />
      <Callout title="What this version covers">
        Residents of India with salary, interest and dividend income, for FY 2025-26. Capital gains,
        rental income and freelance income are coming in later updates.
      </Callout>
    </div>
  )
}

export function SalaryStep({ input, update }: StepProps) {
  const patch = usePatch(update)
  const s = input.salary
  return (
    <div className="flex flex-col gap-5">
      <MoneyField
        label="Gross salary"
        value={s.gross}
        onChange={(gross) => patch("salary", { gross })}
        description="Form 16 Part B, the 'Gross salary' total. It already includes allowances like HRA and LTA."
      />
      <MoneyField
        label="Basic salary + DA for the year"
        value={s.basicDa}
        onChange={(basicDa) => patch("salary", { basicDa })}
        description="Add up basic pay and dearness allowance from your payslips. We need it for the HRA and NPS limits."
      />
      <MoneyField
        label="Employer's contribution to your NPS"
        value={input.employerNps}
        onChange={(employerNps) => update((i) => ({ ...i, employerNps }))}
        description="Shown in payslips or Form 16 under section 80CCD(2). Leave empty if your employer doesn't pay into NPS. It lowers tax in both regimes."
      />
      <CheckboxField
        isSelected={s.governmentEmployer}
        onChange={(governmentEmployer) => patch("salary", { governmentEmployer })}
      >
        My employer is the Central or a State Government
        <span className="block text-muted-foreground">Raises the old-regime NPS limit from 10% to 14% of basic + DA.</span>
      </CheckboxField>
      <MoneyField
        label="Professional tax"
        value={s.professionalTax}
        onChange={(professionalTax) => patch("salary", { professionalTax })}
        description="Form 16 Part B, 'Tax on employment u/s 16(iii)'. Usually ₹2,500 or less. Counts in the old regime only."
      />
    </div>
  )
}

const CITY_LABELS: Record<RentCity, string> = {
  delhi: "Delhi",
  mumbai: "Mumbai",
  kolkata: "Kolkata",
  chennai: "Chennai",
  bengaluru: "Bengaluru",
  hyderabad: "Hyderabad",
  pune: "Pune",
  ahmedabad: "Ahmedabad",
  other: "Somewhere else",
}

export function RentStep({ input, result, update }: StepProps) {
  const patch = usePatch(update)
  const [paysRent, setPaysRent] = useState(input.hra.rentPaid > 0 || input.hra.received > 0)
  const hraExempt = resultLine(result, "old", "hra")
  const s = input.salary

  return (
    <div className="flex flex-col gap-5">
      <ChoiceCards
        label="Did you live in a rented home during the year?"
        options={[
          { value: "yes", title: "Yes, I paid rent" },
          { value: "no", title: "No" },
        ]}
        value={paysRent ? "yes" : "no"}
        onChange={(answer) => {
          setPaysRent(answer === "yes")
          if (answer === "no") patch("hra", { received: 0, rentPaid: 0 })
        }}
      />
      {paysRent && (
        <div className="flex flex-col gap-5 rounded-lg border p-4">
          <MoneyField
            label="HRA received from your employer"
            value={input.hra.received}
            onChange={(received) => patch("hra", { received })}
            description="Total house rent allowance for the year, from payslips or Form 16."
          />
          <MoneyField
            label="Rent you paid for the year"
            value={input.hra.rentPaid}
            onChange={(rentPaid) => patch("hra", { rentPaid })}
            description="Keep rent receipts. If rent is over ₹1 lakh a year, you also need your landlord's PAN."
          />
          <Select
            value={input.hra.city}
            onChange={(key) => {
              if (key !== null) patch("hra", { city: key as RentCity })
            }}
            className="flex w-full flex-col gap-1.5"
          >
            <Label>City you rented in</Label>
            <SelectTrigger className="h-10">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {RENT_CITIES.map((city) => (
                <SelectItem key={city} id={city}>
                  {CITY_LABELS[city]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {input.hra.received > 0 && s.basicDa === 0 && (
            <Callout tone="warning">Add your basic salary + DA in the Salary step to work out the HRA exemption.</Callout>
          )}
          {hraExempt !== null && hraExempt > 0 && (
            <p className="rounded-lg bg-success-soft p-3 text-sm">
              <span className="font-medium">HRA exemption: {formatINR(hraExempt)}</span>{" "}
              <span className="text-muted-foreground">(old regime only)</span>
            </p>
          )}
        </div>
      )}
      <MoneyField
        label="Leave travel concession (LTA) exempt"
        value={s.lta}
        onChange={(lta) => patch("salary", { lta })}
        description="The LTA exemption under section 10(5) shown in Form 16. Old regime only."
      />
      <MoneyField
        label="Other allowances exempt in the old regime"
        value={s.otherExemptOldRegime}
        onChange={(otherExemptOldRegime) => patch("salary", { otherExemptOldRegime })}
        description="Any other section 10 exemptions in Form 16, like children's education allowance."
      />
      <MoneyField
        label="Gratuity or leave encashment exempt"
        value={s.exemptBothRegimes}
        onChange={(exemptBothRegimes) => patch("salary", { exemptBothRegimes })}
        description="Only if you retired or left a job and received these. Exempt in both regimes. Most people leave this empty."
      />
    </div>
  )
}

export function OtherIncomeStep({ input, update }: StepProps) {
  const patch = usePatch(update)
  const o = input.otherIncome
  return (
    <div className="flex flex-col gap-5">
      <MoneyField
        label="Savings account interest"
        value={o.savingsInterest}
        onChange={(savingsInterest) => patch("otherIncome", { savingsInterest })}
        description="Interest from all your savings accounts. Your bank's interest certificate or AIS shows it."
      />
      <MoneyField
        label="Fixed and recurring deposit interest"
        value={o.depositInterest}
        onChange={(depositInterest) => patch("otherIncome", { depositInterest })}
        description="FDs, RDs and post office deposits. Banks report this in your AIS."
      />
      <MoneyField
        label="Dividends"
        value={o.dividends}
        onChange={(dividends) => patch("otherIncome", { dividends })}
        description="From shares and mutual funds. AIS lists every dividend."
      />
      <MoneyField
        label="Any other income"
        value={o.other}
        onChange={(other) => patch("otherIncome", { other })}
        description="Taxed at slab rates, like interest on an income tax refund."
      />
    </div>
  )
}

export function DeductionsStep({ input, update }: StepProps) {
  const patch = usePatch(update)
  const d = input.deductions
  return (
    <div className="flex flex-col gap-5">
      <MoneyField
        label="80C investments and payments"
        value={d.sec80C}
        onChange={(sec80C) => patch("deductions", { sec80C })}
        description="PF from your salary, PPF, ELSS funds, life insurance, home loan principal, children's tuition fees, tax-saver FDs. Enter the full total; we apply the ₹1,50,000 limit."
      />
      <MoneyField
        label="Your own extra NPS contribution"
        value={d.sec80CCD1B}
        onChange={(sec80CCD1B) => patch("deductions", { sec80CCD1B })}
        description="Section 80CCD(1B), on top of 80C. Up to ₹50,000."
      />
      <MoneyField
        label="Health insurance for you, spouse and children"
        value={d.healthSelf}
        onChange={(healthSelf) => patch("deductions", { healthSelf })}
        description="Premiums plus preventive check-ups (up to ₹5,000). Limit ₹25,000, or ₹50,000 if you're 60 or older."
      />
      <div className="flex flex-col gap-3">
        <MoneyField
          label="Health insurance for your parents"
          value={d.healthParents}
          onChange={(healthParents) => patch("deductions", { healthParents })}
          description="Premiums you paid for your parents. Limit ₹25,000, or ₹50,000 if either is 60 or older."
        />
        <CheckboxField
          isSelected={d.parentsSenior}
          onChange={(parentsSenior) => patch("deductions", { parentsSenior })}
        >
          At least one parent is 60 or older
        </CheckboxField>
      </div>
      <MoneyField
        label="Home loan interest (house you live in)"
        value={input.houseProperty.selfOccupiedInterest}
        onChange={(selfOccupiedInterest) => patch("houseProperty", { selfOccupiedInterest })}
        description="Interest only, not principal (principal goes in 80C). From your bank's certificate. Up to ₹2,00,000."
      />
      <MoneyField
        label="Education loan interest"
        value={d.sec80E}
        onChange={(sec80E) => patch("deductions", { sec80E })}
        description="Section 80E: interest on a loan for higher studies for you, your spouse or children. No upper limit."
      />
      <MoneyField
        label="Donations (80G deduction)"
        value={d.sec80G}
        onChange={(sec80G) => patch("deductions", { sec80G })}
        description="The deduction amount, not the donation: 100% or 50% depending on the charity, as shown on its receipt."
      />
    </div>
  )
}

export function TaxesPaidStep({ input, update }: StepProps) {
  const patch = usePatch(update)
  const t = input.taxesPaid
  return (
    <div className="flex flex-col gap-5">
      <MoneyField
        label="Tax deducted by your employer"
        value={t.tdsSalary}
        onChange={(tdsSalary) => patch("taxesPaid", { tdsSalary })}
        description="Form 16 Part A, total tax deducted. Add it up if you had more than one employer."
      />
      <MoneyField
        label="Other TDS and TCS"
        value={t.tdsOther}
        onChange={(tdsOther) => patch("taxesPaid", { tdsOther })}
        description="Tax deducted by banks and others. Form 26AS or AIS shows it."
      />
      <MoneyField
        label="Advance or self-assessment tax"
        value={t.advanceTax}
        onChange={(advanceTax) => patch("taxesPaid", { advanceTax })}
        description="Tax you paid yourself through challan 280 for this year."
      />
    </div>
  )
}
