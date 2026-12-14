import { readFile } from 'node:fs/promises'
import { extract } from './extract.ts'

try {
  const path = process.argv[2]
  if (!path) throw new Error('Usage: npm run extract -- <image>')
  if (!process.env.GOOGLE_GENERATIVE_AI_API_KEY?.trim()) {
    throw new Error('Set GOOGLE_GENERATIVE_AI_API_KEY in .env or your shell.')
  }
  const result = await extract(await readFile(path))
  console.log(JSON.stringify(result, null, 2))
} catch (error) {
  console.error(error instanceof Error ? error.message : 'Extraction failed')
  process.exitCode = 1
}
