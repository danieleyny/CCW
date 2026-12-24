/**
 * The moving part of the range: four targets riding an oval rail.
 *
 * The hall behind them is a picture taken by a known camera, so the same numbers
 * put each target exactly on the rail in that picture. World units: x is across
 * the hall, y is up, z runs toward the reader.
 */

const CAMERA = { y: 0.7, z: 10.5, focal: 34 / 36, horizon: 0.6 }
const RAIL = { y: 3.42, z: -5.25, depth: 7.75 }
/** Where the lamps hang, front to back. The first is over the front of the rail. */
const LAMPS = [2.6, -2.2, -6.6, -11, -15.4]
/** Depths at which each row of lamps lights the hall, far end first. */
export const ROWS = [-24, -17.6, -13.2, -8.8, -4.4]
/** The target picture: its width in the world, and how far down its hook sits. */
const WIDE = 3.01
export const HOOK = 0.034

export interface Target {
  el: HTMLElement
  shade: HTMLElement
  roll: number
  rollSpeed: number
  pitch: number
  pitchSpeed: number
  x: number
  z: number
  vx: number
  vz: number
}
interface Mote {
  x: number
  y: number
  z: number
  drift: number
  size: number
}
interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  span: number
}

export class Carousel {
  /** Which place is in front, as a running number: 0, 1, 2, 3, then 4 is 0 again. */
  turn = -2.6
  goal = 0
  private speed = 0
  private width = 1
  private height = 1
  private across = 5
  private frame = 0
  private last = 0
  private hit = true
  private held = false
  private motes: Mote[] = []
  private sparks: Spark[] = []
  private ctx: CanvasRenderingContext2D
  private ratio = 1
  private lights = 0
  targets: Target[]

  constructor(
    private hall: HTMLElement,
    private canvas: HTMLCanvasElement,
    els: HTMLElement[],
    private onArrive: (index: number) => void,
  ) {
    this.ctx = canvas.getContext("2d")!
    this.targets = els.map((el) => ({ el, shade: el.querySelector<HTMLElement>("[data-shade]")!, roll: 0, rollSpeed: 0, pitch: 0, pitchSpeed: 0, x: 0, z: 0, vx: 0, vz: 0 }))
    this.motes = Array.from({ length: 90 }, () => ({ x: (Math.random() - 0.5) * 13, y: Math.random() * 6.6 - 2, z: 4 - Math.random() * 18, drift: Math.random() * 6.3, size: 0.4 + Math.random() }))
  }

  resize() {
    this.width = this.hall.clientWidth
    this.height = this.hall.clientHeight
    // The phone picture has a narrower rail.
    this.across = this.width < 520 ? 3.1 : 5
    this.ratio = Math.min(2, devicePixelRatio || 1)
    this.canvas.width = this.width * this.ratio
    this.canvas.height = this.height * this.ratio
    this.locate()
    for (const t of this.targets) t.vx = t.vz = 0
    this.place()
  }

  private project(x: number, y: number, z: number) {
    const k = (CAMERA.focal * this.height) / (CAMERA.z - z)
    return { x: this.width / 2 + x * k, y: this.height * CAMERA.horizon - (y - CAMERA.y) * k, k }
  }

  /** The part of the picture beyond a depth, as a CSS inset. */
  beyond(z: number) {
    const a = this.project(-7.5, 5, z)
    const b = this.project(7.5, -2.6, z)
    return `inset(${Math.max(0, a.y)}px ${Math.max(0, this.width - b.x)}px ${Math.max(0, this.height - b.y)}px ${Math.max(0, a.x)}px)`
  }

