export const searchSpring = { om: 11, ze: 0.72 }

export class Spring {
  x: number
  v: number
  t: number
  om = searchSpring.om
  ze = searchSpring.ze
  constructor(v: number) {
    this.x = v
    this.v = 0
    this.t = v
  }
  set(om: number, ze: number) {
    this.om = om
    this.ze = ze
    return this
  }
  step(dt: number) {
    const restoring = this.om * this.om * (this.t - this.x)
    const damping = 2 * this.ze * this.om * this.v
    this.v += (restoring - damping) * dt
    this.x += this.v * dt
    return this.x
  }
}

// Spotlight recording: normalized width overshoots once, height moves in the
// opposite direction. A damped oscillator runs on elapsed seconds at any refresh rate.
export function spotlightMotion(dialog: HTMLDialogElement) {
  const reduced = matchMedia('(prefers-reduced-motion: reduce)')
  const decay = 12.83, frequency = 19.69
  let frame = 0, closing = false
  let width = 1, height = 1, opacity = 1
  function paint(x: number, y: number, alpha: number) {
    width = x
    height = y
    opacity = alpha
    dialog.style.transform = 'scale(' + x + ',' + y + ')'
    dialog.style.opacity = String(alpha)
  }
  function run(duration: number, draw: (t: number) => void, finish: () => void) {
    cancelAnimationFrame(frame)
    if (reduced.matches) { finish(); return }
    let start: number | undefined
    draw(0)
    const tick = (now: number) => {
      start ??= now
      const elapsed = (now - start) / 1000
      if (elapsed >= duration || reduced.matches) { finish(); return }
      draw(elapsed)
      frame = requestAnimationFrame(tick)
    }
    frame = requestAnimationFrame(tick)
  }
  run(.48, t => {
    const spring = Math.exp(-decay * t) *
      (Math.cos(frequency * t) + decay / frequency * Math.sin(frequency * t))
    paint(1 + .094 * spring, 1 - .047 * spring, 1 - Math.pow(1 - Math.min(t / .11, 1), 1.6))
  }, () => {
    width = height = opacity = 1
    dialog.style.removeProperty('transform')
    dialog.style.removeProperty('opacity')
  })
  return {
    close(finish: () => void) {
      if (closing) return
      closing = true
      const x = width, y = height, alpha = opacity
      const duration = .113
      run(duration, t => {
        const progress = t / duration
        const fade = progress * progress * (3 - 2 * progress)
        paint(x + .015 * fade, y, alpha * (1 - fade))
        dialog.style.filter = 'blur(' + 28 * fade + 'px)'
      }, finish)
    },
    destroy() { cancelAnimationFrame(frame) }
  }
}
