import { Mastra } from '@mastra/core/mastra'
import { createTool } from '@mastra/core/tools'
import { z } from 'zod'
import { extract, reader } from '../extract.ts'
import { resultSchema } from '../schema.ts'
import { readMessage, reporter } from '../report/agent.ts'
import { company } from '../report/company.ts'
import { reportResultSchema } from '../report/schema.ts'

export const extractDocument = createTool({
  id: 'extract-document',
  description: 'Read and check an invoice, receipt or delivery note from a base64 image.',
  inputSchema: z.object({ image: z.base64().min(1) }),
  outputSchema: resultSchema,
  execute: ({ image }) => extract(Buffer.from(image, 'base64')),
})

export const draftSiteReport = createTool({
  id: 'draft-site-report',
  description: 'Turn a worker\'s job site message into a daily report draft, with questions for anything unclear.',
  inputSchema: z.object({
    sender: z.string().min(1),
    sent_at: z.iso.datetime({ offset: true }),
    text: z.string().min(1),
  }),
  outputSchema: reportResultSchema,
  execute: ({ sender, sent_at, text }) => readMessage({ text }, { sender, sentAt: sent_at, company }),
})

export const mastra = new Mastra({ agents: { reader, reporter }, tools: { extractDocument, draftSiteReport } })
