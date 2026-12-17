import { z } from 'zod'

// What the model hears or reads in the message. Names and the job site stay as said,
// matching them against the company's records happens in code.
export const messageSchema = z.object({
  language: z.enum(['it', 'es', 'en']).describe('Language of the message'),
  job_site: z.string().describe('Job site as said in the message, empty if not said'),
  day_offset: z.number().int().nullable().describe('0 for today, -1 for yesterday, null if not said'),
  workers: z.array(z.object({
    name: z.string().describe('Name as said, empty if the person is not named'),
    hours: z.number().nullable().describe('Hours worked, null if not said'),
  })),
  work_done: z.array(z.string()),
  equipment: z.array(z.object({ description: z.string(), hours: z.number().nullable() })),
  materials: z.array(z.object({ description: z.string(), quantity: z.number().nullable(), unit: z.string() })),
  weather: z.string(),
  issues: z.array(z.string()).describe('Problems, delays, injuries or requests mentioned'),
  uncertain_fields: z.array(z.string()).describe('Field paths you could not hear or read clearly, e.g. workers[1].hours'),
})

export type SiteMessage = z.infer<typeof messageSchema>

const named = z.object({ id: z.string(), name: z.string() })

export const reportResultSchema = z.object({
  message: messageSchema,
  report: z.object({
    date: z.string(),
    job_site: named.nullable(),
    workers: z.array(named.extend({ said: z.string(), hours: z.number().nullable() })),
    total_hours: z.number(),
    work_done: z.array(z.string()),
    equipment: messageSchema.shape.equipment,
    materials: messageSchema.shape.materials,
    weather: z.string(),
    issues: z.array(z.string()),
  }),
  checks: z.array(z.object({ name: z.string(), passed: z.boolean(), detail: z.string() })),
  questions: z.array(z.string()),
  reply: z.string(),
  status: z.enum(['ready_to_confirm', 'needs_answer']),
})

export type ReportResult = z.infer<typeof reportResultSchema>
