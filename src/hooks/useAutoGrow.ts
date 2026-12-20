import { useLayoutEffect, type RefObject } from 'react'

export function useAutoGrow(ref: RefObject<HTMLTextAreaElement | null>, value: string): void {
  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    // Collapsing to measure can shorten the page and clamp the scroll position; put it back.
    const scrollY = window.scrollY
    el.style.height = 'auto'
    el.style.height = `${el.scrollHeight}px`
    if (window.scrollY !== scrollY) window.scrollTo(0, scrollY)
  }, [ref, value])
}
