import { attachAsciiKeyboard, printableAscii } from './asciiKeyboard'
import fieldStyles from './search-field.css?inline'

// Shared by the directory capsule and the two homepage panels.
export class SearchField {
  readonly element = document.createElement('div')
  private _input: HTMLInputElement
  private _caret: HTMLElement
  private _measure = document.createTextNode('')
  private _range = document.createRange()
  private _caretBlink: Animation | undefined
  private _caretPulse: Animation | undefined

  constructor(label: string) {
    const style = document.createElement('style')
    style.textContent = fieldStyles
    this.element.innerHTML = `
      <img draggable="false" src="/icons/sf-magnifyingglass.svg" alt="" aria-hidden="true">
      <div id="field">
        <input type="search" dir="ltr">
        <span id="plain" aria-hidden="true"></span><span id="caret" aria-hidden="true" hidden></span>
      </div>`
    this._caret = this.element.querySelector<HTMLElement>('#caret')!
    this._input = this.element.querySelector('input')!
    this.element.querySelector('#plain')!.append(this._measure)
    this._input.setAttribute('aria-label', label)
    this._input.placeholder = label
    // Request the URL input scope for file paths without imposing URL validation.
    this._input.inputMode = 'url'
    this._input.lang = 'en'
    this._input.pattern = '[ -~]*'
    attachAsciiKeyboard(this._input)
    this._input.enterKeyHint = 'search'
    this._input.autocapitalize = 'off'
    this._input.setAttribute('autocorrect', 'off')
    this._input.spellcheck = false
    this._input.setAttribute('autocomplete', 'off')
    this.element.prepend(style)
    this._input.addEventListener('beforeinput', this._beforeInput)
    this._input.addEventListener('input', this._onInput)
    this._input.addEventListener('compositionend', this._onInput)
    this._input.addEventListener('keydown', this._onKey)
    for (const event of ['focus', 'blur', 'selectionchange', 'select', 'scroll', 'keyup'])
      this._input.addEventListener(event, this.syncCaret)
    this.element.addEventListener('dragstart', event => event.preventDefault())
    this.element.addEventListener('pointerdown', event => {
      if (event.target === this._input || event.button !== 0) return
      event.preventDefault()
      this.focus({ preventScroll: true })
      this.placeCaret(event.clientX)
      this.syncCaret()
    })
    let press: { x: number; y: number } | undefined
    this._input.addEventListener('pointerdown', event => {
      press = event.button === 0 && event.pointerType === 'mouse' ? { x: event.clientX, y: event.clientY } : undefined
    })
    this._input.addEventListener('click', event => {
      const click = press && Math.hypot(event.clientX - press.x, event.clientY - press.y) < 4
      if (click && event.detail === 1 && !event.shiftKey)
        this.placeCaret(event.clientX)
      press = undefined
      this.syncCaret()
    })
    this._input.addEventListener('focus', () => {
      const style = getComputedStyle(this._input)
      void document.fonts.load(style.fontWeight + ' ' + style.fontSize + ' ' + style.fontFamily).then(this.syncCaret, this.syncCaret)
    })
  }

  set placeholder(value: string) { this._input.placeholder = value }
  setInvalid(value: boolean) { this._input.setAttribute('aria-invalid', String(value)) }
  focus(options?: FocusOptions) { this._input.focus(options); this.syncCaret() }
  getValue() { return this._input.value }
  setValue(text: string) { this._input.value = text; this._onInput(new Event('input')) }
  disconnect() {
    this._caretPulse?.cancel()
    this._caretBlink?.cancel()
    this._caretBlink = undefined
  }

