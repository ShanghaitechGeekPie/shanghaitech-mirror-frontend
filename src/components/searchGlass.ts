/* Search material from aaaa-zhen/glsl-playground, metaball-search.html, 40b3dab (MIT).
   Mirror adapter: fixed viewport placement, live backdrop and accessible trigger.
   See public/licenses for third-party notices. */
/* eslint-disable */

// Upstream search material with the shared Kyant capsule geometry.
import { Spring, searchSpring } from './searchMotion'
import { SearchField } from './searchField'
import FRAG from './search-glass.frag?raw'
import { createGlassCapsule } from 'liquid-glass-surfaces/glass/ios27'
import { sampleCorner, capsulePath } from './search-optics'

const VERT = `#version 300 es
void main(){ vec2 v = vec2((gl_VertexID<<1)&2, gl_VertexID&2);
  gl_Position = vec4(v*2.0-1.0, 0.0, 1.0); }`

// ---------- 渲染 + 手势 runner（独立 WebGL2 通道） ----------
const EDGE = 26 // 顶部黑边 (css px)
const R = 34 // 拖拽液滴半径
const DEFAULT_RESOLUTION = 1.5
const DEFAULT_REFRACTION = 24

// Pointer positions recovered from the Goose recording at 30 fps by inverting
// its drag spring. Positions are normalized to the original landing distance.
const RECORDED_PULL = [13, 71, 89, 155, 247, 237].map(y => (y - EDGE / 2) / 109)
const RECORDING_FPS = 30

type MBState = 'IDLE' | 'DRAG' | 'CAPSULE' | 'RETRACT'

/** 可调渲染参数（源例参数与浅色版阴影）。 */
export interface MBParams {
  k: number // 融合半径（液颈粗细）
  hl: number // 高光强度
  shadow: number // outer shadow opacity
  om: number // 弹簧频率 ω
  ze: number // 弹簧阻尼比 ζ
}

const DEFAULT_PARAMS: MBParams = { k: 64, hl: 1.5, shadow: 0.018, ...searchSpring }

class MetaballSearchRunner {
  private _canvas: HTMLCanvasElement
  private _gl: WebGL2RenderingContext | null = null
  private _prog: WebGLProgram | null = null
  private _U: Record<string, WebGLUniformLocation | null> = {}
  private _cornerRatio = 1

  private _dpr = 1
  private _maxRenderSize = [0, 0]
  private _w = 0
  private _h = 0
  private _raf = 0
  private _last = 0
  private _killed = false

  landing = { x: 0, y: 0, w: 0, h: 0 }
  private pullTime: number | null = null
  onStateChange: ((state: MBState) => void) | null = null
  state: MBState = 'IDLE'
  pointer = { x: 0, y: 0 }
  private _sp = {
    cx: new Spring(0),
    cy: new Spring(0),
    bx: new Spring(0),
    by: new Spring(0),
    k: new Spring(64),
    dark: new Spring(1),
    cont: new Spring(0),
  }
  private _P: MBParams = { ...DEFAULT_PARAMS }

  onCapsuleChange: ((active: boolean, rect: { x: number; y: number; w: number; h: number }, surface: number) => void) | null = null

  constructor(canvas: HTMLCanvasElement) {
    this._canvas = canvas
    try {
      this._gl = canvas.getContext('webgl2', { antialias: false, preserveDrawingBuffer: true }) as WebGL2RenderingContext | null
    } catch {
      this._gl = null
    }
    if (!this._gl) {
      console.warn('[liquid-glass-search] WebGL2 not available')
      return
    }
    const gl = this._gl
    const maxBuffer = gl.getParameter(gl.MAX_RENDERBUFFER_SIZE)
    const [maxWidth, maxHeight] = gl.getParameter(gl.MAX_VIEWPORT_DIMS) as Int32Array
    this._maxRenderSize = [Math.min(maxWidth, maxBuffer), Math.min(maxHeight, maxBuffer)]
    this._compile()
  }

  resize(w: number, h: number, density: number, fieldHeight: number) {
    this._w = w
    this._h = h
    this._place(fieldHeight)
    const gl = this._gl
    if (!gl || !w || !h) return
    this._dpr = Math.min(density, this._maxRenderSize[0] / w, this._maxRenderSize[1] / h)
    const bw = Math.max(1, Math.round(w * this._dpr))
    const bh = Math.max(1, Math.round(h * this._dpr))
    if (this._canvas.width !== bw) this._canvas.width = bw
    if (this._canvas.height !== bh) this._canvas.height = bh
    gl.viewport(0, 0, bw, bh)
  }

