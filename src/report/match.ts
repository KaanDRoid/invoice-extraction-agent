type Named = { id: string, name: string, aliases: string[] }

export const normalize = (text: string) => text.normalize('NFD').replace(/\p{Diacritic}/gu, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()

function distance(a: string, b: string) {
  const row = Array.from({ length: b.length + 1 }, (_, j) => j)
  for (let i = 1; i <= a.length; i++) {
    let previous = row[0]
    row[0] = i
    for (let j = 1; j <= b.length; j++) {
      const current = row[j]
      row[j] = Math.min(row[j] + 1, row[j - 1] + 1, previous + (a[i - 1] === b[j - 1] ? 0 : 1))
      previous = current
    }
  }
  return row[b.length]
}

const keys = (item: Named) => {
  const name = normalize(item.name)
  return [name, name.split(' ')[0], ...item.aliases.map(normalize)]
}

const containsWords = (text: string, words: string) => ` ${text} `.includes(` ${words} `)

// Exact name first, then first name, alias or a name inside a longer phrase
// ("cantiere Colosseo"), then names one or two letters off ("Rossana" for "Roxana").
export function findMatches<T extends Named>(said: string, items: T[]): { matches: T[], exact: boolean } {
  const text = normalize(said)
  if (!text) return { matches: [], exact: false }
  const full = items.filter(item => normalize(item.name) === text)
  if (full.length) return { matches: full, exact: true }
  const exact = items.filter(item => keys(item).some(key => key === text || containsWords(text, key)))
  if (exact.length) return { matches: exact, exact: true }
  const limit = text.length >= 7 ? 2 : 1
  const near = text.length < 4 ? [] : items.filter(item => keys(item).some(key => distance(text, key) <= limit))
  return { matches: near, exact: false }
}
