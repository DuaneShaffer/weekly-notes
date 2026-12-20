import * as pdfjs from 'pdfjs-dist/legacy/build/pdf.mjs'
import workerUrl from 'pdfjs-dist/legacy/build/pdf.worker.min.mjs?url'
import { linesFromItems, type PositionedText, type TextLine } from './lines'

pdfjs.GlobalWorkerOptions.workerSrc = workerUrl

export class PdfReadError extends Error {}

export async function extractPdfLines(data: ArrayBuffer): Promise<TextLine[]> {
  const task = pdfjs.getDocument({ data: new Uint8Array(data) })
  let doc: pdfjs.PDFDocumentProxy
  try {
    doc = await task.promise
  } catch (error) {
    await task.destroy()
    if (error instanceof Error && error.name === 'PasswordException') {
      throw new PdfReadError('This PDF is password-protected. Remove the password, then import it again.')
    }
    throw new PdfReadError('This file could not be read as a PDF.')
  }
  try {
    const lines: TextLine[] = []
    for (let pageNumber = 1; pageNumber <= doc.numPages; pageNumber++) {
      const page = await doc.getPage(pageNumber)
      const content = await page.getTextContent()
      const items = content.items.filter((item): item is PositionedText & typeof item => 'str' in item)
      lines.push(...linesFromItems(items, pageNumber))
      page.cleanup()
    }
    return lines
  } finally {
    await task.destroy()
  }
}
