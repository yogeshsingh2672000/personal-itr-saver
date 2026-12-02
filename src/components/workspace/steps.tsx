"use client"

import { useState } from "react"
import {
  Briefcase,
  HandCoins,
  Home,
  ListChecks,
  PiggyBank,
  Receipt,
  ScanSearch,
  Sparkles,
  UserRound,
  type LucideIcon,
} from "lucide-react"

import { Callout } from "@/components/callout"
import { CheckboxField, ChoiceCards } from "@/components/form/choice-cards"
import { FieldHelp } from "@/components/form/field-help"
import { MoneyField } from "@/components/form/money-field"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatINR } from "@/lib/money"
import { RENT_CITIES, type AgeGroup, type RentCity, type TaxInput } from "@/lib/tax/input"
import type { ComputeResult } from "@/lib/tax/result"

// Every field has a plain-English description (what it is, where to find it) and a worked
// example with numbers. Avoid legal wording; when a section number helps someone match their
// Form 16, put it in brackets after the plain name.

export type StepId =
  | "about"
  | "salary"
  | "rent"
  | "other-income"
  | "deductions"
  | "taxes-paid"
  | "savings"
  | "result"
  | "guide"

export const STEPS: { id: StepId; title: string; intro: string; icon: LucideIcon }[] = [
  {
    id: "about",
    title: "About you",
    intro: "A quick question so we use the right tax rates for you.",
    icon: UserRound,
  },
  {
    id: "salary",
    title: "Salary",
    intro:
      "Keep your Form 16 handy. It's the yearly salary certificate your employer gives you by mid-June. Part B has the salary breakup.",
    icon: Briefcase,
  },
  {
    id: "rent",
    title: "Rent and allowances",
    intro: "Paying rent can cut your tax a lot in the old regime. We work out the tax-free part for you.",
    icon: Home,
  },
  {
    id: "other-income",
    title: "Other income",
    intro:
      "Bank interest and dividends are taxed too. Your AIS (Annual Information Statement) on the income tax website lists all of them.",
    icon: PiggyBank,
  },
  {
    id: "deductions",
    title: "Deductions",
    intro:
      "Money you invested or spent that the old regime lets you subtract from your income. The new regime ignores most of these, but fill them in so we can compare both fairly.",
    icon: HandCoins,
  },
  {
    id: "taxes-paid",
    title: "Taxes already paid",
    intro: "Tax that was already paid for you during the year. This decides whether you get a refund or still owe something.",
    icon: Receipt,
  },
  {
    id: "savings",
    title: "Savings finder",
    intro: "Legal ways to pay less tax, based on what you did this year. Each one shows how much it saves.",
    icon: ScanSearch,
  },
  {
    id: "result",
    title: "Your result",
    intro: "Both regimes side by side, with every step of the calculation.",
    icon: Sparkles,
  },
  {
    id: "guide",
    title: "Filing guide",
    intro: "Screen-by-screen steps for the income tax portal, with every value to enter.",
    icon: ListChecks,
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
        description="People aged 60 or more pay less tax in the old regime."
        example="Born in 1965? You were 60 or 61 on that date, so pick 60 to 79."
        options={AGE_OPTIONS}
        value={input.ageGroup}
        onChange={(ageGroup) => update((i) => ({ ...i, ageGroup }))}
      />
      <Callout title="What this version covers">
        People living in India with income from salary, bank interest and dividends, for the year April 2025
        to March 2026. Profit from selling shares or property, rent you earn, and freelance income are coming
        in later updates.
      </Callout>
    </div>
  )
}

