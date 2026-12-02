// @vitest-environment jsdom
import { useState } from "react"
import { cleanup, fireEvent, render, screen } from "@testing-library/react"
import { afterEach, describe, expect, it, vi } from "vitest"

import { MoneyField } from "./money-field"

afterEach(cleanup)

function Harness({ initial = 0, onChange }: { initial?: number; onChange?: (paise: number) => void }) {
  const [value, setValue] = useState(initial)
  return (
    <>
      <MoneyField
        label="Gross salary"
        value={value}
        onChange={(paise) => {
          setValue(paise)
          onChange?.(paise)
        }}
      />
      <button type="button" onClick={() => setValue(0)}>
        Clear from outside
      </button>
    </>
  )
}

const box = () => screen.getByLabelText("Gross salary") as HTMLInputElement

describe("MoneyField", () => {
  it("shows an existing amount in Indian grouping, and zero as empty", () => {
    render(<MoneyField label="Gross salary" value={1_23_456_00} onChange={() => {}} />)
    expect(box().value).toBe("1,23,456")
    cleanup()

    render(<MoneyField label="Gross salary" value={0} onChange={() => {}} />)
    expect(box().value).toBe("")
  })

  it("reports paise on every keystroke, so the summary updates while typing", () => {
    const onChange = vi.fn()
    render(<Harness onChange={onChange} />)

    fireEvent.change(box(), { target: { value: "13" } })
    fireEvent.change(box(), { target: { value: "1375000" } })

    expect(onChange).toHaveBeenNthCalledWith(1, 13_00)
    expect(onChange).toHaveBeenLastCalledWith(13_75_000_00)
  })

  it("tidies the number when you leave the field", () => {
    render(<Harness />)
    fireEvent.change(box(), { target: { value: "₹ 1375000" } })
    fireEvent.blur(box())
    expect(box().value).toBe("13,75,000")
  })

  it("keeps what you typed and explains the problem instead of clearing it", () => {
    const onChange = vi.fn()
    render(<Harness initial={500_00} onChange={onChange} />)

    fireEvent.change(box(), { target: { value: "12abc" } })
    fireEvent.blur(box())

    expect(box().value).toBe("12abc")
    expect(box().getAttribute("aria-invalid")).toBe("true")
    expect(screen.getByText("Use numbers only, like 1,25,000.")).toBeDefined()
    expect(onChange).not.toHaveBeenCalled()
  })

  it("rejects negative and absurdly large amounts", () => {
    render(<Harness />)

    fireEvent.change(box(), { target: { value: "-500" } })
    expect(screen.getByText("Enter the amount without a minus sign.")).toBeDefined()

    fireEvent.change(box(), { target: { value: "99999999999" } })
    expect(screen.getByText("That's more than ₹1,000 crore. Check the amount.")).toBeDefined()
  })

  it("treats an emptied box as zero", () => {
    const onChange = vi.fn()
    render(<Harness initial={2_500_00} onChange={onChange} />)
    fireEvent.change(box(), { target: { value: "" } })
    expect(onChange).toHaveBeenLastCalledWith(0)
  })

  it("links the explanation and the example to the box, so screen readers read both", () => {
    render(
      <MoneyField
        label="Gross salary"
        value={0}
        onChange={() => {}}
        description="Your total pay for the year."
        example="₹1,00,000 a month → enter 12,00,000."
      />,
    )
    const ids = box().getAttribute("aria-describedby")?.split(" ") ?? []
    const read = ids.map((id) => document.getElementById(id)?.textContent).join(" ")
    expect(read).toContain("Your total pay for the year.")
    expect(read).toContain("Example: ₹1,00,000 a month → enter 12,00,000.")
  })

  it("follows changes made elsewhere, like answering No to rent", () => {
    render(<Harness initial={2_40_000_00} />)
    expect(box().value).toBe("2,40,000")

    fireEvent.click(screen.getByText("Clear from outside"))
    expect(box().value).toBe("")
  })
})
