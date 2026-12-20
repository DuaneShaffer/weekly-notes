import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { QuestionDraftList, draftKey, type DraftItem } from '../components/QuestionDraftList'
import { LeaveSheet } from '../components/LeaveSheet'
import { LoadError, Loading, NotFound } from '../components/States'
import { LONG_TOAST_MS, useToast } from '../components/Toast'
import { useUnsavedGuard } from '../hooks/useUnsavedGuard'
import { getProject, listQuestions, saveQuestions } from '../db/repo'
import type { Project, Question } from '../db/types'
import { termsFor } from '../lib/terms'
import { errorText } from '../lib/errors'

function sameDrafts(a: DraftItem[], b: DraftItem[]) {
  return a.length === b.length && a.every((x, i) => x.id === b[i].id && x.text === b[i].text && x.section === b[i].section)
}

const toDraft = (q: Question): DraftItem => ({ key: q.id, id: q.id, text: q.text, section: q.section, include: true })

export function QuestionsEditorPage() {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [project, setProject] = useState<Project | null | undefined>(undefined)
  const [original, setOriginal] = useState<DraftItem[]>([])
  const [items, setItems] = useState<DraftItem[]>([])
  const [archived, setArchived] = useState<Question[]>([])
  const [error, setError] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([getProject(projectId), listQuestions(projectId, { includeArchived: true })]).then(([p, questions]) => {
      if (cancelled) return
      const drafts = questions.filter((q) => !q.archived).map(toDraft)
      setProject(p ?? null)
      setOriginal(drafts)
      setItems(drafts)
      setArchived(questions.filter((q) => q.archived))
    }, setError)
    return () => {
      cancelled = true
    }
  }, [projectId])

  const dirty = project != null && !saving && !sameDrafts(items, original)
  const blocker = useUnsavedGuard(dirty)

  if (error) return <LoadError error={error} />
  if (project === undefined) return <Loading />
  if (project === null) return <NotFound what="Project" />

  const terms = termsFor(project)
  const back = `/projects/${project.id}`
  const blank = items.filter((i) => !i.text.trim()).length
  const restorable = archived.filter((q) => !items.some((i) => i.id === q.id))

  async function save() {
    if (!project) return
    setSaving(true)
    try {
      const result = await saveQuestions(project.id, items)
      toast(
        result.archived
          ? `Saved. Notes for ${terms.count(result.archived)} you removed are kept.`
          : `${terms.Items} saved`,
      )
      navigate(back, { replace: true })
    } catch (e) {
      setSaving(false)
      toast(`Not saved: ${errorText(e, 'unknown error')}. Your edits are still here; try again.`, LONG_TOAST_MS)
    }
  }

  function add() {
    const last = items.at(-1)
    setItems([...items, { key: draftKey(), text: '', section: last?.section ?? '', include: true }])
  }

  return (
    <div className="screen">
      <TopBar
        back={{ to: back, label: project.name }}
        title={terms.Items}
        actions={
          <button type="button" className="bar-button strong" onClick={save} disabled={!dirty}>
            Save
          </button>
        }
      />
      <main className="content stack">
        <p className="muted small" style={{ margin: '0 4px' }}>
          {project.kind === 'people'
            ? 'Add, rename and reorder people. Removing someone keeps their earlier notes, and you can bring them back later.'
            : 'Edit wording, sections and order. Removing a question that already has answers keeps those answers in its history.'}{' '}
          {project.kind !== 'people' && <Link to={`/projects/${project.id}/import`}>Import from PDF</Link>}
        </p>
        {items.length > 0 && <QuestionDraftList items={items} onChange={setItems} mode="edit" terms={terms} />}
        <button type="button" className="button block" onClick={add}>
          {terms.addItem}
        </button>
        {blank > 0 && <p className="muted small">Empty entries are skipped when you save.</p>}
        <button type="button" className="button primary block" onClick={save} disabled={!dirty}>
          Save {terms.items}
        </button>

        {restorable.length > 0 && (
          <section>
            <div className="section-heading">
              <h2>Removed</h2>
            </div>
            <ul className="list">
              {restorable.map((q) => (
                <li key={q.id} className="row" style={{ cursor: 'default' }}>
                  <span className="row-main clamp-2">{q.text}</span>
                  <button type="button" className="link-button" onClick={() => setItems([...items, toDraft(q)])}>
                    Bring back
                  </button>
                </li>
              ))}
            </ul>
          </section>
        )}
      </main>
      <LeaveSheet blocker={blocker} what={`${terms.item} edits`} />
    </div>
  )
}
