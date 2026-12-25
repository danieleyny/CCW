/**
 * The vault door, drawn from pictures: the door itself, six bolts that slide
 * under their housings, a sixth of the door that lights up with each, a wheel that
 * turns, and a short film of the whole door swinging open. It draws only while something moves.
 */
const ART = "/eligibility"
/** Every picture shares this frame; one unit of the 3D scene is this many pixels of it. */
const W = 1600
const H = 1467
const UNIT = W / 10.714
/** parts.webp: a row of bolts, housings and lit housings, six of each. */
const ROW = {
  rod: { y: 0, size: 300, reach: 3.89 },
  housing: { y: 300, size: 300, reach: 3.0 },
  lit: { y: 600, size: 300, reach: 3.0 },
}
/** glow.webp: the same door with one lock and its sixth of the ring alight, for each lock. */
const GLOW = { size: 760, columns: 3, reach: 3.12 }
/** How far a bolt draws back, in scene units. */
const THROW = 0.62
const WHEEL = { size: 480, columns: 6, frames: 18, units: 4.4 }
const FILM = { width: 680, height: 623, columns: 6, frames: 30, ms: 1350 }
/** Bolts run clockwise from the upper right. */
const ANGLES = [0, 1, 2, 3, 4, 5].map((i) => Math.PI / 2 - (i * Math.PI) / 3 - Math.PI / 6)

export const BOLTS = 6

