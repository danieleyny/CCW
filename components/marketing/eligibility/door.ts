/**
 * The vault door, drawn from pictures: the door itself, six bolts that slide
 * under their housings, a lamp for each, a wheel that turns, and a short film of
 * the whole door swinging open. It draws only while something moves.
 */
const ART = "/eligibility"
/** Every picture shares this frame; one unit of the 3D scene is this many pixels of it. */
const W = 1600
const H = 1467
const UNIT = W / 10.714
/** parts.webp: a row of bolts, housings, lit housings and lamplight, six of each. */
const ROW = {
  rod: { y: 0, size: 300, reach: 3.89 },
  housing: { y: 300, size: 300, reach: 3.0 },
  lit: { y: 600, size: 300, reach: 3.0 },
  light: { y: 900, size: 390, reach: 2.6 },
}
/** How far a bolt draws back, in scene units. */
const THROW = 0.62
const WHEEL = { size: 480, columns: 6, frames: 18, units: 4.4 }
const FILM = { width: 680, height: 623, columns: 6, frames: 30, ms: 1350 }
/** Bolts run clockwise from the upper right. */
const ANGLES = [0, 1, 2, 3, 4, 5].map((i) => Math.PI / 2 - (i * Math.PI) / 3 - Math.PI / 6)

export const BOLTS = 6

type Move = { from: number; to: number; start: number; ms: number; ease: (t: number) => number }
const inOut = (t: number) => (t < 0.5 ? 4 * t ** 3 : 1 - (-2 * t + 2) ** 3 / 2)
const out = (t: number) => 1 - (1 - t) ** 3
const heavy = (t: number) => (t < 0.18 ? -0.35 * t : inOut((t - 0.18) / 0.82) * 1.063 - 0.063)

class Value {
  private move: Move | null = null
  constructor(public now = 0) {}
  get target() {
    return this.move?.to ?? this.now
  }
  go(to: number, ms: number, ease = inOut, delay = 0) {
    if (to === this.target) return
    this.move = ms ? { from: this.now, to, start: performance.now() + delay, ms, ease } : null
    if (!ms) this.now = to
  }
  /** Returns true while it is still moving. */
  tick(time: number) {
    if (!this.move) return false
    const { from, to, start, ms, ease } = this.move
    const t = Math.min(1, Math.max(0, (time - start) / ms))
    this.now = from + (to - from) * ease(t)
    if (t === 1) {
      this.now = to
      this.move = null
    }
    return this.move !== null
  }
}

export class Door {
  private ctx: CanvasRenderingContext2D
  private art: Partial<Record<"door" | "parts" | "wheel" | "film", HTMLImageElement>> = {}
  private bolts = ANGLES.map(() => new Value())
  private lamps = ANGLES.map(() => new Value())
  private wheel = new Value()
  private film = new Value(-1)
  private jolt = 0
  private raf = 0
  private sizing = 0
  private size: ResizeObserver
  private gone = false
  private filmReady: Promise<void> | null = null

  constructor(
    private canvas: HTMLCanvasElement,
    /** Called with a spot on the canvas, 0 to 1 each way, when a bolt lands. */
    private onLand: (x: number, y: number) => void
  ) {
    this.ctx = canvas.getContext("2d")!
    this.size = new ResizeObserver(() => {
      // Let a size change finish before redrawing at the new sharpness.
      clearTimeout(this.sizing)
      this.sizing = window.setTimeout(() => this.fit(), 140)
    })
    this.size.observe(canvas)
  }

  /** The still pictures. Until they arrive the page shows a picture of the shut door. */
  async load() {
    await Promise.all([this.fetch("door"), this.fetch("parts"), this.fetch("wheel")])
    this.fit()
  }

  /** The film is only needed at the end, so it is fetched once someone starts answering. */
  preload() {
    this.filmReady ??= this.fetch("film")
    this.filmReady.catch(() => {})
    return this.filmReady
  }

  private async fetch(name: "door" | "parts" | "wheel" | "film") {
    const img = new Image()
    img.src = `${ART}/${name}.webp`
    await img.decode()
    this.art[name] = img
  }

  /** Draws back the first `count` bolts and leaves the rest shut. */
  set(count: number, still = false) {
    const changed = count !== this.bolts.filter((bolt) => bolt.target === 1).length
    this.bolts.forEach((bolt, i) => {
      const to = i < count ? 1 : 0
      const moving = bolt.target !== to
      bolt.go(to, still ? 0 : 560, heavy)
      this.lamps[i].go(to, still ? 0 : 320, out, to ? 330 : 0)
      if (moving && to && !still) window.setTimeout(() => this.land(i), 470)
    })
    if (changed) this.wheel.go(this.wheel.target + 144, still ? 0 : 950, out)
    this.wake()
  }

