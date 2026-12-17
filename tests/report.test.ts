import { expect, test, vi } from 'vitest'
import { readMessage, reporter } from '../src/report/agent.ts'
import { buildReport } from '../src/report/check.ts'
import { company } from '../src/report/company.ts'
import { findMatches } from '../src/report/match.ts'
import { messageSchema, type SiteMessage } from '../src/report/schema.ts'

const context = { sender: 'Paolo', sentAt: '2026-12-16T18:05:00+01:00', company }
const message = (changes: Partial<SiteMessage> = {}): SiteMessage => ({
  language: 'it', job_site: 'Colosseo', day_offset: 0,
  workers: [{ name: 'Paolo', hours: 8 }, { name: 'Vittoria', hours: 8 }, { name: 'Roxana', hours: 5 }],
  work_done: ['demolizioni completate', 'macerie portate via'],
  equipment: [], materials: [], weather: 'sole', issues: [], uncertain_fields: [],
  ...changes,
})

test('a clear message is matched to the job site and team and only needs an OK', () => {
  const result = buildReport(message(), context)
  expect(result.status).toBe('ready_to_confirm')
  expect(result.report.job_site).toEqual({ id: 'JS-01', name: 'Colosseo' })
  expect(result.report.workers.map(w => [w.id, w.hours])).toEqual([['W-01', 8], ['W-02', 8], ['W-03', 5]])
  expect(result.report.total_hours).toBe(21)
  expect(result.report.date).toBe('2026-12-16')
  expect(result.reply).toContain('Rispondi OK per salvare.')
})

test('matching handles phrases, accents and close spelling', () => {
  expect(findMatches('cantiere Colosseo', company.job_sites).matches.map(s => s.id)).toEqual(['JS-01'])
  expect(findMatches('obra de Gracia', company.job_sites).matches.map(s => s.id)).toEqual(['JS-03'])
  expect(findMatches('Lucia', company.workers).matches.map(w => w.id)).toEqual(['W-07'])
  expect(findMatches('Rossana', company.workers)).toEqual({ matches: [company.workers[2]], exact: false })
  expect(findMatches('Ugo', company.workers).matches).toEqual([])
})

test('two workers with the same first name lead to a question, not a guess', () => {
  const result = buildReport(message({ workers: [{ name: 'Marco', hours: 8 }] }), context)
  expect(result.status).toBe('needs_answer')
  expect(result.report.workers).toEqual([])
  expect(result.questions).toEqual(['Quale Marco: Marco Rossi o Marco Bianchi?'])
})

test('unnamed people, missing hours and odd hours are asked back', () => {
  const result = buildReport(message({
    workers: [{ name: '', hours: 8 }, { name: 'Vittoria', hours: null }, { name: 'Roxana', hours: 80 }],
  }), context)
  expect(result.questions).toEqual([
    'Chi ha lavorato 8 ore?',
    'Quante ore ha lavorato Vittoria Neri?',
    'Roxana Pop: 80 ore, è corretto?',
  ])
})

test('closed or unknown job sites are questioned in the message language', () => {
  expect(buildReport(message({ job_site: 'Navigli' }), context).questions)
    .toEqual(['Il cantiere Navigli risulta chiuso. È quello giusto?'])
  const spanish = buildReport(message({ language: 'es', job_site: 'Sants', workers: [{ name: 'Jordi', hours: 7 }] }), context)
  expect(spanish.questions).toEqual(['No encuentro la obra "Sants". ¿Qué obra es?'])
  expect(spanish.reply).toContain('Parte de obra obra por confirmar, 2026-12-16')
})

test('dates are calculated in code from the message time', () => {
  expect(buildReport(message({ day_offset: -1 }), context).report.date).toBe('2026-12-15')
  expect(buildReport(message({ day_offset: 3 }), context).questions).toEqual(['Per quale giorno è il rapportino?'])
})

test('a worker listed twice and unclear fields are asked about', () => {
  const twice = buildReport(message({ workers: [{ name: 'Paolo', hours: 4 }, { name: 'Paolo Verdi', hours: 4 }] }), context)
  expect(twice.questions).toEqual(['Paolo Verdi compare due volte. Quante ore in totale?'])
  const unclear = buildReport(message({ uncertain_fields: ['workers[2].hours'] }), context)
  expect(unclear.questions).toEqual(['Puoi ripetere: Roxana (5)?'])
})

test('a voice note is sent to the model as an audio file', async () => {
  const audio = { data: new Uint8Array([1, 2, 3]), mediaType: 'audio/ogg' }
  const generate = vi.spyOn(reporter, 'generate')
    .mockResolvedValue({ object: message() } as Awaited<ReturnType<typeof reporter.generate>>)
  const result = await readMessage({ audio }, context)
  expect(generate).toHaveBeenCalledWith([{
    role: 'user',
    content: [
      { type: 'text', text: 'Sender: Paolo. Sent at: 2026-12-16T18:05:00+01:00.' },
      { type: 'file', data: audio.data, mediaType: 'audio/ogg' },
    ],
  }], { structuredOutput: { schema: messageSchema } })
  expect(result.status).toBe('ready_to_confirm')
  generate.mockRestore()
})

test('an empty message is rejected before calling the model', async () => {
  await expect(readMessage({ text: '  ' }, context)).rejects.toThrow('Send a text or a voice note')
})
