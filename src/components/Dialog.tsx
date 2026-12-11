import { useLayoutEffect, useRef, useState, type ReactNode } from 'react'
import { createGlassPanel } from 'liquid-glass-surfaces/glass/ios27'
import { OverlayScrollbars } from 'overlayscrollbars'
import 'overlayscrollbars/overlayscrollbars.css'
import { spotlightMotion } from './searchMotion'
import { SearchField } from './searchField'

interface DialogProps {
  title: string
  placeholder: string
  onClose: () => void
  children: (query: string) => ReactNode
}

export default function Dialog({ title, placeholder, onClose, children }: DialogProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const lensRef = useRef<HTMLDivElement>(null)
  const fieldRef = useRef<HTMLDivElement>(null)
  const contentRef = useRef<HTMLDivElement>(null)
  const motion = useRef<ReturnType<typeof spotlightMotion> | null>(null)
  const [query, setQuery] = useState('')

  useLayoutEffect(() => {
    const dialog = dialogRef.current!
    const host = fieldRef.current!
    const content = contentRef.current!
    const scroller = content.parentElement!
    const trigger = document.activeElement
    const field = new SearchField(placeholder)
    field.element.style.cssText = 'display:flex;align-items:center;height:100%'
    const root = host.shadowRoot ?? host.attachShadow({ mode: 'open', delegatesFocus: true })
    root.append(field.element)
    const changed = () => setQuery(field.getValue())
    field.element.addEventListener('lg-search', changed)
    dialog.showModal()
    field.focus({ preventScroll: true })

    // Measure the content independently of its animated viewport.
    const fit = () => {
      const limit = parseFloat(getComputedStyle(scroller).maxHeight)
      scroller.style.height = Math.min(content.offsetHeight, limit) + 'px'
    }
    const scrollbars = OverlayScrollbars(scroller, {
      overflow: { x: 'hidden', y: 'scroll' },
      scrollbars: { autoHide: 'leave', autoHideDelay: 450 }
    })
    fit()
    const glass = createGlassPanel(lensRef.current!, { cornerRadius: 24 })
    motion.current = spotlightMotion(dialog)
    const observer = new ResizeObserver(fit)
    observer.observe(content)
    window.addEventListener('resize', fit)
    return () => {
      window.removeEventListener('resize', fit)
      motion.current?.destroy()
      motion.current = null
      observer.disconnect()
      scrollbars.destroy()
      glass.destroy()
      field.element.removeEventListener('lg-search', changed)
      field.disconnect()
      field.element.remove()
      dialog.close()
      if (trigger instanceof HTMLElement && trigger.isConnected) trigger.focus({ preventScroll: true })
    }
  }, [placeholder])

  const dismiss = () => motion.current?.close(onClose)

  return (
    <dialog ref={dialogRef} className="tool-dialog" aria-label={title}
      onCancel={event => { event.preventDefault(); dismiss() }}
      onClick={event => {
        if (event.target !== event.currentTarget) return
        const r = event.currentTarget.getBoundingClientRect()
        const outside = event.clientX < r.left || event.clientX > r.right ||
          event.clientY < r.top || event.clientY > r.bottom
        if (outside) dismiss()
      }}
    >
      <div className="tool-lens" ref={lensRef} aria-hidden="true" />
      <div className="tool-search-row">
        <div className="tool-field" ref={fieldRef} />
      </div>
      <div className="tool-results" data-overlayscrollbars-initialize="">
        <div className="tool-result-content" ref={contentRef}>{children(query.trim().toLowerCase())}</div>
      </div>
    </dialog>
  )
}
