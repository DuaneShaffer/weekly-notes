import { useRef, useState, type ChangeEvent } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { QuestionDraftList, draftKey, type DraftItem } from '../components/QuestionDraftList'
import { LeaveSheet } from '../components/LeaveSheet'
import { LoadError, Loading, NotFound } from '../components/States'
import { useToast } from '../components/Toast'
import { useQuery } from '../hooks/useQuery'
import { useUnsavedGuard } from '../hooks/useUnsavedGuard'
import { getProject, listQuestions, saveQuestions } from '../db/repo'
import { planImport } from '../lib/matching'
import { linesFromPlainText, type TextLine } from '../pdf/lines'
import { termsFor } from '../lib/terms'
import { linesToText, parseQuestions, type ParseStrategy } from '../pdf/parse'

type Step =
  | { kind: 'choose'; error?: string }
  | { kind: 'reading'; fileName: string }
  | { kind: 'paste' }
  | { kind: 'review'; source: string; strategy: ParseStrategy; lines: TextLine[]; pageCount: number; pages: number[] }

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
  const fileInput = useRef<HTMLInputElement>(null)

  const included = items.filter((i) => i.include && i.text.trim())
  const blocker = useUnsavedGuard(step.kind === 'review' && items.length > 0 && !saving)

  if (error) return <LoadError error={error} />
  if (data === undefined) return <Loading />
  if (data === null) return <NotFound what="Project" />
  const { project, questions } = data
  const existing = questions.filter((q) => !q.archived).length
  const source = step.kind === 'review' && step.source !== 'Pasted text' ? step.source : ''
  const plan = planImport(
    questions,
    included.map((i) => ({ text: i.text, section: i.section, sourcePdf: source })),
    existing > 0 ? mode : 'replace',
  )

  function review(lines: TextLine[], source: string, pages?: number[]) {
    const pageCount = Math.max(1, ...lines.map((l) => l.page))
    const selected = pages ?? Array.from({ length: pageCount }, (_, i) => i + 1)
    const result = parseQuestions(lines.filter((l) => selected.includes(l.page)))
    const includeByDefault = result.strategy !== 'paragraphs'
    setItems(
      result.questions.map((q) => ({
        key: draftKey(),
        text: q.text,
        section: q.section,
        include: includeByDefault,
        page: q.page,
      })),
    )
    setStep({ kind: 'review', source, strategy: result.strategy, lines, pageCount, pages: selected })
    if (!pages) window.scrollTo(0, 0)
  }

  function togglePage(page: number) {
    if (step.kind !== 'review') return
    const pages = step.pages.includes(page) ? step.pages.filter((p) => p !== page) : [...step.pages, page].sort((a, b) => a - b)
    review(step.lines, step.source, pages)
  }

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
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
      review(lines, file.name)
    } catch (e) {
      setStep({ kind: 'choose', error: e instanceof Error ? e.message : 'The PDF could not be read.' })
    }
  }

  async function save() {
    setSaving(true)
    try {
      await saveQuestions(project.id, plan.drafts)
      toast(`Saved ${plan.matched + plan.added} question${plan.matched + plan.added === 1 ? '' : 's'}`)
      navigate(`/projects/${project.id}`, { replace: true })
    } catch (e) {
      setSaving(false)
      toast(e instanceof Error ? `Not saved: ${e.message}` : 'The questions could not be saved.')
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
              <input
                ref={fileInput}
                type="file"
                accept="application/pdf,.pdf"
                className="visually-hidden"
                onChange={onFile}
                aria-label="PDF file"
              />
              <button type="button" className="button primary block" onClick={() => fileInput.current?.click()}>
                Choose PDF
              </button>
              <button type="button" className="button block" onClick={() => setStep({ kind: 'paste' })}>
                Paste text instead
              </button>
            </div>
            {step.error && (
              <div className="callout warning" role="alert">
                <p>{step.error}</p>
              </div>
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
                onClick={() => review(linesFromPlainText(pasted), 'Pasted text')}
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
                {items.length === 0 ? 'No questions found' : `Review ${items.length} question${items.length === 1 ? '' : 's'}`}
              </h1>
              <p className="subtitle">
                From {step.source}. {STRATEGY_NOTES[step.strategy]}
              </p>
            </header>

            {step.pageCount > 1 && (
              <fieldset className="page-picker">
                <legend className="field-label">Pages to use</legend>
                <div className="chips">
                  {Array.from({ length: step.pageCount }, (_, i) => i + 1).map((page) => (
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

            {items.length > 0 && <QuestionDraftList items={items} onChange={setItems} mode="review" terms={termsFor(project)} />}
            <button
              type="button"
              className="button block"
              onClick={() => setItems([...items, { key: draftKey(), text: '', section: '', include: true }])}
            >
              Add question
            </button>

            {existing > 0 && (
              <fieldset className="list" style={{ border: 0, padding: 0, margin: 0 }}>
                <legend className="field-label" style={{ padding: '0 4px 6px' }}>
                  This project already has {existing} questions
                </legend>
                <label className="radio-row">
                  <input type="radio" name="mode" checked={mode === 'append'} onChange={() => setMode('append')} />
                  <span>Add these after them</span>
                </label>
                <label className="radio-row" style={{ borderTop: '1px solid var(--rule)' }}>
                  <input type="radio" name="mode" checked={mode === 'replace'} onChange={() => setMode('replace')} />
                  <span>
                    Replace them
                    <span className="row-meta">Questions that already have answers are kept in history.</span>
                  </span>
                </label>
              </fieldset>
            )}

            {existing > 0 && (plan.matched > 0 || plan.skipped > 0) && (
              <p className="muted small" style={{ margin: '0 4px' }}>
                {plan.matched > 0 &&
                  `${plan.matched} match questions this project already had, so their earlier answers stay attached. `}
                {plan.skipped > 0 && `${plan.skipped} are already in the project and will be skipped.`}
              </p>
            )}

            <div className="button-row">
              <button
                type="button"
                className="button"
                style={{ flex: '0 0 auto' }}
                onClick={() => {
                  setItems([])
                  setStep({ kind: 'choose' })
                }}
              >
                Start over
              </button>
              <button type="button" className="button primary" disabled={plan.matched + plan.added === 0 || saving} onClick={save}>
                {existing > 0 && mode === 'replace' ? 'Replace with' : 'Add'} {plan.matched + plan.added} question
                {plan.matched + plan.added === 1 ? '' : 's'}
              </button>
            </div>
          </>
        )}
      </main>
      <LeaveSheet blocker={blocker} what="imported questions" />
    </div>
  )
}
