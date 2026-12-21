interface SessionFieldsProps {
  date: string
  title: string
  onDate: (date: string) => void
  onTitle: (title: string) => void
  titlePlaceholder?: string
}

export function SessionFields({ date, title, onDate, onTitle, titlePlaceholder = 'Optional' }: SessionFieldsProps) {
  return (
    <>
      <label className="field">
        <span className="field-label">Date</span>
        <input className="input" type="date" value={date} onChange={(e) => onDate(e.target.value)} required />
      </label>
      <label className="field">
        <span className="field-label">Title</span>
        <input
          className="input"
          value={title}
          onChange={(e) => onTitle(e.target.value)}
          placeholder={titlePlaceholder}
          maxLength={120}
        />
      </label>
    </>
  )
}
