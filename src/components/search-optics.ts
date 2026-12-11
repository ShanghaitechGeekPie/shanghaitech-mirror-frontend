import { getSvgPath } from 'liquid-glass-surfaces'

const CORNER_STEPS = 18

// Slidev uses the same 18 samples per Bézier for its edge field. Once the
// capsule is twice as wide as it is high, Kyant only extends the straight span.
export function sampleCorner(ratio: number) {
  const width = ratio * 2
  const path = getSvgPath({ width, height: 2, cornerRadius: 1 })
  const corner = path.split(' L ', 1)[0].match(/-?[\d.]+(?:e[+-]?\d+)?/gi)!.map(Number)
  const points = new Float32Array((3 * CORNER_STEPS + 1) * 2)
  for (let i = 0; i < points.length / 2; i++) {
    const curve = Math.min(2, Math.floor(i / CORNER_STEPS))
    const t = i / CORNER_STEPS - curve
    const m = 1 - t
    const offset = curve * 6
    for (let axis = 0; axis < 2; axis++) {
      const p = offset + axis
      const coordinate = m ** 3 * corner[p] + 3 * m * m * t * corner[p + 2]
        + 3 * m * t * t * corner[p + 4] + t ** 3 * corner[p + 6]
      points[i * 2 + axis] = axis === 0 ? coordinate - ratio : 1 - coordinate
    }
  }
  return points
}

export function capsulePath(width: number, height: number) {
  return getSvgPath({ width, height, cornerRadius: Math.min(width, height) / 2 })
}
