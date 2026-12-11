import { createElement, useCallback, useEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'
import type { LiquidGlassSearch } from './searchGlass'
import './searchGlass'

interface ExplorerSearchProps {
  value: string
  disabled: boolean
  invalid: boolean
  onChange: (value: string) => void
  focusResult: (last: boolean) => void
}

export default function ExplorerSearch({
  value, disabled, invalid, onChange, focusResult
}: ExplorerSearchProps) {
  const trigger = useRef<HTMLButtonElement>(null)
  const search = useRef<LiquidGlassSearch>(null)
  const active = useRef(false)
  const pull = useRef<{ id: number, y: number, moved: boolean } | null>(null)
  const [open, setOpen] = useState(false)
  const markOpen = useCallback((next: boolean) => {
    active.current = next
    setOpen(next)
  }, [])

  const show = useCallback(() => {
    markOpen(true)
    search.current?.openFromTop()
  }, [markOpen])

  const hide = useCallback((returnFocus = false) => {
    markOpen(false)
    search.current?.closeSearch()
    if (returnFocus) trigger.current?.focus({ preventScroll: true })
  }, [markOpen])

  useEffect(() => {
    const element = search.current
    if (!element) return
    element.setInvalid(invalid)
    if (value !== element.getValue()) element.setValue(value)
  }, [value, invalid])

  useEffect(() => {
    const element = search.current
    if (!element) return
    const changed = (event: Event) => onChange((event as CustomEvent<{ text: string }>).detail.text)
    const closed = () => markOpen(false)
    const down = (event: PointerEvent) => {
      if (!event.isPrimary || event.button !== 0) return
      if (!active.current && !disabled && trigger.current && event.clientY <= 18 &&
        event.target instanceof Element && !event.target.closest('a,button,input,select,textarea')) {
        event.preventDefault() // The top-edge pull owns this gesture, including its first mouse movement.
        pull.current = { id: event.pointerId, y: event.clientY, moved: false }
        element.beginPull(event.clientX, event.clientY)
      }
    }
    const move = (event: PointerEvent) => {
      if (!event.isPrimary) return
      if (pull.current?.id === event.pointerId) {
        pull.current.moved ||= Math.abs(event.clientY - pull.current.y) > 4
        element.movePull(event.clientX, event.clientY)
      }
    }
    const up = (event: PointerEvent) => {
      if (pull.current?.id !== event.pointerId) return
      if (pull.current.moved && event.type !== 'pointercancel') {
        element.movePull(event.clientX, event.clientY)
        markOpen(element.endPull())
      }
      else hide()
      pull.current = null
    }
    const cancelPull = () => {
      if (!pull.current) return
      pull.current = null
      hide()
    }
    const touch = (event: TouchEvent) => {
      if (pull.current && event.touches.length === 1 && event.cancelable) event.preventDefault()
    }
    const key = (event: KeyboardEvent) => {
      if (event.isComposing || event.keyCode === 229 || event.altKey) return
      if (event.ctrlKey || event.metaKey) {
        if (!disabled && !event.shiftKey && /^(k|f)$/i.test(event.key)) {
          event.preventDefault()
          trigger.current?.click()
        }
        return
      }
      if ((active.current || pull.current) && event.key === 'Escape') {
        event.preventDefault()
        pull.current = null
        hide(true)
      } else if (!active.current && !disabled && event.key === '/' && event.target instanceof Element &&
        !event.target.closest('input,select,textarea,[contenteditable="true"]')) {
        event.preventDefault()
        show()
      } else if (event.composedPath().includes(element)) {
        if (['ArrowDown', 'ArrowUp', 'Enter'].includes(event.key)) {
          event.preventDefault()
          focusResult(event.key === 'ArrowUp')
        }
      }
    }
    element.addEventListener('lg-search', changed)
    element.addEventListener('lg-search-close', closed)
    document.addEventListener('pointerdown', down, true)
    document.addEventListener('pointermove', move, { passive: true })
    document.addEventListener('pointerup', up)
    document.addEventListener('pointercancel', up)
    document.addEventListener('touchstart', touch, { passive: false })
    document.addEventListener('keydown', key)
    window.addEventListener('blur', cancelPull)
    return () => {
      element.removeEventListener('lg-search', changed)
      element.removeEventListener('lg-search-close', closed)
      document.removeEventListener('pointerdown', down, true)
      document.removeEventListener('pointermove', move)
      document.removeEventListener('pointerup', up)
      document.removeEventListener('pointercancel', up)
      document.removeEventListener('touchstart', touch)
      document.removeEventListener('keydown', key)
      window.removeEventListener('blur', cancelPull)
    }
  }, [disabled, onChange, focusResult, hide, show, markOpen])

  return (
    <>
      <button
        className="directory-find-trigger" type="button" ref={trigger}
        aria-controls="explorer-search" aria-expanded={open} aria-keyshortcuts="/ Control+k Meta+k Control+f Meta+f"
        title="查找此目录（Ctrl/⌘ + K、Ctrl/⌘ + F 或 /），也可从页面顶沿下拉" disabled={disabled}
        onClick={() => { if (active.current) search.current?.focus({ preventScroll: true }); else show() }}
      >查找…</button>
      {createPortal(createElement('liquid-glass-search', {
        'ref': search, 'id': 'explorer-search', 'class': 'directory-search-overlay',
        'placeholder': '查找文件或目录', 'hint': '',
        'aria-invalid': invalid || undefined
      }), document.body)}
    </>
  )
}