  private _compile() {
    const gl = this._gl
    if (!gl) return
    const vs = this._shader(gl.VERTEX_SHADER, VERT)
    const fs = this._shader(gl.FRAGMENT_SHADER, FRAG)
    if (!vs || !fs) return
    const prog = gl.createProgram()!
    gl.attachShader(prog, vs)
    gl.attachShader(prog, fs)
    gl.linkProgram(prog)
    gl.deleteShader(vs)
    gl.deleteShader(fs)
    if (!gl.getProgramParameter(prog, gl.LINK_STATUS)) {
      console.warn('[liquid-glass-search] link failed:', gl.getProgramInfoLog(prog))
      gl.deleteProgram(prog)
      return
    }
    this._prog = prog
    gl.useProgram(prog)
    const names = ['uRes', 'uBlob', 'uEdge', 'uK', 'uHlAmt', 'uDpr', 'uDark', 'uShadow', 'uValid', 'uSurface', 'uCornerRatio', 'uCorner[0]']
    this._U = {}
    for (const n of names) this._U[n] = gl.getUniformLocation(prog, n)
  }

  private _shader(type: number, src: string): WebGLShader | null {
    const gl = this._gl!
    const s = gl.createShader(type)
    if (!s) return null
    gl.shaderSource(s, src)
    gl.compileShader(s)
    if (!gl.getShaderParameter(s, gl.COMPILE_STATUS)) {
      console.warn('[liquid-glass-search] compile error:', gl.getShaderInfoLog(s))
      gl.deleteShader(s)
      return null
    }
    return s
  }

  get available() { return Boolean(this._prog) && !this._gl?.isContextLost() }

  snap() {
    for (const spring of Object.values(this._sp)) { spring.x = spring.t; spring.v = 0 }
    if (this.state === 'CAPSULE') {
      const r = this.landing
      this.onCapsuleChange?.(true, { x: r.x - r.w / 2, y: r.y - r.h / 2, w: r.w, h: r.h }, 1)
    } else if (this.state === 'RETRACT') {
      this.state = 'IDLE'
    }
    this.onStateChange?.(this.state)
    this.start()
  }

  // A button supplies the same drag target and release as a finger. The original
  // runner below advances every spring and computes the entire shape.
  openFromTop(instant: boolean) {
    const { x, y } = this.landing
    const reversing = this.state === 'RETRACT'
    if (reversing) this.state = 'DRAG'
    else this.onDown(x, EDGE / 2)
    if (instant || reversing) {
      this.onMove(x, y)
      this.onUp()
      if (instant) this.snap()
    } else this.pullTime = 0
    this.start()
  }

  // ---- 手势（独立通道，不走主组件元素手势系统） ----
  onDown(x: number, y: number) {
    if (this.state === 'CAPSULE') {
      // 点胶囊区域（搜索框）内不收回，点外面才收回
      const c = this.landing
      const inCapsule = Math.abs(x - c.x) <= c.w / 2 + 8 && Math.abs(y - c.y) <= c.h / 2 + 8
      if (!inCapsule) this.retract()
      return
    }
    this.state = 'DRAG'
    this.pointer = { x, y }
    const sp = this._sp
    sp.cx.x = x
    sp.cx.v = 0
    sp.cy.x = EDGE * 0.5
    sp.cy.v = 0 // 从黑边里渗出来
    sp.bx.x = sp.by.x = 2
    sp.cx.set(18, 0.95)
    sp.cy.set(18, 0.95) // 跟手要紧
    sp.bx.set(this._P.om, this._P.ze)
    sp.by.set(this._P.om, this._P.ze)
    sp.dark.t = 1
    sp.cont.t = 0
    sp.k.t = this._P.k
  }
  onMove(x: number, y: number) {
    if (this.state !== 'DRAG') return
    this.pointer = { x, y }
  }
  onUp() {
    if (this.state !== 'DRAG') return
    if (this.pointer.y > this.releaseLine) {
      // 拉够了 → 凝聚胶囊
      this.state = 'CAPSULE'
      const sp = this._sp
      for (const s of [sp.cx, sp.cy, sp.bx, sp.by]) s.set(this._P.om, this._P.ze)
      this._placeCapsule()
      sp.dark.t = 0 // 材质变浅 + 与边缘脱开
      sp.cont.t = 1
      sp.k.t = 10
    } else {
      this.retract()
    }
  }

