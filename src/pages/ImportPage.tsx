import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { QuestionDraftList, draftKey, type DraftItem } from '../components/QuestionDraftList'
import { LeaveSheet } from '../components/LeaveSheet'
import { FileButton } from '../components/FileButton'
import { ErrorCallout, LoadError, Loading, NotFound } from '../components/States'
import { LONG_TOAST_MS, useToast } from '../components/Toast'
import { useQuery } from '../hooks/useQuery'
import { useUnsavedGuard } from '../hooks/useUnsavedGuard'
import { getProject, listQuestions, saveQuestions, splitArchived } from '../db/repo'
import { planImport } from '../lib/matching'
import { linesFromPlainText, type TextLine } from '../pdf/lines'
import { termsFor } from '../lib/terms'
import { linesToText, parseQuestions, type ParseStrategy } from '../pdf/parse'
import { errorText } from '../lib/errors'

type Step =
  | { kind: 'choose'; error?: string }
  | { kind: 'reading'; fileName: string }
  | { kind: 'paste' }
  | { kind: 'review'; fileName: string; strategy: ParseStrategy; lines: TextLine[]; pages: number[] }

const STRATEGY_NOTES: Record<ParseStrategy, string> = {
  numbered: 'Questions were found by their numbering.',
  'question-marks': 'No numbering was found, so sentences ending in a question mark were picked out. Check them carefully.',
  paragraphs: 'No questions were recognized, so every paragraph is listed. Untick the ones that aren’t questions.',
}

