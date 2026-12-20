import { describe, expect, it } from 'vitest'
import { PDFDocument, StandardFonts } from 'pdf-lib'
import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import { linesFromItems, type PositionedText, type TextLine } from '../pdf/lines'
import { parseQuestions } from '../pdf/parse'

async function makePdf(pages: { text: string; size: number; gap?: number }[][]): Promise<Uint8Array> {
  const doc = await PDFDocument.create()
  const font = await doc.embedFont(StandardFonts.Helvetica)
  const bold = await doc.embedFont(StandardFonts.HelveticaBold)
  for (const lines of pages) {
    const page = doc.addPage([612, 792])
    let y = 740
    for (const line of lines) {
      y -= line.gap ?? line.size * 1.3
      page.drawText(line.text, { x: 72, y, size: line.size, font: line.size > 12 ? bold : font })
    }
  }
  return doc.save()
}

async function extract(bytes: Uint8Array): Promise<TextLine[]> {
  const task = pdfjs.getDocument({ data: bytes })
  const doc = await task.promise
  const lines: TextLine[] = []
  for (let n = 1; n <= doc.numPages; n++) {
    const content = await (await doc.getPage(n)).getTextContent()
    lines.push(...linesFromItems(content.items.filter((i) => 'str' in i) as PositionedText[], n))
  }
  await task.destroy()
  return lines
}

describe('PDF import end to end', () => {
  it('finds numbered questions and sections in a generated PDF', async () => {
    const bytes = await makePdf([
      [
        { text: 'Weekly Discussion', size: 20 },
        { text: 'Please read chapter 3 before we meet.', size: 11, gap: 30 },
        { text: 'Opening', size: 15, gap: 30 },
        { text: '1. What is one thing you noticed in this', size: 11 },
        { text: 'chapter that you had not seen before?', size: 11 },
        { text: '2. Where did you disagree with the author?', size: 11 },
      ],
      [
        { text: 'Application', size: 15 },
        { text: '3. What will you try this week?', size: 11 },
      ],
    ])
    const result = parseQuestions(await extract(bytes))
    expect(result.strategy).toBe('numbered')
    expect(result.questions.map((q) => [q.section, q.text, q.page])).toEqual([
      ['Opening', 'What is one thing you noticed in this chapter that you had not seen before?', 1],
      ['Opening', 'Where did you disagree with the author?', 1],
      ['Application', 'What will you try this week?', 2],
    ])
  })
})
