import { useRef } from 'react'
import { ArrowDown, ArrowUp, Merge, Trash } from './Icons'
import { useAutoGrow } from '../hooks/useAutoGrow'
import type { Terms } from '../lib/terms'

export interface DraftItem {
  key: string
  id?: string
  text: string
  section: string
  include: boolean
  page?: number
}

interface DraftListProps {
  items: DraftItem[]
  onChange: (items: DraftItem[]) => void
  /** Import review shows include toggles and merge; the editor shows reordering. */
  mode: 'edit' | 'review'
  terms: Terms
}

function DraftText({
  value,
  onChange,
  label,
  placeholder,
}: {
  value: string
  onChange: (v: string) => void
  label: string
  placeholder: string
}) {
  const ref = useRef<HTMLTextAreaElement>(null)
  useAutoGrow(ref, value)
  return (
    <textarea
      ref={ref}
      className="textarea"
      rows={1}
      value={value}
      placeholder={placeholder}
      aria-label={label}
      onChange={(e) => onChange(e.target.value)}
      style={{ overflow: 'hidden', resize: 'none' }}
    />
  )
}

export function QuestionDraftList({ items, onChange, mode, terms }: DraftListProps) {
  const people = terms.item === 'person'
  const update = (index: number, patch: Partial<DraftItem>) =>
    onChange(items.map((item, i) => (i === index ? { ...item, ...patch } : item)))
  const move = (index: number, delta: number) => {
    const next = [...items]
    const [item] = next.splice(index, 1)
    next.splice(index + delta, 0, item)
    onChange(next)
  }
  const remove = (index: number) => onChange(items.filter((_, i) => i !== index))
  const mergeUp = (index: number) => {
    const next = [...items]
    const above = next[index - 1]
    next[index - 1] = { ...above, text: `${above.text.trim()} ${next[index].text.trim()}`.trim() }
    next.splice(index, 1)
    onChange(next)
  }

  let shown = 0
  return (
    <ol className="edit-list">
      {items.map((item, index) => {
        const number = item.include ? ++shown : null
        return (
          <li key={item.key} className={`edit-item ${item.include ? '' : 'excluded'}`}>
            <span className="q-number">{number ?? '–'}</span>
            <DraftText
              value={item.text}
              onChange={(text) => update(index, { text })}
              label={`${terms.Item} ${index + 1}`}
              placeholder={people ? 'Name' : 'Question'}
            />
            <input
              className="input"
              style={{ gridColumn: 2 }}
              value={item.section}
              placeholder={people ? 'Group (optional)' : 'Section (optional)'}
              aria-label={`${people ? 'Group' : 'Section'} for ${terms.item} ${index + 1}`}
              onChange={(e) => update(index, { section: e.target.value })}
            />
            <div className="edit-tools">
              {mode === 'review' && (
                <label className="include-toggle">
                  <input
                    type="checkbox"
                    className="checkbox"
                    checked={item.include}
                    onChange={(e) => update(index, { include: e.target.checked })}
                  />
                  Include
                </label>
              )}
              <button
                type="button"
                className="icon-button"
                aria-label="Move up"
                disabled={index === 0}
                onClick={() => move(index, -1)}
              >
                <ArrowUp />
              </button>
              <button
                type="button"
                className="icon-button"
                aria-label="Move down"
                disabled={index === items.length - 1}
                onClick={() => move(index, 1)}
              >
                <ArrowDown />
              </button>
              {mode === 'review' && (
                <button
                  type="button"
                  className="icon-button"
                  aria-label={`Join with the ${terms.item} above`}
                  disabled={index === 0}
                  onClick={() => mergeUp(index)}
                >
                  <Merge />
                  Join above
                </button>
              )}
              <button type="button" className="icon-button danger" aria-label="Delete" onClick={() => remove(index)}>
                <Trash />
              </button>
            </div>
          </li>
        )
      })}
    </ol>
  )
}

let keyCounter = 0
export function draftKey(): string {
  keyCounter += 1
  return `d${keyCounter}`
}
