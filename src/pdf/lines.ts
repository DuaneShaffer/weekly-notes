export interface TextLine {
  text: string
  page: number
  fontSize: number
  /** Vertical distance from the previous line, in multiples of this line's font size. Large at page starts. */
  gapBefore: number
}

/** The subset of a pdf.js TextItem this module reads. */
export interface PositionedText {
  str: string
  transform: number[]
  width: number
  height: number
}

export const PARAGRAPH_GAP = 1.6
const PAGE_START_GAP = 99

interface Run {
  str: string
  x: number
  y: number
  size: number
  width: number
}

function toRun(item: PositionedText): Run {
  const [, , c, d, x, y] = item.transform
  const size = Math.hypot(c, d) || item.height || 10
  return { str: item.str, x, y, size, width: item.width }
}

/** Rebuilds reading-order lines from positioned text runs on one page. */
export function linesFromItems(items: PositionedText[], page: number): TextLine[] {
  const runs = items
    .filter((item) => item.str.length > 0)
    .map(toRun)
    .sort((a, b) => b.y - a.y || a.x - b.x)

  const rows: Run[][] = []
  for (const run of runs) {
    const row = rows.at(-1)
    if (row && Math.abs(row[0].y - run.y) <= Math.max(row[0].size, run.size) * 0.5) row.push(run)
    else rows.push([run])
  }

  const lines: TextLine[] = []
  let previousY: number | null = null
  for (const row of rows) {
    row.sort((a, b) => a.x - b.x)
    let text = ''
    let end = -Infinity
    for (const run of row) {
      const needsSpace = text && !/\s$/.test(text) && !/^\s/.test(run.str) && run.x - end > run.size * 0.15
      text += (needsSpace ? ' ' : '') + run.str
      end = run.x + run.width
    }
    const fontSize = Math.max(...row.map((r) => r.size))
    const y = row[0].y
    const gapBefore = previousY === null ? PAGE_START_GAP : (previousY - y) / fontSize
    previousY = y
    if (text.trim()) lines.push({ text, page, fontSize, gapBefore })
  }
  return lines
}

/** Lines from pasted text: blank lines mark paragraph breaks. */
export function linesFromPlainText(text: string): TextLine[] {
  const lines: TextLine[] = []
  let gap = PAGE_START_GAP
  for (const raw of text.replace(/\r\n?/g, '\n').split('\n')) {
    if (!raw.trim()) {
      gap = Math.max(gap, PARAGRAPH_GAP + 0.4)
      continue
    }
    lines.push({ text: raw, page: 1, fontSize: 12, gapBefore: gap })
    gap = 1.2
  }
  return lines
}