  /** Bring a place to the front, the short way round. */
  go(index: number) {
    const n = this.targets.length
    const now = Math.round(this.goal)
    let step = (((index - now) % n) + n) % n
    if (step > n / 2) step -= n
    this.goal = now + step
    this.hit = step === 0 && Math.abs(this.turn - this.goal) < 0.02
    this.wake()
  }
  hold(turn: number) {
    this.held = true
    this.speed = 0
    this.turn = turn
    this.wake()
  }
  release(push: number) {
    this.held = false
    this.goal = Math.round(this.turn + push)
    this.hit = false
    this.wake()
    const n = this.targets.length
    return ((this.goal % n) + n) % n
  }
  /** Straight to the front, with nothing moving. */
  rest(index: number) {
    this.turn = this.goal = index
    this.speed = 0
    this.lights = 1
    this.hit = true
    this.locate()
    for (const t of this.targets) Object.assign(t, { roll: 0, rollSpeed: 0, pitch: 0, pitchSpeed: 0 })
    this.place()
  }
  light(amount: number) {
    this.lights = amount
  }
  wake = () => {
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }
  stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.last = 0
  }

  private locate() {
    this.targets.forEach((t, i) => {
      const angle = ((i - this.turn) / this.targets.length) * Math.PI * 2
      t.x = this.across * Math.sin(angle)
      t.z = RAIL.z + RAIL.depth * Math.cos(angle)
    })
  }

  private tick = (now: number) => {
    let left = this.last ? Math.min(0.05, (now - this.last) / 1000) : 0.016
    this.last = now
    this.dust(left)
    while (left > 0) {
      const dt = Math.min(left, 1 / 120)
      left -= dt
      if (!this.held) {
        this.speed += ((this.goal - this.turn) * 21 - this.speed * 7.4) * dt
        this.speed = Math.max(-3.4, Math.min(3.4, this.speed))
        this.turn += this.speed * dt
      }
      const before = this.targets.map((t) => [t.x, t.z, t.vx, t.vz])
      this.locate()
      this.targets.forEach((t, i) => {
        const [x, z, vx, vz] = before[i]
        t.vx = (t.x - x) / dt
        t.vz = (t.z - z) / dt
        // Each target is a pendulum: it lags when the rail pulls it and swings when it stops.
        const ax = Math.max(-60, Math.min(60, (t.vx - vx) / dt))
        const az = Math.max(-60, Math.min(60, (t.vz - vz) / dt))
        t.rollSpeed += (-30 * t.roll - 2.5 * t.rollSpeed + ax * 0.165) * dt
        t.roll += t.rollSpeed * dt
        t.pitchSpeed += (-30 * t.pitch - 2.7 * t.pitchSpeed - az * 0.17) * dt
        t.pitch += t.pitchSpeed * dt
      })
    }
    if (!this.hit && !this.held && Math.abs(this.goal - this.turn) < 0.03 && Math.abs(this.speed) < 0.55) {
      this.hit = true
      const n = this.targets.length
      const index = ((this.goal % n) + n) % n
      this.burst()
      this.onArrive(index)
    }
    this.place()
    this.frame = requestAnimationFrame(this.tick)
  }

  private place() {
    for (const t of this.targets) {
      const at = this.project(t.x, RAIL.y, t.z)
      const base = t.el.offsetWidth || 340
      const scale = (at.k * WIDE) / base
      const roll = Math.max(-0.3, Math.min(0.3, t.roll))
      const pitch = Math.max(-0.5, Math.min(0.5, t.pitch))
      t.el.style.transform = `translate3d(${(at.x - base / 2).toFixed(2)}px, ${(at.y - t.el.offsetHeight * HOOK).toFixed(2)}px, 0) scale(${scale.toFixed(4)}) perspective(900px) rotateX(${(pitch * 57.3).toFixed(2)}deg) rotate(${(roll * 57.3).toFixed(2)}deg)`
      t.el.style.zIndex = String(Math.round(t.z * 10) + 200)
      t.shade.style.opacity = (0.8 - this.bright(t.z) * 0.8 * this.lights).toFixed(3)
    }
  }

  /** Bright under a lamp, dim between them, and dimmer the further back it is. */
  private bright(z: number) {
    return LAMPS.reduce((most, lamp, i) => Math.max(most, (1 - i * 0.12) * Math.exp(-(((z - lamp) / 2.1) ** 2))), 0.22 + (z + 13) * 0.016)
  }

  private burst() {
    const at = this.project(0, 1.235, 2.5)
    for (let i = 0; i < 34; i++) {
      const a = (i / 34) * Math.PI * 2 + Math.random() * 0.2
      const v = 150 + Math.random() * 260
      const span = 0.45 + Math.random() * 0.45
      this.sparks.push({ x: at.x, y: at.y, vx: Math.cos(a) * v, vy: Math.sin(a) * v, life: span, span })
    }
  }

  private dust(dt: number) {
    const { ctx } = this
    ctx.setTransform(this.ratio, 0, 0, this.ratio, 0, 0)
    ctx.clearRect(0, 0, this.width, this.height)
    ctx.globalCompositeOperation = "lighter"
    // Dust that shows only where a lamp catches it.
    for (const m of this.motes) {
      m.drift += dt * 0.35
      m.y -= dt * 0.05
      m.x += Math.sin(m.drift) * dt * 0.11
      if (m.y < -2.3) m.y = 4.6
      const at = this.project(m.x, m.y, m.z)
      const lit = this.bright(m.z) * this.lights * (0.55 + 0.45 * Math.sin(m.drift * 2.3))
      if (lit < 0.05) continue
      ctx.fillStyle = `rgba(255,214,150,${(lit * 0.5).toFixed(3)})`
      ctx.beginPath()
      ctx.arc(at.x, at.y, Math.max(0.4, (m.size * at.k) / 95), 0, 6.3)
      ctx.fill()
    }
    for (const s of this.sparks) {
      s.life -= dt
      s.vx *= 1 - 2.6 * dt
      s.vy = s.vy * (1 - 2.6 * dt) + 240 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
      const fade = Math.max(0, s.life / s.span)
      ctx.strokeStyle = `rgba(255,${Math.round(170 + 70 * fade)},${Math.round(80 + 90 * fade)},${fade.toFixed(3)})`
      ctx.lineWidth = 1 + 1.8 * fade
      ctx.beginPath()
      ctx.moveTo(s.x, s.y)
      ctx.lineTo(s.x - s.vx * 0.035, s.y - s.vy * 0.035)
      ctx.stroke()
    }
    this.sparks = this.sparks.filter((s) => s.life > 0)
  }
}
