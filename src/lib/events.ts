type Listener = () => void

const listeners = new Set<Listener>()

export function onDataChange(listener: Listener): () => void {
  listeners.add(listener)
  return () => listeners.delete(listener)
}

export function notifyDataChange(): void {
  for (const listener of listeners) listener()
}
