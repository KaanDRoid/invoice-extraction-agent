import { z } from 'zod'
import type { Document } from './schema.ts'

function compare(name: string, printed: number | null, expected: number | null) {
  const passed = printed !== null && expected !== null &&
    Math.abs(Math.round(printed * 100) - Math.round(expected * 100)) <= 1
  const detail = `Printed: ${printed ?? 'missing'}, calculated: ${expected?.toFixed(2) ?? 'unknown'}`
  return { name, passed, detail }
}

function missingFields(fields: Record<string, unknown>, prefix = ''): string[] {
  return Object.entries(fields).flatMap(([key, value]) => {
    const path = prefix + key
    if (value == null || (typeof value === 'string' && !value.trim())) return [path]
    if (Array.isArray(value) && key === 'line_items') {
      return value.length ? value.flatMap((item, i) => missingFields(item, `${path}[${i}].`)) : [path]
    }
    if (key === 'supplier' || key === 'customer') return missingFields(value as Record<string, unknown>, `${path}.`)
    return []
  })
}

export function validate(data: Document) {
  const { line_items, subtotal, tax_amount, uncertain_fields } = data
  const missing = missingFields(data)
  const sum = line_items.reduce<number | null>((acc, { line_total }) =>
    acc === null || line_total === null ? null : acc + line_total, 0)
  const checks = [
    { name: 'required', passed: !missing.length, detail: missing.join(', ') || 'All fields present' },
    { name: 'issue_date', passed: z.iso.date().safeParse(data.issue_date).success, detail: data.issue_date },
    ...line_items.map(({ quantity, unit_price, line_total }, i) =>
      compare(`line_items[${i}].line_total`, line_total,
        quantity === null || unit_price === null ? null : quantity * unit_price)),
    compare('subtotal', subtotal, sum),
    compare('total', data.total, subtotal === null || tax_amount === null ? null : subtotal + tax_amount),
  ]
  const needs_review = uncertain_fields.length > 0 || checks.some(check => !check.passed)
  return { data, checks, needs_review }
}
