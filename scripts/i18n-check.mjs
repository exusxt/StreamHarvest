import { readFileSync } from 'node:fs'

const file = new URL('../src/shared/i18n.ts', import.meta.url)
const source = readFileSync(file, 'utf8')

function keysForLocale(locale) {
  const start = source.indexOf(`  ${locale}: {`)
  if (start < 0) throw new Error(`missing locale dictionary: ${locale}`)
  const next = source.indexOf('\n  },', start)
  const end = next < 0 ? source.indexOf('\n} as const', start) : next + 4
  const block = source.slice(start, end)
  return new Set([...block.matchAll(/^\s+'([^']+)':/gm)].map((match) => match[1]))
}

function placeholders(text) {
  return [...text.matchAll(/\{([a-zA-Z][a-zA-Z0-9]*)\}/g)].map((match) => match[1]).sort()
}

const enKeys = keysForLocale('en')
const deKeys = keysForLocale('de')
const missingDe = [...enKeys].filter((key) => !deKeys.has(key))
if (missingDe.length) {
  console.error(`German translation missing ${missingDe.length} keys:`)
  for (const key of missingDe) console.error(`  ${key}`)
  process.exit(1)
}

const enBlock = source.slice(source.indexOf('  en: {'), source.indexOf('\n  },', source.indexOf('  en: {')))
const deStart = source.indexOf('  de: {')
const deBlock = source.slice(deStart, source.indexOf('\n  },', deStart))

for (const [blockName, block] of [['English', enBlock], ['German', deBlock]]) {
  for (const match of block.matchAll(/^\s+'([^']+)':\s*(?:'((?:[^'\\]|\\.)*)'|"((?:[^"\\]|\\.)*)")/gm)) {
    const key = match[1]
    const raw = match[2] ?? match[3] ?? ''
    const placeholdersFound = placeholders(raw)
    if (blockName === 'German') {
      const enMatch = enBlock.match(new RegExp(`^\\s+'${key}':\\s*(['"])(.*?)\\1`, 'm'))
      if (enMatch) {
        const dePlaceholders = placeholders(raw)
        const enPlaceholders = placeholders(enMatch[2])
        if (dePlaceholders.join(',') !== enPlaceholders.join(',')) {
          console.error(`Placeholder mismatch for ${key}: English=${enPlaceholders.join(',')} German=${dePlaceholders.join(',')}`)
          process.exit(1)
        }
      }
    }
  }
}

console.log(`i18n check passed: ${enKeys.size} English keys, ${deKeys.size} German keys, ${missingDe.length} missing German keys`)
