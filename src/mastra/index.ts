import { Agent } from '@mastra/core/agent'
import { Mastra } from '@mastra/core/mastra'
import { LibSQLStore } from '@mastra/libsql'
import { Memory } from '@mastra/memory'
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
    sender: z.string().min(1).describe('First name of the worker who sent the message'),
    text: z.string().min(1).describe('The message exactly as the worker wrote it'),
    sent_at: z.iso.datetime({ offset: true }).optional().describe('Message time, defaults to now'),
  }),
  outputSchema: reportResultSchema,
  execute: ({ sender, text, sent_at }) =>
    readMessage({ text }, { sender, sentAt: sent_at ?? new Date().toISOString(), company }),
})

// Chat entry point for Mastra Studio: it behaves like the WhatsApp side of the flow.
export const siteAssistant = new Agent({
  id: 'site-assistant',
  name: 'Site assistant',
  model: `google/${process.env.MODEL || 'gemini-3.5-flash-lite'}`,
  instructions: `You receive WhatsApp messages from construction workers about their day on a job site.
The sender's name is on the first line as "From: <name>". If it is missing, ask who is writing.
For a new day's report, call draft-site-report with the sender and the message text exactly as
written, without the "From" line. Then answer with the tool's reply field, unchanged.
If the worker answers earlier questions, call the tool again with the original message and the
answers joined into one message. Never invent hours, names or job sites yourself.`,
  tools: { draftSiteReport },
  // Keeps the conversation, so a worker's answers can be joined with the first message.
  memory: new Memory({ options: { lastMessages: 20 } }),
})

export const mastra = new Mastra({
  agents: { reader, reporter, siteAssistant },
  tools: { extractDocument, draftSiteReport },
  storage: new LibSQLStore({ id: 'site-assistant', url: 'file:./mastra.db' }),
})
