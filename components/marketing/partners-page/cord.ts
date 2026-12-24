/**
 * The patch cord on the switchboard. A small rope simulation with a plug on each
 * end, drawn over a picture of the board.
 *
 * Everything is measured in board units: the board is 10 wide and 11.2 tall, the
 * origin is its centre, y points up and z points at the reader. The pictures of
 * the plug and the rope are lit evenly from the front, so they can be turned to
 * any angle and still look right.
 */

export const BOARD = { w: 10, h: 11.2 }
/** Room around the board for the cord to swing into. */
export const PAD = { x: 1.3, top: 1.6, bottom: 1.2 }

export type Side = -1 | 1
export interface Jack {
  x: number
  y: number
  /** Size of the plug that goes here. */
  size: number
  /** The way the plug leans once it is in, in radians. */
  lean: number
}

const lean = (side: Side, degrees: number) => ((side < 0 ? 180 - degrees : degrees) * Math.PI) / 180
export const partnerJack = (side: Side): Jack => ({ x: side * 3.72, y: 3.45, size: 1.18, lean: lean(side, -52) })
export const LINE_Y = [0.6, -1.75, -4.1]
export const lineJack = (side: Side, row: number): Jack => ({ x: side * 3.82, y: LINE_Y[row], size: 0.98, lean: lean(side, 24) })

const NODES = 26
const STEP = 1 / 120
const SEATED = (44 * Math.PI) / 180
const FLAT = (80 * Math.PI) / 180
const SHAFT = 0.8
const TAIL = 1.28

type Vec = [number, number, number]
interface Move {
  from: { x: number; y: number; z: number; lean: number; size: number; inn: number }
  to: Jack
  /** Seconds since it started. Below zero while it waits its turn. */
  t: number
  pull: number
  fly: number
  push: number
  bow: number
  done: () => void
}
interface Plug {
  x: number
  y: number
  z: number
  lean: number
  tilt: number
  size: number
  /** 0 when the shaft is out, 1 when it is all the way in. */
  inn: number
  move: Move | null
}
interface Spark {
  x: number
  y: number
  vx: number
  vy: number
  life: number
  span: number
}

const mix = (a: number, b: number, t: number) => a + (b - a) * t
const smooth = (t: number) => t * t * (3 - 2 * t)
const turn = (a: number, b: number, t: number) => {
  const d = ((((b - a) % (2 * Math.PI)) + 3 * Math.PI) % (2 * Math.PI)) - Math.PI
  return a + d * t
}

export interface CordEvents {
  /** A plug has just gone in, or come out. */
  onPlug?: (end: "line" | "partner", inn: boolean) => void
  /** The current has reached the partner. */
  onArrive?: () => void
}

export class Cord {
  private ctx: CanvasRenderingContext2D
  private unit = 40
  private ratio = 1
  private frame = 0
  private last = 0
  private spare = 0
  private side: Side = -1
  private line: Plug
  private partner: Plug
  private p: Vec[] = []
  private q: Vec[] = []
  private length = 5
  private pulses: { t: number; arrive: boolean }[] = []
  private sparks: Spark[] = []
  private rings: { x: number; y: number; t: number; r: number }[] = []
  private warmth = 0
  private live = false
  private hidden = true
  private quiet = 0

  constructor(
    private canvas: HTMLCanvasElement,
    private art: { plug: CanvasImageSource; rope: CanvasImageSource; plugCell: number; ropeSize: [number, number] },
    private events: CordEvents = {},
  ) {
    this.ctx = canvas.getContext("2d")!
    const loose = (x: number, y: number): Plug => ({ x, y, z: 3, lean: Math.PI / 2, tilt: FLAT, size: 1.1, inn: 0, move: null })
    this.line = loose(-1.4, 8.6)
    this.partner = loose(-3.6, 9.4)
    this.reset()
  }

  /** Match the canvas to its size on screen. */
  resize() {
    const box = this.canvas.getBoundingClientRect()
    const width = this.canvas.offsetWidth || box.width
    this.ratio = Math.min(2.5, window.devicePixelRatio || 1)
    this.unit = width / (BOARD.w + PAD.x * 2)
    this.canvas.width = Math.round(width * this.ratio)
    this.canvas.height = Math.round(this.unit * (BOARD.h + PAD.top + PAD.bottom) * this.ratio)
    this.draw()
  }

