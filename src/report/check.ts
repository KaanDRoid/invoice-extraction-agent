import { findMatches } from './match.ts'
import type { Company, JobSite, Worker } from './company.ts'
import type { ReportResult, SiteMessage } from './schema.ts'

type Check = { name: string, passed: boolean, detail: string }
type Lang = SiteMessage['language']
export type Context = { sender: string, sentAt: string, company: Company }

const MAX_HOURS = 12

// Questions go back to the worker on WhatsApp, in the language of the message.
const text = {
  siteMissing: { it: 'In quale cantiere?', es: '¿En qué obra?', en: 'Which job site?' },
  siteUnknown: { it: 'Non trovo il cantiere "{0}". Quale cantiere?', es: 'No encuentro la obra "{0}". ¿Qué obra es?', en: 'I can\'t find the job site "{0}". Which one?' },
  siteAmbiguous: { it: 'Quale cantiere: {0}?', es: '¿Qué obra: {0}?', en: 'Which job site: {0}?' },
  siteClosed: { it: 'Il cantiere {0} risulta chiuso. È quello giusto?', es: 'La obra {0} figura como cerrada. ¿Es la correcta?', en: 'The job site {0} is closed. Is that the right one?' },
  dateOdd: { it: 'Per quale giorno è il rapportino?', es: '¿De qué día es el parte?', en: 'Which day is this report for?' },
  workersMissing: { it: 'Chi ha lavorato e per quante ore?', es: '¿Quién trabajó y cuántas horas?', en: 'Who worked and for how many hours?' },
  workerUnnamed: { it: 'Chi ha lavorato {0} ore?', es: '¿Quién trabajó {0} horas?', en: 'Who worked {0} hours?' },
  workerUnnamedNoHours: { it: 'Come si chiama la persona numero {0}?', es: '¿Cómo se llama la persona número {0}?', en: 'What is the name of person {0}?' },
  workerUnknown: { it: 'Chi è "{0}"? Non è nella squadra.', es: '¿Quién es "{0}"? No está en el equipo.', en: 'Who is "{0}"? They are not on the team.' },
  workerAmbiguous: { it: 'Quale {0}: {1}?', es: '¿Qué {0}: {1}?', en: 'Which {0}: {1}?' },
  hoursMissing: { it: 'Quante ore ha lavorato {0}?', es: '¿Cuántas horas trabajó {0}?', en: 'How many hours did {0} work?' },
  hoursOdd: { it: '{0}: {1} ore, è corretto?', es: '{0}: {1} horas, ¿es correcto?', en: '{0}: {1} hours, is that right?' },
  workerTwice: { it: '{0} compare due volte. Quante ore in totale?', es: '{0} aparece dos veces. ¿Cuántas horas en total?', en: '{0} is listed twice. How many hours in total?' },
  repeat: { it: 'Puoi ripetere: {0}?', es: '¿Puedes repetir: {0}?', en: 'Can you repeat: {0}?' },
  header: { it: 'Rapportino {0}, {1}', es: 'Parte de obra {0}, {1}', en: 'Daily report {0}, {1}' },
  work: { it: 'Lavori', es: 'Trabajos', en: 'Work' },
  confirm: { it: 'Rispondi OK per salvare.', es: 'Responde OK para guardar.', en: 'Reply OK to save.' },
  before: { it: 'Prima di salvare:', es: 'Antes de guardar:', en: 'Before saving:' },
  unknownSite: { it: 'cantiere da confermare', es: 'obra por confirmar', en: 'job site to confirm' },
} satisfies Record<string, Record<Lang, string>>

const say = (lang: Lang, key: keyof typeof text, ...values: (string | number)[]) =>
  values.reduce<string>((out, value, i) => out.replace(`{${i}}`, String(value)), text[key][lang])

const or = (lang: Lang) => ({ it: ' o ', es: ' o ', en: ' or ' })[lang]

