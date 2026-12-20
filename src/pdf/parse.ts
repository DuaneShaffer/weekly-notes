import { PARAGRAPH_GAP, type TextLine } from './lines'

export interface ParsedQuestion {
  text: string
  section: string
  page: number
}

export type ParseStrategy = 'numbered' | 'question-marks' | 'paragraphs'

export interface ParseResult {
  questions: ParsedQuestion[]
  strategy: ParseStrategy
}

const NUMBERED = /^(?:(?:q(?:uestion)?|#)\s*)?\(?(\d{1,3})\s*(?:[.):\]]|\s[-–—])(?!\d)\s*(.*)$/i
const NUMBERED_WORD = /^q(?:uestion)?\s*(\d{1,3})\s+(\S.*)$/i
const LETTERED = /^\(?[a-h][.)]\s+\S/
/** Common bullet marks, or a lone non-ASCII glyph before a capitalised word (icon fonts often map bullets to letters like "Ė"). */
const BULLET = /^(?:[•▪◦●○■□➢►‣⁃∙·*–—-]|[^\x00-\x7F\s](?=\s+\p{Lu}))\s*(?=\S)/u
const PAGE_NUMBER = /^(?:page\s*)?\d{1,4}(?:\s*(?:of|\/)\s*\d{1,4})?$/i

interface Line extends TextLine {
  clean: string
}

const REAL_WORDS_ENDING_IN_F = new Set(['of', 'if', 'off', 'half', 'chief', 'brief', 'leaf', 'staff', 'stuff', 'cliff', 'proof', 'roof', 'belief', 'grief', 'thief', 'chef', 'deaf', 'golf', 'wolf', 'beef', 'reef', 'serf', 'surf', 'turf', 'loaf', 'oaf', 'elf', 'calf'])

/**
 * Some PDFs extract the "fi" and "fl" ligatures with a stray space, as in
 * "f rom" or "benef it". Rejoin them unless the first part is a real word.
 */
function repairLigatures(text: string): string {
  return text.replace(/\b(\p{L}*f) (?=[ilr]\p{Ll})/gu, (match, word: string) => {
    const lower = word.toLowerCase()
    if (REAL_WORDS_ENDING_IN_F.has(lower) || lower.endsWith('self')) return match
    return word
  })
}

function normalize(text: string): string {
  return text.replace(/\s+/g, ' ').trim()
}

/** A lone "f" before a lowercase word only appears when ligatures were extracted with a space. */
function hasBrokenLigatures(lines: TextLine[]): boolean {
  return lines.some((l) => /(?:^|\s)f (?=[ilr]\p{Ll})/u.test(l.text))
}

function numberedStart(text: string): { number: number; rest: string } | null {
  const match = NUMBERED.exec(text) ?? NUMBERED_WORD.exec(text)
  return match ? { number: Number(match[1]), rest: match[2].trim() } : null
}

function median(values: number[]): number {
  if (values.length === 0) return 0
  const sorted = [...values].sort((a, b) => a - b)
  return sorted[Math.floor(sorted.length / 2)]
}

function furnitureKey(line: Line): string {
  return line.clean.replace(/\d+/g, '#').toLowerCase()
}

/** Removes page numbers and running headers or footers that repeat across pages. */
function dropPageFurniture(lines: Line[]): Line[] {
  const pages = new Set(lines.map((l) => l.page)).size
  const repeats = new Map<string, Set<number>>()
  for (const line of lines) {
    const key = furnitureKey(line)
    if (!repeats.has(key)) repeats.set(key, new Set())
    repeats.get(key)!.add(line.page)
  }
  return lines.filter((line) => {
    if (PAGE_NUMBER.test(line.clean)) return false
    if (pages < 3 || numberedStart(line.clean) || line.clean.endsWith('?')) return true
    return repeats.get(furnitureKey(line))!.size < Math.max(3, pages / 2)
  })
}

/** Joins a bare "3." line with the text that follows it. */
function joinBareNumbers(lines: Line[]): Line[] {
  const out: Line[] = []
  for (let i = 0; i < lines.length; i++) {
    const line = lines[i]
    const start = numberedStart(line.clean)
    const next = lines[i + 1]
    if (start && !start.rest && next && !numberedStart(next.clean) && next.gapBefore < PARAGRAPH_GAP) {
      out.push({ ...line, clean: `${line.clean} ${next.clean}` })
      i++
    } else {
      out.push(line)
    }
  }
  return out
}

function appendText(current: string, addition: string): string {
  if (/\p{L}-$/u.test(current)) return current + addition
  return `${current} ${addition}`
}

function isAllCaps(text: string): boolean {
  const letters = text.replace(/[^\p{L}]/gu, '')
  return letters.length >= 3 && letters === letters.toUpperCase() && letters !== letters.toLowerCase()
}

function looksLikeHeading(line: Line, next: Line | undefined, bodySize: number): boolean {
  const text = line.clean
  if (text.length > 80 || /[.?!,;]$/.test(text) || BULLET.test(text) || numberedStart(text)) return false
  if (bodySize && line.fontSize >= bodySize * 1.15) return true
  if (isAllCaps(text)) return true
  const words = text.split(' ').length
  const startsBlock = line.gapBefore >= PARAGRAPH_GAP
  const leadsIntoQuestion = !!next && (!!numberedStart(next.clean) || BULLET.test(next.clean))
  return words <= 8 && startsBlock && leadsIntoQuestion && /^\p{Lu}/u.test(text)
}

const MINOR_WORDS = new Set(['a', 'an', 'and', 'as', 'at', 'by', 'for', 'in', 'of', 'on', 'or', 'the', 'to', 'with'])

/** "WEEKLY PD GROUP CHECK-IN" becomes "Weekly PD Group Check-In"; two-letter words are kept as acronyms. */
function titleCase(text: string): string {
  return text
    .split(' ')
    .map((word, i) =>
      word
        .split('-')
        .map((part, j) => {
          const lower = part.toLowerCase()
          if (i > 0 && j === 0 && MINOR_WORDS.has(lower)) return lower
          if (j === 0 && part.replace(/[^\p{L}]/gu, '').length <= 2) return part
          return lower.replace(/\p{L}/u, (c) => c.toUpperCase())
        })
        .join('-'),
    )
    .join(' ')
}

function headingText(text: string): string {
  const trimmed = text.replace(/:$/, '').trim()
  return isAllCaps(trimmed) ? titleCase(trimmed) : trimmed
}

function parseNumbered(lines: Line[], bodySize: number): ParsedQuestion[] {
  const questions: ParsedQuestion[] = []
  let current: ParsedQuestion | null = null
  let section = ''
  const finish = () => {
    if (current?.text) questions.push(current)
    current = null
  }

  lines.forEach((line, i) => {
    const start = numberedStart(line.clean)
    if (start) {
      finish()
      current = { text: start.rest, section, page: line.page }
    } else if (looksLikeHeading(line, lines[i + 1], bodySize)) {
      finish()
      section = headingText(line.clean)
    } else if (current) {
      const q: ParsedQuestion = current
      const afterCompleteQuestion = /\?["”')]?$/.test(q.text) && line.gapBefore >= PARAGRAPH_GAP
      if (LETTERED.test(line.clean)) q.text = `${q.text}\n${line.clean}`
      else if (BULLET.test(line.clean)) q.text = `${q.text}\n• ${line.clean.replace(BULLET, '')}`
      else if (afterCompleteQuestion) finish()
      else q.text = appendText(q.text, line.clean)
    }
  })
  finish()
  return questions
}

interface Paragraph {
  text: string
  page: number
  section: string
  bullet: boolean
}

function paragraphs(lines: Line[], bodySize: number): Paragraph[] {
  const out: Paragraph[] = []
  let section = ''
  let current: Paragraph | null = null
  lines.forEach((line, i) => {
    if (looksLikeHeading(line, lines[i + 1], bodySize)) {
      current = null
      section = headingText(line.clean)
      return
    }
    const bullet = BULLET.test(line.clean)
    const numbered = numberedStart(line.clean)
    const text = numbered?.rest || line.clean.replace(BULLET, '')
    if (!current || bullet || line.gapBefore >= PARAGRAPH_GAP) {
      current = { text, page: line.page, section, bullet }
      out.push(current)
    } else {
      current.text = appendText(current.text, text)
    }
  })
  return out
}

const SENTENCE_END = /([.?!]["”')]?)\s+(?=["“(]?\p{Lu})/gu

function splitSentences(text: string): string[] {
  return text.replace(SENTENCE_END, '$1\u0000').split('\u0000')
}
const LONG_PARAGRAPH = 400

function parseByQuestionMarks(paras: Paragraph[]): ParsedQuestion[] {
  const questions: ParsedQuestion[] = []
  for (const para of paras) {
    const hasQuestion = para.text.includes('?')
    if (para.bullet && (hasQuestion || paras.filter((p) => p.bullet).length >= 2)) {
      questions.push({ text: para.text, section: para.section, page: para.page })
    } else if (hasQuestion && para.text.length <= LONG_PARAGRAPH) {
      questions.push({ text: para.text, section: para.section, page: para.page })
    } else if (hasQuestion) {
      for (const sentence of splitSentences(para.text)) {
        if (/\?["”')]?$/.test(sentence)) questions.push({ text: sentence, section: para.section, page: para.page })
      }
    }
  }
  return questions
}

function tidy(questions: ParsedQuestion[]): ParsedQuestion[] {
  const seen = new Set<string>()
  const out: ParsedQuestion[] = []
  for (const q of questions) {
    const text = q.text
      .split('\n')
      .map(normalize)
      .filter(Boolean)
      .join('\n')
    const key = `${q.section}\u0000${text.toLowerCase()}`
    if (!text || seen.has(key)) continue
    seen.add(key)
    out.push({ ...q, text })
  }
  return out
}

function countNumberedRun(lines: Line[]): number {
  let count = 0
  let last = 0
  for (const line of lines) {
    const start = numberedStart(line.clean)
    if (!start || !start.rest) continue
    if (start.number === last + 1 || start.number === 1) count++
    last = start.number
  }
  return count
}

export function parseQuestions(input: TextLine[]): ParseResult {
  const repair = hasBrokenLigatures(input)
  const cleaned = input
    .map((l) => ({ ...l, clean: repair ? repairLigatures(normalize(l.text)) : normalize(l.text) }))
    .filter((l) => l.clean)
  const lines = joinBareNumbers(dropPageFurniture(cleaned))
  const bodySize = median(lines.map((l) => l.fontSize))

  if (countNumberedRun(lines) >= 2) {
    return { strategy: 'numbered', questions: tidy(parseNumbered(lines, bodySize)) }
  }
  const paras = paragraphs(lines, bodySize)
  const byMarks = tidy(parseByQuestionMarks(paras))
  if (byMarks.length > 0) return { strategy: 'question-marks', questions: byMarks }
  return {
    strategy: 'paragraphs',
    questions: tidy(paras.map((p) => ({ text: p.text, section: p.section, page: p.page }))),
  }
}

export function linesToText(lines: TextLine[]): string {
  let text = ''
  let page = 0
  for (const line of lines) {
    if (line.page !== page) {
      if (text) text += '\n'
      text += `— Page ${line.page} —\n`
      page = line.page
    } else if (line.gapBefore >= PARAGRAPH_GAP) {
      text += '\n'
    }
    text += `${normalize(line.text)}\n`
  }
  return text.trim()
}