  /** Put the cord straight in, with no movement at all. */
  place(side: Side, row: number) {
    this.side = side
    for (const [plug, jack] of [[this.line, lineJack(side, row)], [this.partner, partnerJack(side)]] as const) {
      Object.assign(plug, { x: jack.x, y: jack.y, z: 0, lean: jack.lean, tilt: SEATED, size: jack.size, inn: 1, move: null })
    }
    this.hidden = false
    this.live = true
    this.warmth = 1
    this.reset()
    this.length = this.wanted()
    for (let i = 0; i < 700; i++) this.simulate(STEP)
    this.draw()
  }

  /** Pull the cord out and plug it in somewhere else. */
  connect(side: Side, row: number) {
    const first = this.hidden
    this.hidden = false
    const cross = first || side !== this.side
    this.side = side
    this.live = false
    this.pulses = []
    const lineTo = lineJack(side, row)
    let waiting = 1
    const plugged = () => {
      if (--waiting) return
      this.live = true
      this.pulses.push({ t: -0.04, arrive: true }, { t: -0.13, arrive: false }, { t: -0.22, arrive: false })
    }
    if (cross || this.partner.inn < 1) {
      waiting = 2
      this.send(this.partner, partnerJack(side), 0, side * -0.4, () => {
        this.events.onPlug?.("partner", true)
        this.burst(partnerJack(side), 12)
        plugged()
      })
      if (this.partner.inn > 0) this.events.onPlug?.("partner", false)
    }
    this.events.onPlug?.("line", false)
    this.send(this.line, lineTo, cross ? 0.14 : 0, cross ? side * 0.5 : side * -1.5, () => {
      this.events.onPlug?.("line", true)
      this.burst(lineTo, 24)
      plugged()
    })
    this.wake()
  }

  /** A soft beat of current, so a settled cord still feels alive. */
  beat() {
    if (!this.live || this.pulses.length) return
    this.pulses.push({ t: 0, arrive: false })
    this.wake()
  }

  stop() {
    cancelAnimationFrame(this.frame)
    this.frame = 0
    this.last = 0
  }

  wake = () => {
    this.quiet = 0
    if (!this.frame) this.frame = requestAnimationFrame(this.tick)
  }

  private tick = (now: number) => {
    const dt = this.last ? Math.min(0.05, (now - this.last) / 1000) : STEP * 2
    this.last = now
    this.spare += dt
    let motion = 0
    while (this.spare >= STEP) {
      this.spare -= STEP
      this.advance(this.line, STEP)
      this.advance(this.partner, STEP)
      motion = this.simulate(STEP)
    }
    this.effects(dt)
    this.draw()
    const busy = this.line.move || this.partner.move || this.pulses.length || this.sparks.length || this.rings.length || motion > 0.0006
    this.quiet = busy ? 0 : this.quiet + dt
    if (this.quiet > 0.4) {
      this.frame = 0
      this.last = 0
      return
    }
    this.frame = requestAnimationFrame(this.tick)
  }

  private send(plug: Plug, to: Jack, wait: number, bow: number, done: () => void) {
    const far = Math.hypot(to.x - plug.x, to.y - plug.y)
    plug.move = {
      from: { x: plug.x, y: plug.y, z: plug.z, lean: plug.lean, size: plug.size, inn: plug.inn },
      to,
      t: -wait,
      pull: plug.inn > 0 ? 0.13 : 0,
      fly: 0.34 + Math.min(0.34, far * 0.034),
      push: 0.1,
      bow,
      done,
    }
  }

  private advance(plug: Plug, dt: number) {
    const m = plug.move
    if (!m) return
    m.t += dt
    if (m.t < 0) return
    const { from, to } = m
    if (m.t < m.pull) {
      plug.inn = from.inn * (1 - smooth(m.t / m.pull))
      return
    }
    const t = (m.t - m.pull) / m.fly
    if (t < 1) {
      const s = t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2
      const lift = Math.sin(Math.PI * t)
      plug.inn = 0
      plug.x = mix(from.x, to.x, s) + m.bow * lift
      plug.y = mix(from.y, to.y, s) + lift * 0.35
      plug.z = mix(from.z, 0, s) + lift * 1.9
      plug.lean = turn(from.lean, to.lean, s)
      plug.tilt = mix(SEATED, FLAT, Math.min(1, Math.max(lift * 1.15, from.z > 1 && t < 0.5 ? 1 : 0)))
      plug.size = mix(from.size, to.size, s)
      return
    }
    const u = Math.min(1, (m.t - m.pull - m.fly) / m.push)
    Object.assign(plug, { x: to.x, y: to.y, z: 0, lean: to.lean, tilt: SEATED, size: to.size, inn: u * u })
    if (u >= 1) {
      plug.move = null
      // The knock travels up the cord.
      const near = plug === this.line ? 3 : NODES - 4
      this.q[near][0] += this.side * 0.05
      this.q[near][1] += 0.06
      m.done()
    }
  }

