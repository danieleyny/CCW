/** A fountain pen lying on the desk. Its position is where the tip touches, in desk pixels. */
export interface Spot {
  x: number
  y: number
  /** Degrees. The barrel points this way from the tip. */
  angle: number
}

const ease = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)

export class Pen {
  private at: Spot = { x: 0, y: 0, angle: 0 }
  private frame = 0

  constructor(private el: HTMLElement) {}

  /** Puts the tip somewhere at once. `lift` runs from 0, touching the paper, to 1, in the air. */
  set(spot: Spot, lift = 0) {
    this.at = spot
    this.el.style.transform = `translate(${spot.x}px, ${spot.y}px) translateY(-50%) rotate(${spot.angle}deg) scale(${1 + lift * 0.07})`
    this.el.style.filter = `drop-shadow(${-4 - lift * 12}px ${10 + lift * 26}px ${6 + lift * 12}px rgba(0, 0, 0, ${0.5 - lift * 0.18}))`
  }

  private run(ms: number, draw: (t: number) => void) {
    cancelAnimationFrame(this.frame)
    return new Promise<void>((done) => {
      const begun = performance.now()
      const step = (now: number) => {
        const t = Math.min(1, Math.max(0, (now - begun) / ms))
        draw(t)
        if (t < 1) this.frame = requestAnimationFrame(step)
        else done()
      }
      this.frame = requestAnimationFrame(step)
    })
  }

  /** Lifts the pen and carries it over. */
  moveTo(to: Spot, ms: number) {
    const from = this.at
    return this.run(ms, (t) => {
      const e = ease(t)
      this.set({ x: from.x + (to.x - from.x) * e, y: from.y + (to.y - from.y) * e, angle: from.angle + (to.angle - from.angle) * e }, Math.sin(Math.PI * t))
    })
  }

  /** Draws a line, with the ink appearing under the tip. */
  trace(path: SVGPathElement, desk: HTMLElement, angle: number, ms: number) {
    const length = path.getTotalLength()
    const matrix = path.getScreenCTM()!
    const origin = desk.getBoundingClientRect()
    return this.run(ms, (t) => {
      const point = path.getPointAtLength(length * t).matrixTransform(matrix)
      path.style.strokeDashoffset = String(1 - t)
      this.set({ x: point.x - origin.left, y: point.y - origin.top, angle })
    })
  }

  stop() {
    cancelAnimationFrame(this.frame)
  }
}