  get releaseLine() {
    return Math.min(this._h * 0.32, this.landing.y * 0.82)
  }

  private _place(h: number) {
    const compact = this._w < 600
    const top = compact ? 104 : 144
    const y = Math.max(EDGE + h / 2 + 8, Math.min(EDGE + top + h / 2, this._h - h / 2 - 8))
    this.landing = { x: this._w / 2, y, w: Math.max(1, Math.min(520, this._w - 32)), h }
    if (this.capsuleActive) this._placeCapsule()
  }

  private _placeCapsule() {
    const { x, y, w, h } = this.landing
    this._sp.cx.t = x
    this._sp.cy.t = y
    this._sp.bx.t = w / 2
    this._sp.by.t = h / 2
  }

  retract() {
    if (this.state === 'RETRACT') return
    this.pullTime = null
    this.state = 'RETRACT'
    this.start()
    const sp = this._sp
    for (const s of [sp.cx, sp.cy, sp.bx, sp.by]) s.set(this._P.om, this._P.ze)
    sp.cy.t = EDGE * 0.3
    sp.bx.t = sp.by.t = 1
    sp.dark.t = 1
    sp.cont.t = 0
    sp.k.t = this._P.k
    this.onStateChange?.(this.state)
  }

  get capsuleActive(): boolean {
    return this.state === 'CAPSULE'
  }

  /** 调整渲染/弹簧参数（对应原 demo 调参面板）。 */
  setParams(patch: Partial<MBParams>) {
    for (const key of Object.keys(patch) as (keyof MBParams)[]) {
      const v = patch[key]
      if (typeof v === 'number' && isFinite(v)) this._P[key] = v
    }
    // 融合半径在非胶囊态同步到弹簧目标（原 demo bind('K') 逻辑）
    if (patch.k != null && this.state !== 'CAPSULE') this._sp.k.t = patch.k
  }

  start() {
    if (this._raf || !this.available) return
    this._last = performance.now()
    const frame = (now: number) => {
      if (this._killed) return
      const resting = this._tick(now)
      this.onStateChange?.(this.state)
      this._raf = this.state === 'IDLE' || resting ? 0 : requestAnimationFrame(frame)
    }
    this._raf = requestAnimationFrame(frame)
  }

  stop() {
    if (this._raf) {
      cancelAnimationFrame(this._raf)
      this._raf = 0
    }
  }

  kill() {
    this._killed = true
    this.stop()
    const gl = this._gl
    if (gl) {
      if (this._prog) {
        gl.deleteProgram(this._prog)
        this._prog = null
      }
    }
  }

