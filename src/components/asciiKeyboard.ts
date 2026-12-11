type Edit = { value: string; start: number; end: number }

export const printableAscii = (text: string) => text.replace(/[^\x20-\x7e]/g, '')

// Keep the Windows IME context read-only while handling hardware keyboard edits in the visible field.
export const attachAsciiKeyboard = (input: HTMLInputElement) => {
  if (!navigator.platform.startsWith('Win') || !matchMedia('(any-pointer: fine)').matches) return
  input.readOnly = true
  const undo: Edit[] = []
  const redo: Edit[] = []
  const snapshot = (): Edit => ({
    value: input.value, start: input.selectionStart ?? 0, end: input.selectionEnd ?? 0
  })
  const notify = (inputType: string) => input.dispatchEvent(new InputEvent('input', { bubbles: true, inputType }))
  const replace = (text: string, type: string, start = input.selectionStart!, end = input.selectionEnd!) => {
    if (text === '' && start === end) return
    undo.push(snapshot())
    if (undo.length > 128) undo.shift()
    redo.length = 0
    input.setRangeText(text, start, end, 'end')
    notify(type)
  }
  const history = (from: Edit[], to: Edit[], type: string) => {
    const item = from.pop()
    if (!item) return
    to.push(snapshot())
    input.value = item.value
    input.setSelectionRange(item.start, item.end)
    notify(type)
  }
  const paste = (text: string) => {
    const clean = printableAscii(text)
    if (clean) replace(clean, 'insertFromPaste')
  }
  input.addEventListener('pointerdown', event => {
    input.readOnly = event.pointerType !== 'touch' && event.pointerType !== 'pen'
  })
  input.addEventListener('blur', () => { input.readOnly = true })
  input.addEventListener('paste', event => {
    if (!input.readOnly || !event.clipboardData) return
    event.preventDefault()
    paste(event.clipboardData.getData('text/plain'))
  })
  input.addEventListener('cut', event => {
    if (!input.readOnly || !event.clipboardData) return
    const { value, start, end } = snapshot()
    event.preventDefault()
    event.clipboardData.setData('text/plain', value.slice(start, end))
    replace('', 'deleteByCut')
  })
  input.addEventListener('keydown', event => {
    if (!input.readOnly || event.defaultPrevented || event.isComposing) return
    const key = event.key.toLowerCase()
    const modifier = (event.ctrlKey || event.metaKey) && !event.getModifierState('AltGraph')
    if (modifier && key === 'a') {
      event.preventDefault()
      input.select()
      return
    }
    if (modifier && ['z', 'y'].includes(key)) {
      event.preventDefault()
      if (key === 'y' || event.shiftKey) history(redo, undo, 'historyRedo')
      else history(undo, redo, 'historyUndo')
      return
    }
    if ((modifier && key === 'v') || (event.shiftKey && key === 'insert')) {
      // Read on the explicit shortcut and discard a stale asynchronous paste.
      if (!navigator.clipboard) return
      event.preventDefault()
      const before = snapshot()
      void navigator.clipboard.readText().then(text => {
        if (input.matches(':focus') && input.value === before.value &&
          input.selectionStart === before.start && input.selectionEnd === before.end) paste(text)
      }).catch(() => {
        // Preserve the active selection when the browser denies clipboard access.
      })
      return
    }
    if (modifier && key === 'x' && navigator.clipboard) {
      const { start, end, value } = snapshot()
      if (start === end) return
      event.preventDefault()
      void navigator.clipboard.writeText(value.slice(start, end)).then(() => {
        if (input.matches(':focus') && input.value === value &&
          input.selectionStart === start && input.selectionEnd === end) replace('', 'deleteByCut')
      }).catch(() => {
        // Leave the selected text intact when copying fails.
      })
      return
    }
    if (key === 'backspace' || key === 'delete') {
      event.preventDefault()
      const { value, start, end } = snapshot()
      if (start !== end) replace('', 'deleteContent')
      else if (key === 'backspace') {
        const size = modifier ? value.slice(0, start).match(/(?:\w+|[^\w\s]+)\s*$|\s+$/)?.[0].length : 1
        replace('', 'deleteContentBackward', Math.max(0, start - (size ?? 1)), start)
      } else {
        const size = modifier ? value.slice(end).match(/^\s*(?:\w+|[^\w\s]+)|^\s+/)?.[0].length : 1
        replace('', 'deleteContentForward', end, Math.min(value.length, end + (size ?? 1)))
      }
    } else if (!modifier && (!event.altKey || event.getModifierState('AltGraph')) && /^[\x20-\x7e]$/.test(event.key)) {
      event.preventDefault()
      replace(event.key, 'insertText')
    }
  })
}