export function SalaryStep({ input, update }: StepProps) {
  const patch = usePatch(update)
  const s = input.salary
  return (
    <div className="flex flex-col gap-6">
      <MoneyField
        label="Total salary for the year (gross salary)"
        value={s.gross}
        onChange={(gross) => patch("salary", { gross })}
        description="Everything your employer paid you in the year before any tax or PF was cut, including allowances and bonus. Form 16 Part B calls it 'Gross Salary'."
        example="₹1,00,000 a month plus a ₹1,00,000 bonus → enter 13,00,000."
      />
      <MoneyField
        label="Basic pay for the year (plus DA, if you get it)"
        value={s.basicDa}
        onChange={(basicDa) => patch("salary", { basicDa })}
        description="Basic pay is the fixed core of your salary, shown on every payslip. DA (dearness allowance) is paid mostly by government employers. We need this to work out your rent and NPS limits."
        example="Payslip shows Basic ₹40,000 a month and no DA → enter 4,80,000."
      />
      <MoneyField
        label="Your employer's contribution to your NPS"
        value={input.employerNps}
        onChange={(employerNps) => update((i) => ({ ...i, employerNps }))}
        description="Money your employer puts into your NPS pension account on top of your salary. Payslips may call it 'Employer NPS'; Form 16 lists it under 80CCD(2). It lowers tax in both regimes. Leave empty if there's none."
        example="Your employer adds ₹4,000 a month to your NPS → enter 48,000."
      />
      <CheckboxField
        isSelected={s.governmentEmployer}
        onChange={(governmentEmployer) => patch("salary", { governmentEmployer })}
        description="This raises the old-regime NPS limit from 10% to 14% of your basic pay."
        example="Working for a private company or a public-sector bank? Leave it unticked."
      >
        My employer is the Central or a State Government
      </CheckboxField>
      <MoneyField
        label="Professional tax"
        value={s.professionalTax}
        onChange={(professionalTax) => patch("salary", { professionalTax })}
        description="A small state tax on jobs, cut from your salary in states like Maharashtra and Karnataka. Form 16 Part B calls it 'Tax on employment'. It counts in the old regime only."
        example="₹200 cut from your salary every month → enter 2,400."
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
    <div className="flex flex-col gap-6">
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
        <div className="flex flex-col gap-6 rounded-lg border p-4">
          <MoneyField
            label="House rent allowance (HRA) from your employer"
            value={input.hra.received}
            onChange={(received) => patch("hra", { received })}
            description="The rent allowance part of your salary for the whole year. Your payslip shows it as 'HRA'."
            example="Payslip shows HRA ₹20,000 a month → enter 2,40,000."
          />
          <MoneyField
            label="Rent you paid for the year"
            value={input.hra.rentPaid}
            onChange={(rentPaid) => patch("hra", { rentPaid })}
            description="Only the rent: not the security deposit or electricity bills. Keep your rent receipts. If the year's rent is over ₹1 lakh, you also need your landlord's PAN."
            example="₹25,000 a month for all 12 months → enter 3,00,000."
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
            <FieldHelp
              description="Delhi, Mumbai, Kolkata and Chennai get a bigger tax-free amount (50% of basic pay instead of 40%)."
              example="Rented in Noida or Gurugram? Pick Somewhere else: only the city itself counts."
            />
            <SelectContent>
              {RENT_CITIES.map((city) => (
                <SelectItem key={city} id={city}>
                  {CITY_LABELS[city]}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          {input.hra.received === 0 && input.hra.rentPaid > 0 && (
            <Callout title="No HRA in your salary?">
              You can still save on rent under section 80GG. The Savings finder step works it out.
            </Callout>
          )}
          {input.hra.received > 0 && s.basicDa === 0 && (
            <Callout tone="warning">Add your basic pay in the Salary step so we can work out the tax-free part.</Callout>
          )}
          {hraExempt !== null && hraExempt > 0 && (
            <p className="rounded-lg bg-success-soft p-3 text-sm">
              <span className="font-medium">Tax-free part of your HRA: {formatINR(hraExempt)}</span>{" "}
              <span className="text-muted-foreground">(old regime only)</span>
            </p>
          )}
        </div>
      )}
      <MoneyField
        label="Leave travel allowance (LTA) you claimed tax-free"
        value={s.lta}
        onChange={(lta) => patch("salary", { lta })}
        description="Travel allowance your employer paid tax-free for a trip within India, after you showed them tickets. Form 16 Part B lists it under 'section 10(5)'. Old regime only."
        example="You submitted ₹30,000 of train tickets for a family trip, and Form 16 shows ₹30,000 exempt → enter 30,000."
      />
      <MoneyField
        label="Other tax-free allowances (old regime)"
        value={s.otherExemptOldRegime}
        onChange={(otherExemptOldRegime) => patch("salary", { otherExemptOldRegime })}
        description="Any other allowance Form 16 lists as exempt under section 10. Don't repeat HRA or LTA here."
        example="Form 16 shows children's education allowance of ₹2,400 as exempt → enter 2,400."
      />
      <MoneyField
        label="Tax-free gratuity or leave encashment"
        value={s.exemptBothRegimes}
        onChange={(exemptBothRegimes) => patch("salary", { exemptBothRegimes })}
        description="Only if you retired or left a job and were paid gratuity or unused leave. Enter the tax-free part your Form 16 shows. Most people leave this empty."
        example="You left a job after 6 years and Form 16 shows ₹1,50,000 of gratuity as exempt → enter 1,50,000."
      />
    </div>
  )
}

export function OtherIncomeStep({ input, update }: StepProps) {
  const patch = usePatch(update)
  const o = input.otherIncome
  return (
    <div className="flex flex-col gap-6">
      <MoneyField
        label="Savings account interest"
        value={o.savingsInterest}
        onChange={(savingsInterest) => patch("otherIncome", { savingsInterest })}
        description="Interest all your savings accounts paid during the year. Add up every bank. Your AIS or bank passbook shows it."
        example="₹6,500 from one bank and ₹3,000 from another → enter 9,500."
      />
      <MoneyField
        label="Fixed and recurring deposit interest"
        value={o.depositInterest}
        onChange={(depositInterest) => patch("otherIncome", { depositInterest })}
        description="Interest earned this year on FDs, RDs and post office deposits, even if it was added back to the deposit instead of paid out. Banks report it in your AIS."
        example="An FD of ₹2,00,000 at 7% a year → about 14,000."
      />
      <MoneyField
        label="Dividends"
        value={o.dividends}
        onChange={(dividends) => patch("otherIncome", { dividends })}
        description="Money companies and mutual funds paid you out of their profits. Enter the amount before any tax was cut. AIS lists every dividend."
        example="Two companies paid you ₹800 and ₹1,200 → enter 2,000."
      />
      <MoneyField
        label="Any other income"
        value={o.other}
        onChange={(other) => patch("otherIncome", { other })}
        description="Anything else taxed at normal rates, like interest the tax department paid on your refund. Don't include profit from selling shares or property."
        example="AIS shows ₹1,150 interest on last year's tax refund → enter 1,150."
      />
    </div>
  )
}

export function DeductionsStep({ input, update }: StepProps) {
  const patch = usePatch(update)
  const d = input.deductions
  return (
    <div className="flex flex-col gap-6">
      <MoneyField
        label="Tax-saving investments and payments (80C)"
        value={d.sec80C}
        onChange={(sec80C) => patch("deductions", { sec80C })}
        description="Add up: PF cut from your salary, PPF, ELSS mutual funds, life insurance premiums, the principal part of home loan EMIs, children's school tuition fees and 5-year tax-saver FDs. Enter the full total; we apply the ₹1,50,000 limit."
        example="PF ₹57,600 + life insurance ₹25,000 + school fees ₹40,000 → enter 1,22,600."
      />
      <MoneyField
        label="Your own extra NPS contribution (80CCD(1B))"
        value={d.sec80CCD1B}
        onChange={(sec80CCD1B) => patch("deductions", { sec80CCD1B })}
        description="Money you put into your NPS pension account yourself, not your employer's share. Up to ₹50,000, on top of the 80C limit."
        example="You paid ₹50,000 into NPS yourself in March → enter 50,000."
      />
      <div className="flex flex-col gap-3">
        <MoneyField
          label="Health insurance for you, your spouse and children (80D)"
          value={d.healthSelf}
          onChange={(healthSelf) => patch("deductions", { healthSelf })}
          description="Premiums you paid yourself (not your employer), plus up to ₹5,000 of health check-ups. Only check-ups can be paid in cash. Limit ₹25,000, or ₹50,000 if you or your spouse are 60 or older."
          example="Family policy ₹18,000 + a ₹3,000 health check-up → enter 21,000."
        />
        <CheckboxField
          isSelected={d.spouseSenior}
          onChange={(spouseSenior) => patch("deductions", { spouseSenior })}
        >
          My spouse is 60 or older
        </CheckboxField>
      </div>
      <div className="flex flex-col gap-3">
        <MoneyField
          label="Health insurance for your parents (80D)"
          value={d.healthParents}
          onChange={(healthParents) => patch("deductions", { healthParents })}
          description="Premiums you paid for your parents' health insurance. Limit ₹25,000, or ₹50,000 if either parent is 60 or older."
          example="You paid ₹32,000 for your parents' policy and your father is 64 → enter 32,000 and tick the box below."
        />
        <CheckboxField
          isSelected={d.parentsSenior}
          onChange={(parentsSenior) => patch("deductions", { parentsSenior })}
        >
          At least one parent is 60 or older
        </CheckboxField>
      </div>
      <MoneyField
        label="Home loan interest for the house you live in"
        value={input.houseProperty.selfOccupiedInterest}
        onChange={(selfOccupiedInterest) => patch("houseProperty", { selfOccupiedInterest })}
        description="Only the interest part of your EMIs, from your bank's yearly interest certificate. The principal part goes in 80C above. Limit ₹2,00,000."
        example="The certificate shows ₹2,35,000 interest → enter 2,35,000; we apply the limit."
      />
      <MoneyField
        label="Education loan interest (80E)"
        value={d.sec80E}
        onChange={(sec80E) => patch("deductions", { sec80E })}
        description="Interest paid on a loan for higher studies for you, your spouse or your children. Only the interest counts, and there's no upper limit."
        example="The bank's certificate shows ₹48,000 interest paid → enter 48,000."
      />
      <MoneyField
        label="Donations to registered charities (80G)"
        value={d.sec80G}
        onChange={(sec80G) => patch("deductions", { sec80G })}
        description="Enter the amount you can deduct, not always the full donation: some charities allow 100%, others 50%. The receipt says which. Cash donations over ₹2,000 don't count."
        example="You gave ₹10,000 to a charity whose receipt says 50% → enter 5,000."
      />
    </div>
  )
}

export function TaxesPaidStep({ input, update }: StepProps) {
  const patch = usePatch(update)
  const t = input.taxesPaid
  return (
    <div className="flex flex-col gap-6">
      <MoneyField
        label="Tax your employer already cut (TDS on salary)"
        value={t.tdsSalary}
        onChange={(tdsSalary) => patch("taxesPaid", { tdsSalary })}
        description="TDS means 'tax deducted at source': tax cut from your salary before you got it. Form 16 Part A shows the year's total. Had two employers? Add both."
        example="Form 16 Part A shows total tax deducted ₹84,500 → enter 84,500."
      />
      <MoneyField
        label="Other tax already cut (TDS and TCS)"
        value={t.tdsOther}
        onChange={(tdsOther) => patch("taxesPaid", { tdsOther })}
        description="Tax a bank cut from your FD interest, or tax collected when you bought a car or sent money abroad (TCS). Form 26AS or AIS lists each one."
        example="Your bank cut 10% of ₹60,000 FD interest → enter 6,000."
      />
      <MoneyField
        label="Tax you paid yourself (advance or self-assessment tax)"
        value={t.advanceTax}
        onChange={(advanceTax) => patch("taxesPaid", { advanceTax })}
        description="Tax you paid online for this year using challan 280, for example in March or just before filing. Your challan receipt or Form 26AS shows it."
        example="You paid ₹12,000 online in March 2026 → enter 12,000."
      />
    </div>
  )
}
