import { readFile } from 'node:fs/promises'
import { expect, test, vi } from 'vitest'
import { extract, reader } from '../src/extract.ts'
import { documentSchema } from '../src/schema.ts'
import { invoice } from './invoice.ts'

test('sends the scan and preserves a mismatched printed total for review', async () => {
  const image = await readFile('samples/delivery-note.png')
  const data = {
    ...invoice, document_type: 'delivery_note', document_number: 'A-019',
    issue_date: '2026-04-14', total: 125,
  }
  const generate = vi.spyOn(reader, 'generate').mockResolvedValue({ object: data } as Awaited<ReturnType<typeof reader.generate>>)
  const result = await extract(image)
  expect(generate).toHaveBeenCalledWith([
    { role: 'user', content: expect.arrayContaining([{ type: 'image', image }]) },
  ], { structuredOutput: { schema: documentSchema } })
  expect(result).toMatchObject({ data, needs_review: true })
  expect(result.checks).toContainEqual(expect.objectContaining({ name: 'total', passed: false }))
  generate.mockRestore()
})
