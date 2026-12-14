import { expect, test } from 'vitest'
import type { Document } from '../src/schema.ts'
import { validate } from '../src/validate.ts'
import { invoice } from './invoice.ts'

test('accepts a balanced invoice', () => {
  expect(validate(invoice).needs_review).toBe(false)
})

const [first, second] = invoice.line_items

test.each([
  ['line_items[0].line_total', { line_items: [{ ...first, quantity: 7 }, second] }],
  ['subtotal', { subtotal: 99 }],
  ['total', { document_type: 'delivery_note' as const, total: 125 }],
  ['issue_date', { issue_date: '2026-02-29' }],
  ['required', { customer: { ...invoice.customer, tax_id: '  ' } }],
  ['required', { line_items: [] }],
  ['required', { tax_amount: null }],
] satisfies [string, Partial<Document>][])('flags a failed %s check', (name, change) => {
  const result = validate({ ...invoice, ...change })
  expect(result.needs_review).toBe(true)
  expect(result.checks).toContainEqual(expect.objectContaining({ name, passed: false }))
})

test('allows one cent of rounding', () => {
  expect(validate({ ...invoice, total: 121.01 }).needs_review).toBe(false)
  expect(validate({ ...invoice, total: 121.02 }).needs_review).toBe(true)
})

test('uncertainty alone triggers review', () => {
  const result = validate({ ...invoice, uncertain_fields: ['supplier.name'] })
  expect(result.checks.every(check => check.passed)).toBe(true)
  expect(result.needs_review).toBe(true)
})
