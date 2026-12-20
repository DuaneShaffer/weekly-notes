import { useEffect, useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TopBar } from '../components/TopBar'
import { QuestionDraftList, draftKey, type DraftItem } from '../components/QuestionDraftList'
import { LeaveSheet } from '../components/LeaveSheet'
import { LoadError, Loading, NotFound } from '../components/States'
import { useToast } from '../components/Toast'
import { useUnsavedGuard } from '../hooks/useUnsavedGuard'
import { getProject, listQuestions, saveQuestions } from '../db/repo'
import type { Project } from '../db/types'

function sameDrafts(a: DraftItem[], b: DraftItem[]) {
  return a.length === b.length && a.every((x, i) => x.id === b[i].id && x.text === b[i].text && x.section === b[i].section)
}

export function QuestionsEditorPage() {
  const { projectId = '' } = useParams()
  const navigate = useNavigate()
  const toast = useToast()
  const [project, setProject] = useState<Project | null | undefined>(undefined)
  const [original, setOriginal] = useState<DraftItem[]>([])
  const [items, setItems] = useState<DraftItem[]>([])
  const [error, setError] = useState<unknown>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    let cancelled = false
    Promise.all([getProject(projectId), listQuestions(projectId)]).then(([p, questions]) => {
      if (cancelled) return
      const drafts = questions.map((q) => ({ key: q.id, id: q.id, text: q.text, section: q.section, include: true }))
      setProject(p ?? null)
      setOriginal(drafts)
      setItems(drafts)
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

  const back = `/projects/${project.id}`
  const blank = items.filter((i) => !i.text.trim()).length

  async function save() {
    if (!project) return
    setSaving(true)
    try {
      const result = await saveQuestions(project.id, items)
      toast(
        result.archived
          ? `Questions saved. ${result.archived} removed question${result.archived === 1 ? ' keeps its' : 's keep their'} past answers.`
          : 'Questions saved',
      )
      navigate(back, { replace: true })
    } catch (e) {
      setSaving(false)
      setError(e)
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
        title="Questions"
        actions={
          <button type="button" className="bar-button strong" onClick={save} disabled={!dirty}>
            Save
          </button>
        }
      />
      <main className="content stack">
        <p className="muted small" style={{ margin: '0 4px' }}>
          Edit wording, sections and order. Removing a question that already has answers keeps those answers in its
          history. <Link to={`/projects/${project.id}/import`}>Import from PDF</Link>
        </p>
        {items.length > 0 && <QuestionDraftList items={items} onChange={setItems} mode="edit" />}
        <button type="button" className="button block" onClick={add}>
          Add question
        </button>
        {blank > 0 && <p className="muted small">Empty questions are skipped when you save.</p>}
        <button type="button" className="button primary block" onClick={save} disabled={!dirty}>
          Save questions
        </button>
      </main>
      <LeaveSheet blocker={blocker} what="question edits" />
    </div>
  )
}
