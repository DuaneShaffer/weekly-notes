export interface SectionGroup<T> {
  key: string
  section: string
  items: { item: T; index: number }[]
}

/** Groups consecutive items that share a section, keeping each item's overall position. */
export function groupBySection<T extends { section: string }>(items: T[]): SectionGroup<T>[] {
  const groups: SectionGroup<T>[] = []
  items.forEach((item, index) => {
    const last = groups.at(-1)
    if (last && last.section === item.section) last.items.push({ item, index })
    else groups.push({ key: `${index}`, section: item.section, items: [{ item, index }] })
  })
  return groups
}