type Picture = "door" | "parts" | "glow" | "wheel" | "film"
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
  private art: Partial<Record<Picture, HTMLImageElement>> = {}
  private bolts = ANGLES.map(() => new Value())
  private lamps = ANGLES.map(() => new Value())
  /** The flare as a lock lights, and the streak it sends round the ring. */
  private flares = ANGLES.map(() => new Value())
  private streaks = ANGLES.map(() => new Value(1))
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
    await Promise.all([this.fetch("door"), this.fetch("parts"), this.fetch("glow"), this.fetch("wheel")])
    this.fit()
  }

  /** The film is only needed at the end, so it is fetched once someone starts answering. */
  preload() {
    this.filmReady ??= this.fetch("film")
    this.filmReady.catch(() => {})
    return this.filmReady
  }

  private async fetch(name: Picture) {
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
      this.lamps[i].go(to, still ? 0 : 420, out, to ? 200 : 0)
      if (moving && to && !still) {
        // Runs on its own clock, over the next question, so nobody waits for it.
        this.flares[i].now = 1
        this.flares[i].go(0, 1150, out, 260)
        this.streaks[i].now = 0
        this.streaks[i].go(1, 1250, out, 260)
      }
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
    const moving = [...this.bolts, ...this.lamps, ...this.flares, ...this.streaks, this.wheel, this.film].map((value) => value.tick(time)).includes(true)
    this.jolt = this.jolt > 0.02 ? this.jolt * 0.84 : 0
    this.draw(time)
    if (moving || this.jolt) this.wake()
  }

  private draw(time: number) {
    const { ctx, art } = this
    if (!art.door || !art.parts || !art.glow || !art.wheel) return
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    const scale = this.canvas.width / W
    ctx.setTransform(scale, 0, 0, scale, Math.sin(time / 9) * this.jolt * 3 * scale, Math.cos(time / 7) * this.jolt * 2 * scale)
    this.canvas.dataset.ready = ""

    if (this.film.now < 3 || !art.film) this.drawShut()
    if (this.film.now < 0 || !art.film) return
    // The film fades in over the still door before anything in it moves.
    ctx.globalAlpha = Math.min(1, this.film.now / 3)
    const at = Math.floor(this.film.now)
    // One pixel in from each side, or the next picture on the sheet shows as a hairline.
    const inset = W / FILM.width
    ctx.drawImage(art.film, (at % FILM.columns) * FILM.width + 1, Math.floor(at / FILM.columns) * FILM.height + 1, FILM.width - 2, FILM.height - 2, inset, inset, W - inset * 2, H - inset * 2)
    ctx.globalAlpha = 1
  }

  private drawShut() {
    const { ctx, art } = this
    ctx.drawImage(art.door!, 0, 0, W, H)
    this.lamps.forEach((lamp, i) => this.glow(i, lamp.now))
    this.bolts.forEach((bolt, i) => this.part("rod", i, -THROW * bolt.now))
    this.bolts.forEach((_, i) => {
      this.part("housing", i)
      this.part("lit", i, 0, this.lamps[i].now)
    })
    ctx.globalCompositeOperation = "lighter"
    this.flares.forEach((flare, i) => {
      // Before the lock catches there is nothing to flare.
      const heat = flare.now * this.lamps[i].now
      if (heat < 0.01) return
      this.glow(i, heat * 0.85)
      this.part("lit", i, 0, heat * 0.9)
      this.halo(i, heat)
    })
    this.streaks.forEach((streak, i) => this.streak(i, streak.now))
    ctx.globalCompositeOperation = "source-over"
    const frame = Math.floor((this.wheel.now % 72) / (72 / WHEEL.frames))
    const side = WHEEL.units * UNIT
    ctx.drawImage(art.wheel!, (frame % WHEEL.columns) * WHEEL.size, Math.floor(frame / WHEEL.columns) * WHEEL.size, WHEEL.size, WHEEL.size, (W - side) / 2, (H - side) / 2, side, side)
  }

  private glow(i: number, alpha: number) {
    if (alpha <= 0) return
    const { size, columns, reach } = GLOW
    this.ctx.globalAlpha = Math.min(1, alpha)
    this.ctx.drawImage(this.art.glow!, (i % columns) * size, Math.floor(i / columns) * size, size, size, W / 2 + Math.cos(ANGLES[i]) * reach * UNIT - size / 2, H / 2 - Math.sin(ANGLES[i]) * reach * UNIT - size / 2, size, size)
    this.ctx.globalAlpha = 1
  }

  /** Light in the air around a lock as it catches. */
  private halo(i: number, heat: number) {
    const x = W / 2 + Math.cos(ANGLES[i]) * 3.1 * UNIT
    const y = H / 2 - Math.sin(ANGLES[i]) * 3.1 * UNIT
    const radius = (1.2 + (1 - heat) * 1.5) * UNIT
    const light = this.ctx.createRadialGradient(x, y, 0, x, y, radius)
    light.addColorStop(0, `rgba(255, 190, 96, ${0.6 * heat})`)
    light.addColorStop(0.4, `rgba(255, 150, 50, ${0.22 * heat})`)
    light.addColorStop(1, "rgba(255, 140, 40, 0)")
    this.ctx.fillStyle = light
    this.ctx.fillRect(x - radius, y - radius, radius * 2, radius * 2)
  }

  /** A streak of light leaves the lock both ways and meets on the far side of the ring. */
  private streak(i: number, at: number) {
    if (at <= 0 || at >= 1) return
    const { ctx } = this
    const fade = Math.min(1, (1 - at) * 3)
    const tail = 14
    ctx.lineCap = "round"
    for (const way of [-1, 1]) {
      for (let k = 0; k < tail; k++) {
        const near = Math.max(0, at - (k / tail) * 0.16) * Math.PI
        const far = Math.max(0, at - ((k + 1) / tail) * 0.16) * Math.PI
        const strength = (1 - k / tail) ** 2 * fade
        ctx.strokeStyle = `rgba(255, ${225 - k * 6}, ${170 - k * 9}, ${strength})`
        ctx.lineWidth = (0.12 - (k / tail) * 0.07) * UNIT
        ctx.beginPath()
        ctx.arc(W / 2, H / 2, 3.67 * UNIT, -ANGLES[i] + way * far, -ANGLES[i] + way * near, way < 0)
        ctx.stroke()
      }
      const x = W / 2 + Math.cos(-ANGLES[i] + way * at * Math.PI) * 3.67 * UNIT
      const y = H / 2 + Math.sin(-ANGLES[i] + way * at * Math.PI) * 3.67 * UNIT
      const head = ctx.createRadialGradient(x, y, 0, x, y, 0.55 * UNIT)
      head.addColorStop(0, `rgba(255, 236, 190, ${0.9 * fade})`)
      head.addColorStop(0.3, `rgba(255, 180, 80, ${0.35 * fade})`)
      head.addColorStop(1, "rgba(255, 160, 60, 0)")
      ctx.fillStyle = head
      ctx.fillRect(x - UNIT, y - UNIT, UNIT * 2, UNIT * 2)
    }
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