  private _tick(now: number) {
    const gl = this._gl
    const prog = this._prog
    const cv = this._canvas
    if (!gl || !prog) return

    const elapsed = Math.max(0, (now - this._last) / 1000)
    const dt = Math.min(elapsed, 1 / 30)
    this._last = now
    // Recover a recorded pull after a throttled or blocked animation frame.
    if (this.pullTime !== null && elapsed > RECORDED_PULL.length / RECORDING_FPS) {
      this.pullTime = null
      this.onMove(this.landing.x, this.landing.y)
      this.onUp()
      this.snap()
    }
    const sp = this._sp
    const P = this._P

    if (this.pullTime !== null) {
      this.pullTime += dt
      const frame = Math.min(this.pullTime * RECORDING_FPS, RECORDED_PULL.length - 1)
      const lower = Math.floor(frame)
      const progress = RECORDED_PULL[lower] +
        (RECORDED_PULL[Math.ceil(frame)] - RECORDED_PULL[lower]) * (frame - lower)
      this.onMove(this.pointer.x, EDGE / 2 + (this.landing.y - EDGE / 2) * progress)
    }
    if (this.state === 'DRAG') {
      sp.cx.t = this.pointer.x
      sp.cy.t = Math.max(this.pointer.y, EDGE * 0.5)
      // 速度拉伸:液滴朝运动方向微微变长
      sp.bx.t = R + Math.min(26, Math.abs(sp.cx.v) * 0.045)
      sp.by.t = R + Math.min(26, Math.abs(sp.cy.v) * 0.045)
    }
    for (const key in sp) sp[key as keyof typeof sp].step(dt)
    if (this.pullTime !== null && this.pullTime * RECORDING_FPS >= RECORDED_PULL.length - 1) {
      this.pullTime = null
      this.onUp()
    }
    if (this.state === 'RETRACT' && sp.by.x < 2.5 && sp.cy.x + sp.by.x < EDGE) this.state = 'IDLE'

    const resting = this.state === 'CAPSULE' && Object.values(sp).every(s =>
      Math.abs(s.v) < 0.02 && Math.abs(s.x - s.t) < 0.02)
    if (resting) {
      // Commit the final geometry once so the stationary lens has exactly unit scale.
      for (const spring of Object.values(sp)) { spring.x = spring.t; spring.v = 0 }
    }
    const dpr = this._dpr
    gl.useProgram(prog)
    gl.uniform2f(this._U.uRes, cv.width, cv.height)
    const halfWidth = Math.max(sp.bx.x, 0.5)
    const halfHeight = Math.max(sp.by.x, 0.5)
    const ratio = Math.min(2, Math.max(halfWidth, halfHeight) / Math.min(halfWidth, halfHeight))
    if (ratio > 1 && ratio !== this._cornerRatio) {
      gl.uniform2fv(this._U['uCorner[0]'], sampleCorner(ratio))
      this._cornerRatio = ratio
    }
    gl.uniform1f(this._U.uCornerRatio, ratio)
    gl.uniform4f(this._U.uBlob, sp.cx.x * dpr, sp.cy.x * dpr, halfWidth * dpr, halfHeight * dpr)
    gl.uniform1f(this._U.uEdge, EDGE * dpr)
    gl.uniform1f(this._U.uK, sp.k.x * dpr)
    gl.uniform1f(this._U.uHlAmt, P.hl)
    gl.uniform1f(this._U.uDpr, dpr)
    gl.uniform1f(this._U.uDark, Math.max(0, Math.min(1, sp.dark.x)))
    gl.uniform1f(this._U.uShadow, P.shadow)
    gl.uniform1f(this._U.uValid, this.state === 'IDLE' ? 0 : 1)
    const surface = Math.max(0, Math.min(1, sp.cont.x))
    gl.uniform1f(this._U.uSurface, surface)
    // The viewport outside the drop is the live DOM. Shade only its bounding region.
    gl.disable(gl.SCISSOR_TEST)
    gl.clearColor(0, 0, 0, 0)
    gl.clear(gl.COLOR_BUFFER_BIT)
    const bottom = Math.ceil((sp.cy.x + Math.max(sp.by.x, 1) + 95) * dpr)
    const edge = Math.ceil(EDGE * dpr)
    const above = Math.max(edge, Math.floor((sp.cy.x - Math.max(sp.by.x, 1) - 95) * dpr))
    gl.enable(gl.SCISSOR_TEST)
    gl.scissor(Math.floor((sp.cx.x - Math.max(sp.bx.x, 1) - 95) * dpr), cv.height - bottom,
      Math.ceil((2 * Math.max(sp.bx.x, 1) + 192) * dpr), Math.max(0, bottom - above))
    if (this.state !== 'IDLE' && surface < 1) gl.drawArrays(gl.TRIANGLES, 0, 3)
    gl.disable(gl.SCISSOR_TEST)

    if (this.state === 'CAPSULE' || this.state === 'RETRACT') {
      const r = { x: sp.cx.x - sp.bx.x, y: sp.cy.x - sp.by.x, w: sp.bx.x * 2, h: sp.by.x * 2 }
      this.onCapsuleChange?.(this.state === 'CAPSULE', r, surface)
    }
    return resting
  }
}

// ---------- 组件 ----------
export class LiquidGlassSearch extends HTMLElement {
  private _canvas!: HTMLCanvasElement
  private _hint!: HTMLElement
  private _surface!: HTMLElement
  private _searchEl!: HTMLElement
  private _field: SearchField
  private _runner: MetaballSearchRunner | null = null
  private _ro: ResizeObserver | null = null
  private _dprQuery: MediaQueryList | null = null
  private _disposed = false
  private _capsuleWas = false
  private _capsule: ReturnType<typeof createGlassCapsule> | null = null
  private _clipWidth = 0
  private _clipHeight = 0

