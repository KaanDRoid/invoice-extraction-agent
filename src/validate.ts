import { z } from 'zod'
import type { Document } from './schema.ts'

type Check = { name: string, passed: boolean, detail: string }

const cents = (value: number) => Math.round(value * 100)

// Only compares when both numbers exist. Missing values are handled by the required check.
function compare(name: string, printed: number | null, expected: number | null): Check[] {
  if (printed === null || expected === null) return []
  const passed = Math.abs(cents(printed) - cents(expected)) <= 1
  return [{ name, passed, detail: `Printed: ${printed}, calculated: ${expected.toFixed(2)}` }]
}

// Receipts rarely name the customer and delivery notes often have no prices,
// so only the fields every document needs are required.
function missingFields(data: Document) {
  const missing: string[] = []
  if (!data.supplier.name.trim()) missing.push('supplier.name')
  if (!data.issue_date.trim()) missing.push('issue_date')
  if (!data.line_items.length) missing.push('line_items')
  data.line_items.forEach((item, i) => {
    if (!item.description.trim()) missing.push(`line_items[${i}].description`)
  })
  if (data.document_type !== 'delivery_note' && data.total === null) missing.push('total')
  return missing
}

export function validate(data: Document) {
  const { line_items, subtotal, tax_amount, total } = data
  const missing = missingFields(data)
  const sum = line_items.length && line_items.every(item => item.line_total !== null)
    ? line_items.reduce((acc, item) => acc + item.line_total!, 0)
    : null

  const checks: Check[] = [
    { name: 'required', passed: !missing.length, detail: missing.length ? `Missing: ${missing.join(', ')}` : 'Key fields present' },
  ]
  if (data.issue_date.trim()) {
    checks.push({ name: 'issue_date', passed: z.iso.date().safeParse(data.issue_date).success, detail: data.issue_date })
  }
  line_items.forEach(({ quantity, unit_price, line_total }, i) => {
    checks.push(...compare(`line_items[${i}].line_total`, line_total,
      quantity === null || unit_price === null ? null : quantity * unit_price))
  })

  if (data.prices_include_tax) {
    // Lines already include tax, so they add up to the total.
    checks.push(...compare('total', total, sum))
    checks.push(...compare('subtotal', subtotal, total === null || tax_amount === null ? null : total - tax_amount))
  } else {
    checks.push(...compare('subtotal', subtotal, sum))
    const net = subtotal ?? sum
    checks.push(...compare('total', total, net === null ? null : net + (tax_amount ?? 0)))
  }

  // A total that nothing could be checked against still needs a person.
  if (data.document_type !== 'delivery_note' && total !== null && !checks.some(check => check.name === 'total')) {
    checks.push({ name: 'total', passed: false, detail: `Printed: ${total}, could not be checked against the lines` })
  }

  const needs_review = data.uncertain_fields.length > 0 || checks.some(check => !check.passed)
  return { data, checks, needs_review }
}
