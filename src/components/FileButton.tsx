import { useRef, type ReactNode } from 'react'

interface FileButtonProps {
  accept: string
  label: string
  className?: string
  onFile: (file: File) => void
  children: ReactNode
}

export function FileButton({ accept, label, className = 'button block', onFile, children }: FileButtonProps) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <input
        ref={input}
        type="file"
        accept={accept}
        className="visually-hidden"
        aria-label={label}
        onChange={(event) => {
          const file = event.target.files?.[0]
          event.target.value = ''
          if (file) onFile(file)
        }}
      />
      <button type="button" className={className} onClick={() => input.current?.click()}>
        {children}
      </button>
    </>
  )
}
