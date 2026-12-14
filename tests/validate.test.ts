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
  ['required', { supplier: { ...invoice.supplier, name: '  ' } }],
  ['required', { line_items: [] }],
  ['total', { tax_amount: null }],
  ['total', { line_items: [{ ...first, line_total: null }, second], subtotal: null }],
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

test('accepts a receipt whose total already includes tax', () => {
  const receipt = {
    ...invoice,
    document_type: 'receipt' as const,
    customer: { name: '', tax_id: '' },
    prices_include_tax: true,
    line_items: [
      { description: 'Latte Macchiato', quantity: 2, unit: '', unit_price: 4.5, line_total: 9 },
      { description: 'Schnitzel', quantity: 1, unit: '', unit_price: 22, line_total: 22 },
    ],
    subtotal: null, tax_rate: 7.6, tax_amount: 2.19, total: 31,
  }
  const result = validate(receipt)
  expect(result.checks).toContainEqual(expect.objectContaining({ name: 'total', passed: true }))
  expect(result.needs_review).toBe(false)
})

test('accepts a delivery note without prices', () => {
  const note = {
    ...invoice,
    document_type: 'delivery_note' as const,
    line_items: [{ description: 'Arena', quantity: 2, unit: 'm³', unit_price: null, line_total: null }],
    subtotal: null, tax_rate: null, tax_amount: null, total: null,
  }
  expect(validate(note).needs_review).toBe(false)
})
