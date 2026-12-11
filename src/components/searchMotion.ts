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
