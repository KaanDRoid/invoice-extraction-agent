import { z } from 'zod'

const party = z.object({ name: z.string(), tax_id: z.string() })
const amount = z.number().nullable()

export const documentSchema = z.object({
  document_type: z.enum(['invoice', 'delivery_note']),
  supplier: party,
  customer: party,
  document_number: z.string(),
  issue_date: z.string().describe('YYYY-MM-DD'),
  currency: z.string().describe('Three-letter currency code'),
  line_items: z.array(z.object({
    description: z.string(),
    quantity: amount,
    unit: z.string(),
    unit_price: amount,
    line_total: amount,
  })),
  subtotal: amount,
  tax_rate: amount.describe('Percentage points, e.g. 21 for 21%'),
  tax_amount: amount,
  total: amount,
  confidence: z.number().min(0).max(1),
  uncertain_fields: z.array(z.string()),
})

export type Document = z.infer<typeof documentSchema>

export const resultSchema = z.object({
  data: documentSchema,
  checks: z.array(z.object({ name: z.string(), passed: z.boolean(), detail: z.string() })),
  needs_review: z.boolean(),
})
