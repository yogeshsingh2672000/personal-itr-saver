"use client"

import { useState, type ReactNode, type Ref } from "react"
import { Eye, EyeOff } from "lucide-react"
import {
  Button as AriaButton,
  FieldError,
  Text,
  TextField as AriaTextField,
  type TextFieldProps as AriaTextFieldProps,
} from "react-aria-components"

import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

type TextFieldProps = Omit<AriaTextFieldProps, "children" | "className"> & {
  label: string
  description?: ReactNode
  error?: string | null
  placeholder?: string
  inputClassName?: string
  inputRef?: Ref<HTMLInputElement>
}

/** Label, input, help text and error, all wired together for screen readers. */
export function TextField({
  label,
  description,
  error,
  placeholder,
  inputClassName,
  inputRef,
  ...props
}: TextFieldProps) {
  return (
    <AriaTextField {...props} isInvalid={!!error} className="flex flex-col gap-1.5">
      <Label>{label}</Label>
      <Input ref={inputRef} placeholder={placeholder} className={inputClassName ?? "h-10"} />
      {description && (
        <Text slot="description" className="text-sm text-muted-foreground">
          {description}
        </Text>
      )}
      <FieldError className="text-sm text-destructive">{error}</FieldError>
    </AriaTextField>
  )
}

/** A password input with a show/hide button. */
export function PassphraseField({
  label,
  description,
  error,
  inputRef,
  ...props
}: Omit<TextFieldProps, "type" | "inputClassName" | "placeholder">) {
  const [visible, setVisible] = useState(false)
  return (
    <AriaTextField
      {...props}
      type={visible ? "text" : "password"}
      isInvalid={!!error}
      className="flex flex-col gap-1.5"
    >
      <Label>{label}</Label>
      <div className="relative">
        <Input
          ref={inputRef}
          className="h-10 pr-11"
          autoComplete={props.autoComplete}
          spellCheck={false}
        />
        <AriaButton
          aria-label={visible ? "Hide passphrase" : "Show passphrase"}
          onPress={() => setVisible((v) => !v)}
          className="absolute top-1/2 right-1 flex size-8 -translate-y-1/2 items-center justify-center rounded-md text-muted-foreground outline-none hover:bg-muted hover:text-foreground focus-visible:ring-3 focus-visible:ring-ring/50"
        >
          {visible ? <EyeOff aria-hidden="true" className="size-4" /> : <Eye aria-hidden="true" className="size-4" />}
        </AriaButton>
      </div>
      {description && (
        <Text slot="description" className="text-sm text-muted-foreground">
          {description}
        </Text>
      )}
      <FieldError className="text-sm text-destructive">{error}</FieldError>
    </AriaTextField>
  )
}
