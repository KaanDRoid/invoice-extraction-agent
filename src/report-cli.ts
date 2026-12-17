import { readFile } from 'node:fs/promises'
import { extname } from 'node:path'
import { parseArgs } from 'node:util'
import { readMessage } from './report/agent.ts'
import { company } from './report/company.ts'

const audioTypes: Record<string, string> = {
  '.ogg': 'audio/ogg', '.opus': 'audio/ogg', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4', '.wav': 'audio/wav',
}

try {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { from: { type: 'string' }, at: { type: 'string' }, text: { type: 'string' } },
  })
  const path = positionals[0]
  if (!values.from || (!path && !values.text)) {
    throw new Error('Usage: npm run report -- --from <name> [--at <ISO time>] (--text "<message>" | <message.txt | voice note>)')
  }
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
    throw new Error('Set GOOGLE_GENERATIVE_AI_API_KEY in .env or your shell.')
  }
  const mediaType = path ? audioTypes[extname(path).toLowerCase()] : undefined
  const input = mediaType
    ? { audio: { data: await readFile(path), mediaType } }
    : { text: values.text ?? await readFile(path, 'utf8') }
  const sentAt = values.at ?? new Date().toISOString()
  const result = await readMessage(input, { sender: values.from, sentAt, company })
  console.log(JSON.stringify(result, null, 2))
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Report failed')
  process.exitCode = 1
}