function addDays(sentAt: string, offset: number) {
  const date = new Date(`${sentAt.slice(0, 10)}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + offset)
  return date.toISOString().slice(0, 10)
}

export function buildReport(message: SiteMessage, { sender, sentAt, company }: Context): ReportResult {
  const lang = message.language
  const checks: Check[] = []
  const questions: string[] = []
  const fail = (name: string, detail: string, question: string) => {
    checks.push({ name, passed: false, detail })
    questions.push(question)
  }

  // Job site
  let jobSite: JobSite | null = null
  const site = findMatches(message.job_site, company.job_sites)
  if (!message.job_site.trim()) fail('job_site', 'Not said', say(lang, 'siteMissing'))
  else if (!site.matches.length) fail('job_site', `No job site matches "${message.job_site}"`, say(lang, 'siteUnknown', message.job_site))
  else if (site.matches.length > 1) {
    fail('job_site', `"${message.job_site}" matches ${site.matches.length} job sites`, say(lang, 'siteAmbiguous', site.matches.map(s => s.name).join(or(lang))))
  } else {
    jobSite = site.matches[0]
    if (!jobSite.open) fail('job_site', `${jobSite.name} is closed`, say(lang, 'siteClosed', jobSite.name))
    else checks.push({ name: 'job_site', passed: true, detail: `"${message.job_site}" -> ${jobSite.id} ${jobSite.name}` })
  }

  // Date: the model only says "today" or "yesterday", the calendar math happens here.
  const offset = message.day_offset ?? 0
  const date = addDays(sentAt, offset)
  if (offset > 0 || offset < -7) fail('date', `Day offset ${offset} from ${sentAt.slice(0, 10)}`, say(lang, 'dateOdd'))
  else checks.push({ name: 'date', passed: true, detail: message.day_offset === null ? `Not said, using the message date ${date}` : date })

  // Workers and hours
  const workers: ReportResult['report']['workers'] = []
  if (!message.workers.length) fail('workers', 'No workers in the message', say(lang, 'workersMissing'))
  message.workers.forEach((entry, i) => {
    const name = `workers[${i}]`
    if (!entry.name.trim()) {
      return fail(name, 'Not named', entry.hours === null ? say(lang, 'workerUnnamedNoHours', i + 1) : say(lang, 'workerUnnamed', entry.hours))
    }
    const found = findMatches(entry.name, company.workers)
    if (!found.matches.length) return fail(name, `No worker matches "${entry.name}"`, say(lang, 'workerUnknown', entry.name))
    if (found.matches.length > 1) {
      return fail(name, `"${entry.name}" matches ${found.matches.length} workers`, say(lang, 'workerAmbiguous', entry.name, found.matches.map(w => w.name).join(or(lang))))
    }
    const worker: Worker = found.matches[0]
    workers.push({ id: worker.id, name: worker.name, said: entry.name, hours: entry.hours })
    checks.push({ name, passed: true, detail: `"${entry.name}" -> ${worker.id} ${worker.name}${found.exact ? '' : ' (close spelling)'}` })
    if (entry.hours === null) fail(`${name}.hours`, 'Not said', say(lang, 'hoursMissing', worker.name))
    else if (entry.hours <= 0 || entry.hours > MAX_HOURS) fail(`${name}.hours`, `${entry.hours} is outside 0-${MAX_HOURS}`, say(lang, 'hoursOdd', worker.name, entry.hours))
  })
  const seen = new Set<string>()
  for (const worker of workers) {
    if (seen.has(worker.id)) fail('workers', `${worker.name} listed twice`, say(lang, 'workerTwice', worker.name))
    seen.add(worker.id)
  }

  // Anything the model could not hear clearly is asked again, unless already asked.
  for (const field of message.uncertain_fields) {
    const index = /^workers\[(\d+)\]/.exec(field)?.[1]
    const label = field === 'job_site' ? message.job_site
      : index !== undefined ? `${message.workers[Number(index)]?.name || field}${field.endsWith('hours') ? ` (${message.workers[Number(index)]?.hours ?? '?'})` : ''}`
      : field
    if (checks.some(check => check.name === field && !check.passed)) continue
    fail(field, 'Model was not sure', say(lang, 'repeat', label))
  }

  const total_hours = workers.reduce((sum, worker) => sum + (worker.hours ?? 0), 0)
  const lines = [
    say(lang, 'header', jobSite?.name ?? say(lang, 'unknownSite'), date),
    ...workers.map(worker => `- ${worker.name}: ${worker.hours ?? '?'} h`),
    ...(message.work_done.length ? [`${say(lang, 'work')}: ${message.work_done.join('; ')}`] : []),
    '',
    ...(questions.length ? [say(lang, 'before'), ...questions.map(q => `- ${q}`)] : [say(lang, 'confirm')]),
  ]

  return {
    message,
    report: {
      date,
      job_site: jobSite && { id: jobSite.id, name: jobSite.name },
      workers,
      total_hours,
      work_done: message.work_done,
      equipment: message.equipment,
      materials: message.materials,
      weather: message.weather,
      issues: message.issues,
    },
    checks,
    questions,
    reply: lines.join('\n'),
    status: questions.length ? 'needs_answer' : 'ready_to_confirm',
  }
}