  private placeCaret(clientX: number) {
    const input = this._input
    this._measure.data = input.value
    const scale = input.offsetWidth ? input.getBoundingClientRect().width / input.offsetWidth : 1
    const x = clientX + (input.scrollLeft * scale)
    let lo = 0
    let hi = input.value.length
    // Choose the nearer side of the clicked glyph.
    while (lo < hi) {
      const mid = (lo + hi) >>> 1
      this._range.setStart(this._measure, mid)
      this._range.setEnd(this._measure, mid + 1)
      const rect = this._range.getBoundingClientRect()
      if (x < (rect.left + rect.right) / 2) hi = mid
      else lo = mid + 1
    }
    input.setSelectionRange(lo, lo)
  }

  syncCaret = () => {
    const input = this._input
    if (this._measure.data !== input.value) this._measure.data = input.value
    const focused = input.matches(':focus')
    this._caret.hidden = !focused
    if (!focused) {
      this._caretBlink?.cancel()
      this._caretBlink = undefined
      return
    }
    const start = input.selectionStart ?? 0
    const end = input.selectionEnd ?? start
    this._range.setStart(this._measure, start)
    this._range.setEnd(this._measure, end)
    const bounds = this._range.getBoundingClientRect()
    const origin = this._measure.parentElement!.getBoundingClientRect()
    const scale = input.offsetWidth ? input.getBoundingClientRect().width / input.offsetWidth : 1
    const leftEdge = input.value ? (bounds.left - origin.left) / scale : 0
    const inset = parseFloat(getComputedStyle(input).paddingLeft)
    const selected = start !== end
    // Centre the stroke on an interior insertion boundary.
    let caretOffset = -1
    if (!input.value) caretOffset = 0
    else if (start === 0) caretOffset = -4
    else if (start === input.value.length) caretOffset = 2
    const left = (inset + leftEdge - input.scrollLeft + (selected ? 0 : caretOffset)) + 'px'
    this._caret.toggleAttribute('data-selection', selected)
    this._caret.style.width = selected ? (bounds.width / scale) + 'px' : ''
    if (selected) {
      this._caretPulse?.cancel()
      this._caret.style.translate = left
      this._caretBlink?.cancel()
      this._caretBlink = undefined
      return
    }
    if (!this._caretBlink) {
      this._caretBlink = this._caret.animate([
        { opacity: 1, offset: 0, easing: 'step-end' }, { opacity: 0, offset: .61 }, { opacity: 0 }
      ], { duration: 1120, iterations: Infinity })
    }
    if (this._caret.style.translate !== left) {
      this._caret.style.translate = left
      this._caretBlink.currentTime = 0
    }
  }

  private _beforeInput = (event: InputEvent) => {
    if (event.isComposing || !event.cancelable) return
    if (event.data && !/[ -~]/.test(event.data)) event.preventDefault()
  }

  private _onInput = (event: Event) => {
    // Read the committed composition before filtering or updating the directory.
    if (event instanceof InputEvent && event.isComposing) {
      this.syncCaret()
      return
    }
    const input = this._input
    if (/[^ -~]/.test(input.value)) {
      const start = printableAscii(input.value.slice(0, input.selectionStart ?? input.value.length)).length
      input.value = printableAscii(input.value)
      input.setSelectionRange(start, start)
    }
    this.syncCaret()
    if (event instanceof InputEvent) {
      this._caretPulse?.cancel()
      if (this._caretBlink) {
        this._caretBlink.currentTime = 0
        if (event.inputType.startsWith('insert') && !matchMedia('(prefers-reduced-motion: reduce)').matches) {
          this._caretPulse = this._caret.animate([
            { scale: '1.25 .78' }, { scale: '1 1.025', offset: .74 }, { scale: '1' }
          ], { duration: 155, easing: 'ease-out' })
        }
      }
    }
    this.element.dispatchEvent(new CustomEvent('lg-search', {
      detail: { text: input.value }, bubbles: true, composed: true
    }))
  }
  private _onKey = (e: KeyboardEvent) => {
    const input = this._input
    if (e.key === 'Enter' && !e.isComposing) {
      this.element.dispatchEvent(
        new CustomEvent('lg-search-submit', { detail: { text: input.value }, bubbles: true, composed: true })
      )
    }
  }
}
