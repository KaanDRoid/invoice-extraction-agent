export const invoice = {
  document_type: 'invoice' as const,
  supplier: { name: 'Obras Norte SL', tax_id: 'B-FAKE001' },
  customer: { name: 'Patio Azul SL', tax_id: 'B-FAKE002' },
  document_number: 'F-026', issue_date: '2026-04-15', currency: 'EUR',
  line_items: [
    { description: 'Mortero', quantity: 8, unit: 'saco', unit_price: 7.5, line_total: 60 },
    { description: 'Arena', quantity: 2, unit: 'm³', unit_price: 20, line_total: 40 },
  ],
  prices_include_tax: false,
  subtotal: 100, tax_rate: 21, tax_amount: 21, total: 121,
  confidence: 0.96, uncertain_fields: [],
}