  /** Where the plug's collar is, and where the cord leaves it. */
  private ends(plug: Plug): { collar: Vec; tail: Vec; axis: Vec } {
    const axis: Vec = [Math.cos(plug.lean) * Math.sin(plug.tilt), Math.sin(plug.lean) * Math.sin(plug.tilt), Math.cos(plug.tilt)]
    const out = SHAFT * (1 - plug.inn) * plug.size
    const collar: Vec = [plug.x + axis[0] * out, plug.y + axis[1] * out, 0.4 + plug.z + axis[2] * out]
    const reach = TAIL * plug.size
    return { collar, axis, tail: [collar[0] + axis[0] * reach, collar[1] + axis[1] * reach, collar[2] + axis[2] * reach] }
  }

  private wanted() {
    const a = this.ends(this.line).tail
    const b = this.ends(this.partner).tail
    return Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]) * 1.03 + (this.line.move || this.partner.move ? 1.1 : 0.22)
  }

  private reset() {
    const a = this.ends(this.line).tail
    const b = this.ends(this.partner).tail
    this.p = Array.from({ length: NODES }, (_, i) => {
      const t = i / (NODES - 1)
      return [mix(a[0], b[0], t) + this.side * Math.sin(Math.PI * t) * 0.5, mix(a[1], b[1], t), mix(a[2], b[2], t)]
    })
    this.q = this.p.map((v) => [...v] as Vec)
  }

  /** One small step of the rope. Returns how much it moved. */
  private simulate(dt: number) {
    const { p, q } = this
    const a = this.ends(this.line)
    const b = this.ends(this.partner)
    this.length += (this.wanted() - this.length) * Math.min(1, dt * 14)
    const rest = this.length / (NODES - 1)
    const flying = this.line.move || this.partner.move
    const push = flying ? 0 : this.side * 3
    let moved = 0
    for (let i = 1; i < NODES - 1; i++) {
      for (let k = 0; k < 3; k++) {
        const v = (p[i][k] - q[i][k]) * 0.984
        moved = Math.max(moved, Math.abs(v))
        q[i][k] = p[i][k]
        p[i][k] += v + (k === 0 ? push : k === 1 ? -26 : -9) * dt * dt
      }
      if (p[i][2] < 0.42) p[i][2] = 0.42
    }
    const pin = (i: number, at: Vec) => {
      for (let k = 0; k < 3; k++) p[i][k] = at[k]
    }
    const along = (end: { tail: Vec; axis: Vec }, d: number): Vec => [end.tail[0] + end.axis[0] * d, end.tail[1] + end.axis[1] * d, end.tail[2] + end.axis[2] * d * 0.3]
    for (let n = 0; n < 18; n++) {
      pin(0, a.tail)
      pin(1, along(a, rest))
      pin(NODES - 1, b.tail)
      pin(NODES - 2, along(b, rest))
      for (let i = 0; i < NODES - 1; i++) this.pull(p[i], p[i + 1], rest, 1)
      // A thick cord does not like to fold.
      for (let i = 0; i < NODES - 2; i++) this.pull(p[i], p[i + 2], rest * 1.97, 0.3)
    }
    return moved
  }

  private pull(a: Vec, b: Vec, rest: number, stiff: number) {
    const x = b[0] - a[0]
    const y = b[1] - a[1]
    const z = b[2] - a[2]
    const d = Math.hypot(x, y, z) || 1e-6
    const f = ((d - rest) / d) * 0.5 * stiff
    a[0] += x * f
    a[1] += y * f
    a[2] += z * f
    b[0] -= x * f
    b[1] -= y * f
    b[2] -= z * f
  }

  private burst(jack: Jack, count: number) {
    for (let i = 0; i < count; i++) {
      const a = Math.random() * Math.PI * 2
      const v = 2.5 + Math.random() * 6.5
      const span = 0.25 + Math.random() * 0.4
      this.sparks.push({ x: jack.x + Math.cos(a) * 0.35, y: jack.y + Math.sin(a) * 0.35, vx: Math.cos(a) * v, vy: Math.sin(a) * v + 1.5, life: span, span })
    }
    this.rings.push({ x: jack.x, y: jack.y, t: 0, r: jack.size })
  }

  private effects(dt: number) {
    this.warmth += ((this.live ? 1 : 0) - this.warmth) * Math.min(1, dt * 7)
    for (const s of this.sparks) {
      s.life -= dt
      s.vy -= 17 * dt
      s.vx *= 1 - 1.6 * dt
      s.x += s.vx * dt
      s.y += s.vy * dt
    }
    this.sparks = this.sparks.filter((s) => s.life > 0)
    for (const r of this.rings) r.t += dt / 0.55
    this.rings = this.rings.filter((r) => r.t < 1)
    const speed = 1 / (0.3 + this.length * 0.045)
    for (const pulse of this.pulses) {
      pulse.t += dt * speed
      if (pulse.t >= 1 && pulse.arrive) {
        pulse.arrive = false
        this.rings.push({ x: this.partner.x, y: this.partner.y, t: 0, r: 1.5 })
        this.events.onArrive?.()
      }
    }
    this.pulses = this.pulses.filter((pulse) => pulse.t < 1.15)
  }

  /** The rope as evenly spaced points, smoothed between the simulated ones. */
  private path(gap: number): Vec[] {
    const { p } = this
    const fine: Vec[] = []
    for (let i = 0; i < NODES - 1; i++) {
      const a = p[Math.max(0, i - 1)]
      const b = p[i]
      const c = p[i + 1]
      const d = p[Math.min(NODES - 1, i + 2)]
      for (let j = 0; j < 6; j++) {
        const t = j / 6
        const at = (k: number) => 0.5 * (2 * b[k] + (c[k] - a[k]) * t + (2 * a[k] - 5 * b[k] + 4 * c[k] - d[k]) * t * t + (3 * b[k] - a[k] - 3 * c[k] + d[k]) * t * t * t)
        fine.push([at(0), at(1), at(2)])
      }
    }
    fine.push(p[NODES - 1])
    const out: Vec[] = [fine[0]]
    let left = gap
    for (let i = 1; i < fine.length; i++) {
      let a = fine[i - 1]
      const b = fine[i]
      let d = Math.hypot(b[0] - a[0], b[1] - a[1])
      while (d >= left) {
        const t = left / d
        a = [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)]
        out.push(a)
        d -= left
        left = gap
      }
      left -= d
    }
    return out
  }

  private draw() {
    const { ctx, unit, ratio } = this
    const s = unit * ratio
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (this.hidden) return
    // Board units from here on, with y pointing down like the canvas.
    ctx.setTransform(s, 0, 0, s, (BOARD.w / 2 + PAD.x) * s, (BOARD.h / 2 + PAD.top) * s)
    ctx.lineCap = "round"
    ctx.lineJoin = "round"
    const gap = 0.075
    const rope = this.path(gap)
    const plugs = [this.line, this.partner]

    // Shadows fall down and to the right, further away the higher the cord is.
    ctx.save()
    this.clipToBoard()
    for (const [wide, dark] of [[0.62, 0.09], [0.46, 0.12], [0.3, 0.16]]) {
      ctx.strokeStyle = `rgba(2,6,18,${dark})`
      ctx.lineWidth = wide
      ctx.beginPath()
      rope.forEach((v, i) => {
        const x = v[0] + v[2] * 0.2
        const y = -v[1] + v[2] * 0.26
        if (i) ctx.lineTo(x, y)
        else ctx.moveTo(x, y)
      })
      ctx.stroke()
    }
    for (const plug of plugs) {
      const { collar, tail } = this.ends(plug)
      const x = (collar[0] + tail[0]) / 2 + collar[2] * 0.26
      const y = -(collar[1] + tail[1]) / 2 + collar[2] * 0.34
      const r = (0.72 + plug.z * 0.12) * plug.size
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, "rgba(2,6,18,.5)")
      g.addColorStop(1, "rgba(2,6,18,0)")
      ctx.fillStyle = g
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    ctx.restore()

    // A warm halo while the line is live. Light only shows against the dark board.
    if (this.warmth > 0.02) {
      ctx.save()
      this.clipToBoard()
      ctx.globalCompositeOperation = "lighter"
      for (const [wide, light] of [[1.0, 0.05], [0.66, 0.08]]) {
        ctx.strokeStyle = `rgba(255,160,50,${light * this.warmth})`
        ctx.lineWidth = wide
        ctx.beginPath()
        rope.forEach((v, i) => (i ? ctx.lineTo(v[0], -v[1]) : ctx.moveTo(v[0], -v[1])))
        ctx.stroke()
      }
      ctx.restore()
    }

    // The rope: thin slices of one picture of twisted cord, laid along the path.
    const [tw, th] = this.art.ropeSize
    const repeat = 0.62
    const tall = (repeat * th) / tw
    for (let i = 0; i < rope.length - 1; i++) {
      const a = rope[i]
      const b = rope[i + 1]
      ctx.save()
      ctx.translate(a[0], -a[1])
      ctx.rotate(Math.atan2(-(b[1] - a[1]), b[0] - a[0]))
      const k = 1 + a[2] * 0.035
      const sx = (((i * gap) % repeat) / repeat) * tw
      // The picture holds two turns of the cord, so a slice never runs off its end.
      const sw = (gap / repeat) * tw * 1.35
      ctx.drawImage(this.art.rope, sx, 0, sw, th, -0.004, (-tall * k) / 2, (sw / tw) * repeat, tall * k)
      ctx.restore()
    }

    for (const plug of plugs) this.drawPlug(plug)
    this.drawLight(rope)
  }

  private clipToBoard() {
    this.ctx.beginPath()
    this.ctx.rect(-BOARD.w / 2 + 0.05, -BOARD.h / 2 + 0.05, BOARD.w - 0.1, BOARD.h - 0.1)
    this.ctx.clip()
  }

  private drawPlug(plug: Plug) {
    const { ctx } = this
    const { collar } = this.ends(plug)
    // Ten pictures of the plug tipping up, then ten of it going in.
    const tip = (FLAT - plug.tilt) / (FLAT - SEATED)
    const n = plug.inn > 0 ? 10 + Math.round(plug.inn * 9) : Math.round(tip * 9)
    const cell = this.art.plugCell
    const size = 3 * plug.size * (1 + plug.z * 0.03)
    ctx.save()
    ctx.translate(collar[0], -collar[1])
    ctx.rotate(-plug.lean)
    ctx.drawImage(this.art.plug, (n % 5) * cell, Math.floor(n / 5) * cell, cell, cell, (-size * 1.25) / 3, -size / 2, size, size)
    ctx.restore()
  }

  private drawLight(rope: Vec[]) {
    const { ctx } = this
    ctx.globalCompositeOperation = "lighter"
    const glow = (x: number, y: number, r: number, light: number) => {
      const g = ctx.createRadialGradient(x, y, 0, x, y, r)
      g.addColorStop(0, `rgba(255,236,190,${light})`)
      g.addColorStop(0.25, `rgba(255,178,70,${light * 0.55})`)
      g.addColorStop(1, "rgba(255,120,20,0)")
      ctx.fillStyle = g
      ctx.fillRect(x - r, y - r, r * 2, r * 2)
    }
    for (const pulse of this.pulses) {
      for (let k = 0; k < 9; k++) {
        const t = pulse.t - k * 0.016
        if (t < 0 || t > 1) continue
        const v = rope[Math.round(t * (rope.length - 1))]
        glow(v[0], -v[1], 0.66 - k * 0.05, 0.4 * (1 - k / 9))
      }
    }
    ctx.save()
    this.clipToBoard()
    for (const r of this.rings) {
      const fade = (1 - r.t) * (1 - r.t)
      ctx.strokeStyle = `rgba(255,190,90,${0.75 * fade})`
      ctx.lineWidth = 0.09 * (1 - r.t) + 0.015
      ctx.beginPath()
      ctx.arc(r.x, -r.y, (0.5 + smooth(r.t) * 1.25) * r.r, 0, Math.PI * 2)
      ctx.stroke()
      glow(r.x, -r.y, 1.5 * r.r, 0.6 * fade)
    }
    ctx.restore()
    ctx.globalCompositeOperation = "lighter"
    for (const k of this.sparks) {
      const fade = k.life / k.span
      ctx.strokeStyle = `rgba(255,${Math.round(150 + 90 * fade)},${Math.round(60 + 120 * fade)},${fade})`
      ctx.lineWidth = 0.05 * fade + 0.012
      ctx.beginPath()
      ctx.moveTo(k.x, -k.y)
      ctx.lineTo(k.x - k.vx * 0.035, -(k.y - k.vy * 0.035))
      ctx.stroke()
    }
    ctx.globalCompositeOperation = "source-over"
  }
}