export function ImportPage() {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const { data, error } = useQuery(async () => {
    const project = await getProject(projectId)
    return project ? { project, questions: await listQuestions(projectId, { includeArchived: true }) } : null
  }, [projectId])
  const [step, setStep] = useState<Step>({ kind: 'choose' })
  const [items, setItems] = useState<DraftItem[]>([])
  const [pasted, setPasted] = useState('')
  const [mode, setMode] = useState<'append' | 'replace'>('append')
  const [saving, setSaving] = useState(false)

  const included = items.filter((i) => i.include && i.text.trim())
  const blocker = useUnsavedGuard(step.kind === 'review' && items.length > 0 && !saving)

  if (error) return <LoadError error={error} />
  if (data === undefined) return <Loading />
  if (data === null) return <NotFound what="Project" />
  const { project, questions } = data
  const existing = splitArchived(questions).active.length
  const sourcePdf = step.kind === 'review' ? step.fileName : ''
  const pageCount = step.kind === 'review' ? Math.max(1, ...step.lines.map((l) => l.page)) : 0
  const terms = termsFor(project)
  const plan = planImport(
    questions,
    included.map((i) => ({ text: i.text, section: i.section, sourcePdf })),
    mode,
  )
  const toSave = plan.matched + plan.added

  /** `fileName` is empty for pasted text. With no `pages`, every page is used. */
  function review(lines: TextLine[], fileName: string, pages?: number[]) {
    const selected = pages ?? [...new Set(lines.map((l) => l.page))].sort((a, b) => a - b)
    const result = parseQuestions(lines.filter((l) => selected.includes(l.page)))
    const includeByDefault = result.strategy !== 'paragraphs'
    setItems(
      result.questions.map((q) => ({ key: draftKey(), text: q.text, section: q.section, include: includeByDefault })),
    )
    setStep({ kind: 'review', fileName, strategy: result.strategy, lines, pages: selected })
  }

  function startReview(lines: TextLine[], fileName: string) {
    review(lines, fileName)
    window.scrollTo(0, 0)
  }

  function togglePage(page: number) {
    if (step.kind !== 'review') return
    const pages = step.pages.includes(page) ? step.pages.filter((p) => p !== page) : [...step.pages, page].sort((a, b) => a - b)
    review(step.lines, step.fileName, pages)
  }

  async function onFile(file: File) {
    setStep({ kind: 'reading', fileName: file.name })
    try {
      const { extractPdfLines } = await import('../pdf/extract')
      const lines = await extractPdfLines(await file.arrayBuffer())
      if (lines.length === 0) {
        setStep({
          kind: 'choose',
          error:
            'This PDF has no selectable text, so it is probably a scanned image. Copy the questions from another source and use “Paste text” instead.',
        })
        return
      }
      startReview(lines, file.name)
    } catch (e) {
      setStep({ kind: 'choose', error: errorText(e, 'The PDF could not be read.') })
    }
  }

  async function save() {
    setSaving(true)
    try {
      await saveQuestions(project.id, plan.drafts)
      toast(`Saved ${terms.count(toSave)}`)
      navigate(`/projects/${project.id}`, { replace: true })
    } catch (e) {
      setSaving(false)
      toast(`Not saved: ${errorText(e, 'the questions could not be saved')}`, LONG_TOAST_MS)
    }
  }

  const back = { to: `/projects/${project.id}`, label: project.name }

  return (
    <div className="screen">
      <TopBar back={back} title="Import questions" />
      <main className="content stack">
        {step.kind === 'choose' && (
          <>
            <div className="empty">
              <h2>Import from a PDF</h2>
              <p>
                The PDF is read on this device and is not stored or uploaded. You’ll review the questions before they’re
                added.
              </p>
              <FileButton accept="application/pdf,.pdf" label="PDF file" className="button primary block" onFile={onFile}>
                Choose PDF
              </FileButton>
              <button type="button" className="button block" onClick={() => setStep({ kind: 'paste' })}>
                Paste text instead
              </button>
            </div>
            {step.error && (
              <ErrorCallout>
                <p>{step.error}</p>
              </ErrorCallout>
            )}
          </>
        )}

        {step.kind === 'reading' && <div className="loading">Reading {step.fileName}…</div>}

        {step.kind === 'paste' && (
          <>
            <label className="field">
              <span className="field-label">Paste the questions</span>
              <textarea
                className="textarea"
                rows={12}
                value={pasted}
                onChange={(e) => setPasted(e.target.value)}
                placeholder={'1. First question?\n2. Second question?'}
                autoFocus
              />
              <span className="field-hint">Numbered lines, bullets, or one question per paragraph all work.</span>
            </label>
            <div className="button-row">
              <button type="button" className="button" onClick={() => setStep({ kind: 'choose' })}>
                Back
              </button>
              <button
                type="button"
                className="button primary"
                disabled={!pasted.trim()}
                onClick={() => startReview(linesFromPlainText(pasted), '')}
              >
                Find questions
              </button>
            </div>
          </>
        )}

        {step.kind === 'review' && (
          <>
            <header>
              <h1 className="page-title">
                {items.length === 0 ? 'No questions found' : `Review ${terms.count(items.length)}`}
              </h1>
              <p className="subtitle">
                From {step.fileName || 'pasted text'}. {STRATEGY_NOTES[step.strategy]}
              </p>
            </header>

            {pageCount > 1 && (
              <fieldset>
                <legend className="field-label">Pages to use</legend>
                <div className="chips">
                  {Array.from({ length: pageCount }, (_, i) => i + 1).map((page) => (
                    <label key={page} className="chip">
                      <input type="checkbox" checked={step.pages.includes(page)} onChange={() => togglePage(page)} />
                      <span>{page}</span>
                    </label>
                  ))}
                </div>
                <span className="field-hint">Changing pages finds the questions again and discards edits below.</span>
              </fieldset>
            )}

            <details>
              <summary>Show the extracted text</summary>
              <pre className="raw-text">{linesToText(step.lines.filter((l) => step.pages.includes(l.page)))}</pre>
            </details>

            {items.length > 0 && <QuestionDraftList items={items} onChange={setItems} mode="review" terms={terms} />}
            <button
              type="button"
              className="button block"
              onClick={() => setItems([...items, { key: draftKey(), text: '', section: '', include: true }])}
            >
              {terms.addItem}
            </button>

            {existing > 0 && (
              <fieldset className="list">
                <legend className="field-label">This project already has {terms.count(existing)}</legend>
                <label className="radio-row">
                  <input type="radio" name="mode" checked={mode === 'append'} onChange={() => setMode('append')} />
                  <span>Add these after them</span>
                </label>
                <label className="radio-row">
                  <input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                  <span>
                    Replace them
                    <span className="row-meta">Questions that already have answers are kept in history.</span>
                  </span>
                </label>
              </fieldset>
            )}

            {existing > 0 && (plan.matched > 0 || plan.skipped > 0) && (
              <p className="muted small inset">
                {plan.matched > 0 &&
                  `${plan.matched} match questions this project already had, so their earlier answers stay attached. `}
                {plan.skipped > 0 && `${plan.skipped} are already in the project and will be skipped.`}
              </p>
            )}

            <div className="button-row">
              <button
                type="button"
                className="button fixed"
                onClick={() => {
                  setItems([])
                  setStep({ kind: 'choose' })
                }}
              >
                Start over
              </button>
              <button type="button" className="button primary" disabled={toSave === 0 || saving} onClick={save}>
                {existing > 0 && mode === 'replace' ? 'Replace with' : 'Add'} {terms.count(toSave)}
              </button>
            </div>
          </>
        )}
      </main>
      <LeaveSheet blocker={blocker} what="imported questions" />
    </div>
  )
}
