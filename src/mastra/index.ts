import { Mastra } from '@mastra/core/mastra'
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { extract, reader } from '../extract.ts'
import { resultSchema } from '../schema.ts'

export const extractDocument = createTool({
  id: 'extract-document',
  description: 'Read and check an invoice, receipt or delivery note from a base64 image.',
  inputSchema: z.object({ image: z.base64().min(1) }),
  outputSchema: resultSchema,
  execute: ({ image }) => extract(Buffer.from(image, 'base64')),
})

export const mastra = new Mastra({ agents: { reader }, tools: { extractDocument } })