  constructor() {
    super()
    const shadow = this.attachShadow({ mode: 'open' })
    const style = document.createElement('style')
    style.textContent =
      ':host{display:block;overflow:hidden;background:transparent;--glass-tint-opacity:var(--glass-tint,.47);}' +
      '@media(prefers-reduced-motion:reduce){#search,#caret{transition:none!important}}' +
      'canvas{position:absolute;inset:0;display:block;width:100%;height:100%;pointer-events:none;}' +
      '#surface{position:absolute;left:0;top:0;pointer-events:none;opacity:0;transform-origin:0 0;}' +
      '#hint{position:absolute;left:50%;top:42%;transform:translate(-50%,-50%);' +
      'color:rgba(255,255,255,.5);font-size:14px;font-weight:600;pointer-events:none;' +
      'transition:opacity .4s;font-family:-apple-system,system-ui,sans-serif;text-shadow:0 1px 6px rgba(0,0,0,.4);}' +
      '#search{position:absolute;display:flex;align-items:center;opacity:0;pointer-events:none;' +
      'overflow:hidden;box-sizing:border-box;color:#111114;}'
    this._canvas = document.createElement('canvas')
    this._hint = document.createElement('div')
    this._hint.id = 'hint'
    this._surface = document.createElement('div')
    this._surface.id = 'surface'
    this._field = new SearchField('查找文件或目录')
    this._searchEl = this._field.element
    this._searchEl.id = 'search'
    this._searchEl.inert = true
    shadow.appendChild(style)
    shadow.appendChild(this._surface)
    shadow.appendChild(this._canvas)
    shadow.appendChild(this._hint)
    shadow.appendChild(this._searchEl)
  }

  static get observedAttributes() {
    return ['refraction', 'resolution', 'placeholder', 'hint']
  }

  connectedCallback() {
    if (this._runner) return
    const runner = new MetaballSearchRunner(this._canvas)
    this._disposed = false
    this._runner = runner
    this._capsule = createGlassCapsule(this._surface, { refractionAmount: this.refractionAmount })
    this.dataset.phase = 'IDLE'
    this.style.setProperty('--directory-edge', EDGE + 'px')
    runner.onStateChange = state => {
      if (this.dataset.phase === state) return
      this.dataset.phase = state
      if (state === 'RETRACT' || state === 'IDLE') {
        this._searchEl.inert = true
        this._searchEl.style.pointerEvents = 'none'
        this._capsuleWas = false
        if (state === 'RETRACT') this.dispatchEvent(new CustomEvent('lg-search-close', { bubbles: true }))
        if (state === 'IDLE') {
          this._searchEl.style.opacity = '0'
          this._surface.style.opacity = '0'
        }
        this._field.syncCaret()
      }
    }
    const ph = this.getAttribute('placeholder')
    if (ph != null) this._field.placeholder = ph
    else this._field.placeholder = 'Search or Ask'
    const hint = this.getAttribute('hint')
    this._hint.textContent = hint != null ? hint : '从顶部黑边往下拖拽'

    runner.onCapsuleChange = (active, rect, surface) => {
      const field = this._searchEl.style
      field.left = rect.x + 'px'
      field.top = rect.y + 'px'
      field.width = Math.max(0, rect.w) + 'px'
      field.height = Math.max(0, rect.h) + 'px'
      // Keep the nested backdrop filter outside intermediate opacity groups.
      // The WebGL drop crossfades over the live capsule as the spring settles.
      this._surface.style.opacity = surface > 0 ? '1' : '0'
      const { w, h } = runner.landing
      if (w > 0 && h > 0) {
        this._surface.style.transform = 'translate(' + rect.x + 'px,' + rect.y + 'px) scale(' +
          Math.max(0, rect.w / w) + ',' + Math.max(0, rect.h / h) + ')'
      }
      if (rect.w > 0 && rect.h > 0 && (rect.w !== this._clipWidth || rect.h !== this._clipHeight)) {
        const path = capsulePath(rect.w, rect.h)
        this._searchEl.style.clipPath = 'path("' + path + '")'
        this._clipWidth = rect.w
        this._clipHeight = rect.h
      }
      const visibility = Math.max(0, Math.min(1, (rect.w - 2 * rect.h) / this._runner!.landing.w * 1.6, rect.h / 20))
      this._searchEl.style.opacity = String(visibility)
      if (active && !this._capsuleWas) {
        this._capsuleWas = true
        this._searchEl.inert = false
        this._searchEl.style.pointerEvents = 'auto'
        this.focus({ preventScroll: true })
      }
    }

    window.addEventListener('keydown', this._onWinKey)

    const ro = new ResizeObserver(() => this._resize())
    ro.observe(this)
    this._ro = ro
    this._onDprChange()
  }

