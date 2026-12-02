"use client"

import { useState, type ReactNode } from "react"
import { FieldError, Text, TextField } from "react-aria-components"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { parseINR } from "@/lib/money"

/** ₹1,000 crore, the same ceiling as the input schema. */
const MAX_PAISE = 1_000_00_00_000 * 100

const grouping = new Intl.NumberFormat("en-IN", { maximumFractionDigits: 2 })

/** Paise to what we show in the box: `1,23,456`. Zero shows as empty. */
function toText(paise: number): string {
  return paise === 0 ? "" : grouping.format(paise / 100)
}

type Parsed = { paise: number; error: null } | { paise: null; error: string }

function readAmount(text: string): Parsed {
  if (text.trim() === "") return { paise: 0, error: null }
  const paise = parseINR(text)
  if (paise === null) return { paise: null, error: "Use numbers only, like 1,25,000." }
  if (paise < 0) return { paise: null, error: "Enter the amount without a minus sign." }
  if (paise > MAX_PAISE) return { paise: null, error: "That's more than ₹1,000 crore. Check the amount." }
  return { paise, error: null }
}

/**
 * A rupee amount. Reports integer paise on every keystroke so the summary updates live,
 * and tidies the text into Indian grouping (1,23,456) when you leave the field.
 * Empty means zero, so nobody has to delete a "0" before typing.
 * What the user typed is never cleared: a bad value shows a message and keeps the last good amount.
 */
export function MoneyField({
  label,
  description,
  value,
  onChange,
}: {
  label: string
  description?: ReactNode
  /** Paise. */
  value: number
  onChange: (paise: number) => void
}) {
  const [text, setText] = useState(() => toText(value))
  const [shownValue, setShownValue] = useState(value)

  // The value changed from outside (for example "No rent" cleared it): show the new amount.
  if (value !== shownValue) {
    setShownValue(value)
    if (readAmount(text).paise !== value) setText(toText(value))
  }

  const { error } = readAmount(text)

  return (
    <TextField
      value={text}
      onChange={(next) => {
        setText(next)
        const { paise } = readAmount(next)
        if (paise !== null && paise !== value) {
          setShownValue(paise)
          onChange(paise)
        }
      }}
      onBlur={() => {
        const { paise } = readAmount(text)
        if (paise !== null) setText(toText(paise))
      }}
      isInvalid={error !== null}
      inputMode="decimal"
      autoComplete="off"
      className="flex flex-col gap-1.5"
    >
      <Label>{label}</Label>
      <div className="relative">
        <span
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 left-3 -translate-y-1/2 text-sm text-muted-foreground"
        >
          ₹
        </span>
        <Input className="h-10 pl-7 tabular-nums" placeholder="0" />
      </div>
      {description && (
        <Text slot="description" className="text-sm text-muted-foreground">
          {description}
        </Text>
      )}
      <FieldError className="text-sm text-destructive">{error}</FieldError>
    </TextField>
  )
}
