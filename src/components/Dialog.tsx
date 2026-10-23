import { useEffect, useRef, type ReactNode } from 'react'

interface DialogProps {
  title: string
  onClose: () => void
  children: ReactNode
  variant?: 'brutalist' | 'glass'
}

export default ({ title, onClose, children, variant = 'brutalist' }: DialogProps) => {
  const dialogRef = useRef<HTMLDialogElement>(null)

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const previouslyFocused = document.activeElement as HTMLElement | null
    if (!dialog.open) dialog.showModal()
    return () => {
      if (dialog.open) dialog.close()
      if (previouslyFocused?.isConnected) previouslyFocused.focus()
    }
  }, [])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    const handleCancel = (event: Event) => {
      event.preventDefault()
      onClose()
    }
    dialog.addEventListener('cancel', handleCancel)
    return () => dialog.removeEventListener('cancel', handleCancel)
  }, [onClose])

  return (
    <dialog
      ref={dialogRef}
      className={variant === 'glass' ? 'dialog dialog-glass' : 'dialog'}
      aria-label={title}
      onClick={(event) => { if (event.target === dialogRef.current) onClose() }}
    >
      <div className="dialog-header">
        <h2>{title}</h2>
        <button type="button" onClick={onClose} aria-label="关闭">×</button>
      </div>
      <div className="dialog-body">{children}</div>
    </dialog>
  )
}