  /** Spins the wheel and swings the door. Resolves when the doorway is clear. */
  async open() {
    this.wheel.go(this.wheel.target + 288, 1000, inOut)
    this.wake()
    const slow = new Promise<never>((_, fail) => window.setTimeout(fail, 3500))
    await Promise.all([Promise.race([this.preload(), slow]), new Promise((done) => window.setTimeout(done, 860))])
    if (this.gone) return
    this.film.now = 0
    this.film.go(FILM.frames - 1, FILM.ms, (t) => t)
    this.wake()
    await new Promise((done) => window.setTimeout(done, FILM.ms * 0.7))
  }

  shut() {
    this.film = new Value(-1)
    this.wake()
  }

  private land(i: number) {
    if (this.gone) return
    this.jolt = 1
    const reach = 3.7 * UNIT
    this.onLand((W / 2 + Math.cos(ANGLES[i]) * reach) / W, (H / 2 - Math.sin(ANGLES[i]) * reach) / H)
    this.wake()
  }

  private fit() {
    const box = this.canvas.getBoundingClientRect()
    if (!box.width) return
    const width = Math.min(W, Math.round(box.width * Math.min(devicePixelRatio, 3)))
    if (this.canvas.width !== width) {
      this.canvas.width = width
      this.canvas.height = Math.round((width * H) / W)
    }
    this.wake()
  }

  private wake() {
    if (!this.raf && !this.gone) this.raf = requestAnimationFrame(this.tick)
  }

  private tick = (time: number) => {
    this.raf = 0
    // Tick every one of them; `some` would stop at the first that moves.
    const moving = [...this.bolts, ...this.lamps, this.wheel, this.film].map((value) => value.tick(time)).includes(true)
    this.jolt = this.jolt > 0.02 ? this.jolt * 0.84 : 0
    this.draw(time)
    if (moving || this.jolt) this.wake()
  }

  private draw(time: number) {
    const { ctx, art } = this
    if (!art.door || !art.parts || !art.wheel) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    const scale = this.canvas.width / W
    ctx.setTransform(scale, 0, 0, scale, Math.sin(time / 9) * this.jolt * 3 * scale, Math.cos(time / 7) * this.jolt * 2 * scale)
    this.canvas.dataset.ready = ""

    if (this.film.now >= 0 && art.film) {
      const at = Math.floor(this.film.now)
      // One pixel in from each side, or the next picture on the sheet shows as a hairline.
      const inset = W / FILM.width
      ctx.drawImage(art.film, (at % FILM.columns) * FILM.width + 1, Math.floor(at / FILM.columns) * FILM.height + 1, FILM.width - 2, FILM.height - 2, inset, inset, W - inset * 2, H - inset * 2)
      return
    }

    ctx.drawImage(art.door, 0, 0, W, H)
    this.bolts.forEach((_, i) => this.part("light", i, 0, this.lamps[i].now))
    this.bolts.forEach((bolt, i) => this.part("rod", i, -THROW * bolt.now))
    this.bolts.forEach((_, i) => {
      this.part("housing", i)
      this.part("lit", i, 0, this.lamps[i].now)
    })
    const frame = Math.floor((this.wheel.now % 72) / (72 / WHEEL.frames))
    const side = WHEEL.units * UNIT
    ctx.drawImage(art.wheel, (frame % WHEEL.columns) * WHEEL.size, Math.floor(frame / WHEEL.columns) * WHEEL.size, WHEEL.size, WHEEL.size, (W - side) / 2, (H - side) / 2, side, side)
  }

  private part(name: keyof typeof ROW, i: number, slide = 0, alpha = 1) {
    if (alpha <= 0) return
    const { y, size, reach } = ROW[name]
    const at = (reach + slide) * UNIT
    this.ctx.globalAlpha = Math.min(1, alpha)
    this.ctx.drawImage(this.art.parts!, i * size, y, size, size, W / 2 + Math.cos(ANGLES[i]) * at - size / 2, H / 2 - Math.sin(ANGLES[i]) * at - size / 2, size, size)
    this.ctx.globalAlpha = 1
  }

  stop() {
    this.gone = true
    cancelAnimationFrame(this.raf)
    clearTimeout(this.sizing)
    this.size.disconnect()
  }
}