  disconnectedCallback() {
    this._disposed = true
    this._capsule?.destroy()
    this._capsule = null
    this._field.disconnect()
    if (this._ro) this._ro.disconnect()
    this._dprQuery?.removeEventListener('change', this._onDprChange)
    this._dprQuery = null
    window.removeEventListener('keydown', this._onWinKey)
    if (this._runner) {
      this._runner.kill()
      this._runner = null
    }
  }

  attributeChangedCallback(name: string, _old: string | null, val: string | null) {
    if (!this._runner) return
    if (name === 'refraction') {
      this._capsule?.setRefractionAmount(this.refractionAmount)
    } else if (name === 'resolution') {
      this._resize()
    } else if (name === 'placeholder') {
      this._field.placeholder = val != null ? val : 'Search or Ask'
    } else if (name === 'hint') {
      this._hint.textContent = val != null ? val : '从顶部黑边往下拖拽'
      this._hint.style.opacity = val === '' ? '0' : ''
    }
  }

  private get refractionAmount() {
    const attr = this.getAttribute('refraction')
    const amount = attr === null ? DEFAULT_REFRACTION : Number(attr)
    return Number.isFinite(amount) ? Math.max(0, amount) : DEFAULT_REFRACTION
  }

  private _onDprChange = () => {
    this._dprQuery?.removeEventListener('change', this._onDprChange)
    this._dprQuery = matchMedia('(resolution: ' + window.devicePixelRatio + 'dppx)')
    this._dprQuery.addEventListener('change', this._onDprChange)
    this._resize()
  }

  private _resize() {
    const runner = this._runner
    const { width, height } = this.getBoundingClientRect()
    if (!runner || !width || !height) return
    const value = Number(this.getAttribute('resolution'))
    const resolution = Number.isFinite(value) && value > 0 ? value : DEFAULT_RESOLUTION
    const fieldHeight = parseFloat(getComputedStyle(this).getPropertyValue('--search-height'))
    runner.resize(width, height, (window.devicePixelRatio || 1) * resolution, fieldHeight)
    // Resize the material once per layout. Spring frames only transform it.
    this._surface.style.width = runner.landing.w + 'px'
    this._surface.style.height = runner.landing.h + 'px'
    if (runner.capsuleActive && !runner.available) runner.snap()
    else if (runner.state !== 'IDLE') runner.start()
  }


  private get instant() {
    return !this._runner?.available || matchMedia('(prefers-reduced-motion: reduce)').matches
  }

  setInvalid(invalid: boolean) { this._field.setInvalid(invalid) }
  focus(options?: FocusOptions) {
    this._field.focus(options)
  }

  openFromTop() {
    this._resize()
    this.dataset.fallback = String(!this._runner?.available)
    this.dataset.phase = 'DRAG'
    this._searchEl.inert = false
    this.focus({ preventScroll: true })
    this._runner?.openFromTop(this.instant)
  }

  beginPull(x: number, y: number) {
    this._resize()
    this.dataset.phase = 'DRAG'
    this.dataset.fallback = String(!this._runner?.available)
    if (this._runner) this._runner.onDown(x, y + EDGE)
    this._runner?.start()
  }

  movePull(x: number, y: number) { this._runner?.onMove(x, y + EDGE) }
  endPull() {
    this._runner?.onUp()
    if (this._runner?.capsuleActive) {
      this._searchEl.inert = false
      this.focus({ preventScroll: true })
    }
    if (this.instant) this._runner?.snap()
    return this._runner?.capsuleActive ?? false
  }

  closeSearch() {
    if (!this._runner || this._runner.state === 'IDLE') return
    this._runner.retract()
    if (this.instant) this._runner.snap()
  }

  private _onWinKey = (e: KeyboardEvent) => {
    if (!e.defaultPrevented && !e.isComposing && e.key === 'Escape' && this._runner?.capsuleActive) this.closeSearch()
  }
  /** 调整渲染/弹簧参数：`el.setParams({ k: 80, om: 14 })`，只传想改的项。 */
  setParams(patch: Partial<MBParams>) {
    this._runner?.setParams(patch)
  }

  /** 读取当前搜索框文字。 */
  getValue(): string {
    return this._field.getValue()
  }

  /** 写入搜索框文字（并触发 lg-search 事件）。 */
  setValue(text: string) {
    this._field.setValue(text)
  }


}

if (!customElements.get('liquid-glass-search')) customElements.define('liquid-glass-search', LiquidGlassSearch)
