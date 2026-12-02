"use client"

import { useId, type ReactNode } from "react"
import { cn } from "cn"
import { Check } from "lucide-react"
import {
  Checkbox as AriaCheckbox,
  Label,
  Radio,
  RadioGroup,
} from "react-aria-components"

import { FieldHelp, FieldHelpById, type HelpProps } from "@/components/form/field-help"

type Option<T extends string> = { value: T; title: string; description?: string }

/** Big, tappable radio cards. Arrow keys move between options. */
export function ChoiceCards<T extends string>({
  label,
  description,
  example,
  options,
  value,
  onChange,
  columns = options.length,
}: HelpProps & {
  label: string
  options: Option<T>[]
  value: T
  onChange: (value: T) => void
  columns?: number
}) {
  return (
    <RadioGroup
      value={value}
      onChange={(next) => onChange(next as T)}
      className="flex flex-col gap-2"
    >
      <Label className="text-sm font-medium">{label}</Label>
      <FieldHelp description={description} example={example} />
      <div
        className={cn("grid gap-2", columns === 2 && "grid-cols-2", columns >= 3 && "sm:grid-cols-3")}
      >
        {options.map((option) => (
          <Radio
            key={option.value}
            value={option.value}
            className={({ isSelected, isFocusVisible }) =>
              cn(
                "flex cursor-pointer items-start gap-3 rounded-lg border p-3 text-sm transition-colors outline-none hover:bg-muted/60",
                isSelected && "border-primary bg-primary/5",
                isFocusVisible && "ring-3 ring-ring/50",
              )
            }
          >
            {({ isSelected }) => (
              <>
                <span
                  aria-hidden="true"
                  className={cn(
                    "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-full border",
                    isSelected ? "border-primary bg-primary" : "border-input",
                  )}
                >
                  {isSelected && <span className="size-1.5 rounded-full bg-primary-foreground" />}
                </span>
                <span className="flex flex-col gap-0.5">
                  <span className="font-medium">{option.title}</span>
                  {option.description && <span className="text-muted-foreground">{option.description}</span>}
                </span>
              </>
            )}
          </Radio>
        ))}
      </div>
    </RadioGroup>
  )
}

export function CheckboxField({
  children,
  description,
  example,
  isSelected,
  onChange,
}: HelpProps & {
  children: ReactNode
  isSelected: boolean
  onChange: (selected: boolean) => void
}) {
  const helpId = useId()
  const hasHelp = Boolean(description || example)
  return (
    <div className="flex flex-col gap-1.5">
      <AriaCheckbox
        isSelected={isSelected}
        onChange={onChange}
        aria-describedby={hasHelp ? helpId : undefined}
        className={({ isFocusVisible }) =>
          cn(
            "group flex cursor-pointer items-start gap-2.5 rounded-md text-sm outline-none",
            isFocusVisible && "ring-3 ring-ring/50",
          )
        }
      >
        {({ isSelected: checked }) => (
          <>
            <span
              aria-hidden="true"
              className={cn(
                "mt-0.5 flex size-4 shrink-0 items-center justify-center rounded-[4px] border transition-colors",
                checked ? "border-primary bg-primary text-primary-foreground" : "border-input",
              )}
            >
              {checked && <Check className="size-3.5" />}
            </span>
            <span>{children}</span>
          </>
        )}
      </AriaCheckbox>
      {hasHelp && (
        <div className="pl-6.5">
          <FieldHelpById id={helpId} description={description} example={example} />
        </div>
      )}
    </div>
  )
}
