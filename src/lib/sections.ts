interface SectionGroup<T> {
  key: string
  section: string
  items: { item: T; index: number }[]
}

/** Only consecutive items are grouped; each keeps its index in the whole list. */
export function groupBySection<T extends { section: string }>(items: T[]): SectionGroup<T>[] {
  const groups: SectionGroup<T>[] = []
  items.forEach((item, index) => {
    const last = groups.at(-1)
    if (last && last.section === item.section) last.items.push({ item, index })
    else groups.push({ key: `${index}`, section: item.section, items: [{ item, index }] })
  })
  return groups
}
