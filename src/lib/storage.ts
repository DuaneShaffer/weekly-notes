// localStorage throws when storage is full or disabled; everything kept here is a best-effort extra, so carry on without it.
function safely<T>(fn: () => T, fallback: T): T {
  try {
    return fn()
  } catch {
    return fallback
  }
}

const PREFIX = 'weekly-notes:'

export function readLocal(key: string): string | null {
  return safely(() => localStorage.getItem(PREFIX + key), null)
}

export function writeLocal(key: string, value: string): void {
  safely(() => localStorage.setItem(PREFIX + key, value), undefined)
}

export function removeLocal(key: string): void {
  safely(() => localStorage.removeItem(PREFIX + key), undefined)
}

export function removeLocalWithPrefix(prefix: string): void {
  safely(() => {
    for (const key of Object.keys(localStorage)) if (key.startsWith(PREFIX + prefix)) localStorage.removeItem(key)
  }, undefined)
}
