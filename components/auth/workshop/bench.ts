/**
 * The two pictures behind the account pages, drawn on one canvas.
 *
 * Cutting: a wheel cuts a blank brass key, one tooth at a time, and a name is
 * engraved on its tag. Lock: a lock cut open to show its pins, which ride the
 * key's teeth as it slides in and line up when it is home.
 *
 * It is told how far along the form is and never what was typed in a password.
 */
type Picture = "blank" | "cut" | "tag" | "wheel" | "back" | "lit" | "wall" | "key" | "pins" | "springs"
type Spark = { x: number; y: number; vx: number; vy: number; life: number; full: number; r: number }
export type Mode = "cut" | "lock"

const CUTTING: Picture[] = ["blank", "cut", "tag", "wheel"]
const LOCK: Picture[] = ["back", "lit", "wall", "key", "pins", "springs"]

/* The 3D scene the pictures were made in, in its own units. */
const CUTS = [0.3, 0.62, 0.22, 0.5, 0.36, 0.58]
export const TEETH = CUTS.length
const FIRST = 0.55
const STEP = 0.62
const TOP = 0.62
const TILT = (12 * Math.PI) / 180
const WHEEL = 1.62
const PIVOT = { x: -2.38, y: -1.4 }
const SHEAR = 1.12
/** How far out of the lock the key waits, and halfway in. */
const OUT = -5.7
const HALF = -2.35
/** Pixels to a unit in each set of pictures, and the point at their center. */
const KEY_PX = 1600 / 11.314
const TAG_PX = 700 / 5.39
const WHEEL_PX = 800 / 3.6
const LOCK_PX = 1300 / 11.368
const LOCK_AT = { x: 0.2, y: 0.95 }

const clamp = (v: number, low = 0, high = 1) => Math.min(high, Math.max(low, v))
const ease = (t: number) => t * t * (3 - 2 * t)
const toothX = (i: number) => FIRST + i * STEP

/** The height of the key's cut edge at a point along it. */
function edge(x: number) {
  if (x > 4.75) return -0.12
  if (x > 4.55) return 0.1 - ((x - 4.55) / 0.2) * 0.22
  if (x > 4.05) return TOP - ((x - 4.05) / 0.5) * 0.52
  for (let i = 0; i < TEETH; i++) {
    const off = Math.abs(x - toothX(i))
    const slope = CUTS[i] * 0.42
    if (off <= 0.11 + slope) return TOP - CUTS[i] * (off <= 0.11 ? 1 : 1 - (off - 0.11) / slope)
  }
  return TOP
}

export class Bench {
  private ctx: CanvasRenderingContext2D
  private art: Partial<Record<Picture, HTMLImageElement>> = {}
  private steel = document.createElement("canvas")
  private size: ResizeObserver
  private raf = 0
  private last = 0
  private gone = false
  private still = matchMedia("(prefers-reduced-motion: reduce)").matches
  private sparks: Spark[] = []

  private mode: Mode = "cut"
  private since = 0
  private busy = false
  private shake = 0
  private gleam = -1

  // Cutting
  private goal = 0
  private done = 0
  private spin = 0
  private speed = 0
  private lift = 1
  private heat = CUTS.map(() => 0)
  private swing = 0
  private swinging = 0
  private name = ""
  private born: number[] = []

  // Lock
  private slide = OUT
  private pushing = 0
  private to = OUT
  private glow = 0

  constructor(
    private canvas: HTMLCanvasElement,
    private family: string
  ) {
    this.ctx = canvas.getContext("2d")!
    this.size = new ResizeObserver(() => this.fit())
    this.size.observe(canvas)
  }

  async show(mode: Mode) {
    if (mode !== this.mode) {
      this.goal = this.done = 0
      this.lift = 1
      this.heat.fill(0)
      this.slide = this.to = OUT
      this.glow = 0
      this.sparks = []
    }
    this.mode = mode
    this.since = 0
    await Promise.all((mode === "cut" ? CUTTING : LOCK).map((name) => this.fetch(name)))
    if (this.gone || this.mode !== mode) return
    this.since = performance.now()
    this.canvas.dataset.ready = mode
    this.wake()
  }

  private async fetch(name: Picture) {
    if (this.art[name]) return
    const img = new Image()
    img.src = `/auth/${name}.webp`
    await img.decode()
    this.art[name] = img
  }

  /** How many teeth the form has earned. A tooth once cut stays cut. */
  cut(teeth: number) {
    this.goal = Math.max(this.goal, teeth)
    this.wake()
  }

  /** 0 is outside the lock, 1 is halfway, 2 is home. */
  insert(depth: number) {
    this.to = [OUT, HALF, 0][depth]
    this.wake()
  }

  engrave(name: string) {
    const now = performance.now()
    let same = 0
    while (same < name.length && name[same] === this.name[same]) same++
    const fresh = name.length - same
    this.born = [...this.born.slice(0, same), ...Array.from({ length: fresh }, (_, i) => now + (this.since ? i * 45 : 700 + i * 45))]
    if (fresh) this.swinging += 0.5
    this.name = name
    this.wake()
  }

  work(busy: boolean) {
    this.busy = busy
    if (busy) {
      this.goal = TEETH
      this.to = 0
    }
    this.wake()
  }

  refuse() {
    this.shake = 1
    this.wake()
  }

  private fit() {
    const box = this.canvas.getBoundingClientRect()
    if (!box.width || !box.height) return
    const dpr = Math.min(2.5, devicePixelRatio)
    this.canvas.width = Math.round(box.width * dpr)
    this.canvas.height = Math.round(box.height * dpr)
    this.draw(performance.now())
    this.wake()
  }

  private wake() {
    if (!this.raf && !this.gone) {
      this.last = performance.now()
      this.raf = requestAnimationFrame(this.tick)
    }
  }

  private tick = (now: number) => {
    this.raf = 0
    const dt = Math.min(0.05, Math.max(0, (now - this.last) / 1000))
    this.last = now
    const moving = this.since ? (this.mode === "cut" ? this.stepCut(now, dt) : this.stepLock(dt)) : false
    this.shake = this.shake > 0.02 ? this.shake * 0.02 ** dt : 0
    if (this.gleam >= 0) this.gleam = this.gleam > 1.6 ? (this.busy ? 0 : -1) : this.gleam + dt * 1.5
    else if (this.busy && !this.still) this.gleam = 0
    this.sparks = this.sparks.filter((spark) => (spark.life -= dt) > 0)
    for (const spark of this.sparks) {
      spark.vx *= 0.25 ** dt
      spark.vy = spark.vy * 0.25 ** dt - 9 * dt
      spark.x += spark.vx * dt
      spark.y += spark.vy * dt
    }
    this.draw(now)
    if (!this.gone && (moving || this.shake || this.gleam >= 0 || this.sparks.length)) this.raf = requestAnimationFrame(this.tick)
  }

  /* ── Cutting ─────────────────────────────────────── */

  private stepCut(now: number, dt: number) {
    if (this.still) {
      this.done = this.goal
      return false
    }
    // A beat to take in the blank key before a form that is already filled starts cutting.
    const cutting = this.done < this.goal && now - this.since > 550
    this.lift += ((cutting ? 0 : this.done >= TEETH || this.goal === 0 ? 1 : 0.14) - this.lift) * (1 - 0.0008 ** dt)
    this.speed += ((cutting ? 30 : this.lift < 0.5 ? 3 : 0) - this.speed) * (1 - 0.02 ** dt)
    this.spin += this.speed * dt
    if (cutting && this.lift < 0.1) {
      const before = this.done
      this.done = Math.min(this.goal, this.done + dt / 0.44)
      const i = Math.min(TEETH - 1, Math.floor(before))
      const press = this.press(before)
      if (press > 0.05 && before % 1 < 0.72) {
        this.heat[i] = 1
        this.spray(i, press)
        this.swinging += (Math.random() - 0.46) * dt * 9
      }
      if (this.done === TEETH) this.gleam = 0
    }
    this.heat = this.heat.map((heat, i) => (i === Math.floor(this.done) && cutting ? heat : heat * 0.22 ** dt))
    this.swinging += -this.swing * 26 * dt
    this.swinging *= 0.32 ** dt
    this.swing += this.swinging * dt
    const settling = Math.abs(this.swing) + Math.abs(this.swinging) > 0.004
    const inking = this.born.some((born) => now - born < 900)
    return this.done < this.goal || settling || inking || this.heat.some((heat) => heat > 0.02) || Math.abs(this.speed) > 0.05 || (this.lift > 0.02 && this.lift < 0.98)
  }

  /** How deep the wheel is in the tooth it is on, 0 to 1. */
  private press(at: number) {
    const t = at % 1
    return t < 0.28 ? 0 : t < 0.7 ? ease((t - 0.28) / 0.42) : 1 - ease((t - 0.7) / 0.3)
  }

  private spray(i: number, press: number) {
    const x = toothX(i)
    const y = TOP - CUTS[i] * press
    const from = this.turn(x + 0.1, y)
    for (let k = 0; k < 4; k++) {
      const angle = TILT + 0.15 + Math.random() * 1.05
      const pace = 3 + Math.random() * 8
      const life = 0.25 + Math.random() * 0.5
      this.sparks.push({ x: from.x, y: from.y, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, life, full: life, r: 0.012 + Math.random() * 0.026 })
    }
  }

  /** From a point on the key to a point in the scene. */
  private turn(x: number, y: number) {
    return { x: x * Math.cos(TILT) - y * Math.sin(TILT), y: x * Math.sin(TILT) + y * Math.cos(TILT) }
  }

  /** Sets the canvas so that one unit of the scene is `unit` pixels, y up, with its center at x, y. */
  private place(units: { left: number; right: number; top: number; bottom: number }) {
    const { width, height } = this.canvas
    const unit = Math.min(width / (units.right - units.left), height / (units.top - units.bottom))
    const x = width / 2 - ((units.left + units.right) / 2) * unit + Math.sin(this.last / 16) * this.shake * unit * 0.12
    const y = height / 2 + ((units.top + units.bottom) / 2) * unit
    this.ctx.setTransform(unit, 0, 0, -unit, x, y)
    return unit
  }

  /** Draws a picture with its center at x, y. The scene's y runs up, so pictures are flipped back. */
  private picture(img: CanvasImageSource, width: number, height: number, px: number, x: number, y: number, turn = 0) {
    const { ctx } = this
    ctx.save()
    ctx.translate(x, y)
    ctx.rotate(turn)
    ctx.scale(1 / px, -1 / px)
    ctx.drawImage(img, -width / 2, -height / 2)
    ctx.restore()
  }

  private draw(now: number) {
    const { ctx } = this
    ctx.setTransform(1, 0, 0, 1, 0, 0)
    ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    if (!this.since) return
    if (this.mode === "cut") this.drawCut(now)
    else this.drawLock()
    this.drawSparks()
  }

  private drawCut(now: number) {
    const { ctx, art } = this
    this.place({ left: -5.2, right: 5.2, top: 4.5, bottom: -4.75 })
    this.drawTag(now)

    const key = this.key()
    ctx.save()
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)"
    ctx.shadowBlur = this.canvas.width * 0.025
    ctx.shadowOffsetY = this.canvas.width * 0.016
    this.picture(key, 1600, 800, KEY_PX, 0, 0)
    ctx.restore()

    ctx.save()
    ctx.rotate(TILT)
    // Fresh cuts glow, then cool.
    ctx.globalCompositeOperation = "lighter"
    ctx.lineJoin = "round"
    this.heat.forEach((heat, i) => {
      if (heat < 0.02) return
      const x = toothX(i)
      const deep = CUTS[i] * (i === Math.floor(this.done) ? this.press(this.done) : 1)
      const slope = deep * 0.42
      ctx.beginPath()
      ctx.moveTo(x - 0.11 - slope, TOP)
      ctx.lineTo(x - 0.11, TOP - deep)
      ctx.lineTo(x + 0.11, TOP - deep)
      ctx.lineTo(x + 0.11 + slope, TOP)
      for (const [width, alpha] of [
        [0.34, 0.16],
        [0.16, 0.34],
        [0.05, 0.95],
      ]) {
        ctx.lineWidth = width
        ctx.strokeStyle = `rgba(255, ${Math.round(90 + heat * 120)}, ${Math.round(heat * 90)}, ${alpha * heat})`
        ctx.stroke()
      }
    })
    ctx.globalCompositeOperation = "source-over"

    if (this.lift < 0.98 && !this.still) {
      const i = Math.min(TEETH - 1, Math.floor(this.done))
      const t = this.done % 1
      const press = this.press(this.done)
      const from = i === 0 ? toothX(0) : toothX(i - 1)
      const x = this.done >= TEETH ? toothX(TEETH - 1) : from + (toothX(i) - from) * ease(clamp(t / 0.28))
      const y = TOP - CUTS[i] * press + WHEEL + (press ? 0 : 0.06) + this.lift ** 1.5 * 4.2
      if (press > 0.05) {
        const light = ctx.createRadialGradient(x, y - WHEEL, 0, x, y - WHEEL, 1.9)
        light.addColorStop(0, `rgba(255, 170, 70, ${0.75 * press})`)
        light.addColorStop(0.3, `rgba(255, 130, 40, ${0.25 * press})`)
        light.addColorStop(1, "rgba(255, 120, 30, 0)")
        ctx.globalCompositeOperation = "lighter"
        ctx.fillStyle = light
        ctx.fillRect(x - 2, y - WHEEL - 2, 4, 4)
        ctx.globalCompositeOperation = "source-over"
      }
      // At speed the teeth blur together.
      const blur = clamp((this.speed - 8) / 14)
      const shown = clamp((1 - this.lift) * 2.4)
      for (let k = 0; k < (blur ? 4 : 1); k++) {
        ctx.globalAlpha = shown * (k ? blur / (k + 1) : 1)
        this.picture(art.wheel!, 800, 800, WHEEL_PX, x, y, -this.spin + k * 0.036)
      }
    }
    ctx.restore()
  }

  /** The key as cut so far: the finished picture where the wheel has been, the blank elsewhere. */
  private key() {
    const { steel, art } = this
    steel.width = 1600
    steel.height = 800
    const ctx = steel.getContext("2d")!
    const all = Math.floor(this.done + 0.3)
    const cutArea = new Path2D()
    // In the key's own frame: along the blade, and up from its center.
    const strip = (x0: number, x1: number, y: number) => {
      const p = [
        [x0, y],
        [x1, y],
        [x1, 3],
        [x0, 3],
      ].map(([x, up]) => this.turn(x, up))
      p.forEach((point, k) => cutArea[k ? "lineTo" : "moveTo"](800 + point.x * KEY_PX, 400 - point.y * KEY_PX))
      cutArea.closePath()
    }
    if (all) strip(-0.5, all >= TEETH ? 5 : toothX(all - 1) + STEP / 2, -1)
    if (all < TEETH && this.done % 1 > 0.28 && this.done % 1 < 0.7) {
      strip(all ? toothX(all - 1) + STEP / 2 : toothX(0) - 0.4, toothX(all) + STEP / 2, TOP - CUTS[all] * this.press(this.done))
    }
    // The two pictures match wherever there is still metal, so the blank only has to
    // cover the teeth not yet cut. That leaves no seam between them.
    ctx.drawImage(art.cut!, 0, 0)
    ctx.save()
    const rest = new Path2D()
    rest.rect(0, 0, 1600, 800)
    rest.addPath(cutArea)
    ctx.clip(rest, "evenodd")
    ctx.drawImage(art.blank!, 0, 0)
    ctx.restore()
    this.shine(ctx, 1600, 800)
    return steel
  }

  /** A band of light that crosses the metal once the key is done, and again while it is being checked. */
  private shine(ctx: CanvasRenderingContext2D, width: number, height: number) {
    if (this.gleam < 0) return
    const x = -0.3 * width + this.gleam * width
    const band = ctx.createLinearGradient(x, 0, x + width * 0.24, height * 0.3)
    band.addColorStop(0, "rgba(255, 250, 225, 0)")
    band.addColorStop(0.5, "rgba(255, 250, 225, 0.62)")
    band.addColorStop(1, "rgba(255, 250, 225, 0)")
    ctx.save()
    ctx.globalCompositeOperation = "source-atop"
    ctx.fillStyle = band
    ctx.fillRect(0, 0, width, height)
    ctx.restore()
  }

  private drawTag(now: number) {
    const { ctx, art } = this
    ctx.save()
    ctx.translate(PIVOT.x, PIVOT.y)
    ctx.rotate(this.swing)
    // The ring hangs in the hole; the disc's center is this far below it.
    ctx.translate(0, -2.08)
    ctx.save()
    ctx.shadowColor = "rgba(0, 0, 0, 0.4)"
    ctx.shadowBlur = this.canvas.width * 0.02
    ctx.shadowOffsetY = this.canvas.width * 0.012
    this.picture(art.tag!, 520, 700, TAG_PX, 0, 0.45)
    ctx.restore()

    const words = this.name.trim().split(/\s+/).filter(Boolean)
    const lines = words.length > 1 ? [words[0], words.slice(1).join(" ")] : words
    let at = this.name.length - this.name.trimStart().length
    ctx.scale(1, -1)
    ctx.textBaseline = "alphabetic"
    lines.forEach((line, row) => {
      at = this.name.indexOf(line.split(" ")[0], at)
      ctx.font = `600 100px ${this.family}`
      const wide = ctx.measureText(line).width / 100
      // Two rows sit a little narrower than one, to stay inside the rim.
      const size = Math.min(lines.length > 1 ? 0.52 : 0.62, (lines.length > 1 ? 1.62 : 1.78) / wide)
      const y = lines.length > 1 ? (row ? 0.5 : -0.06) : 0.17
      ctx.save()
      ctx.translate((-wide * size) / 2, y)
      ctx.scale(size / 100, size / 100)
      let x = 0
      for (let k = 0; k < line.length; k++) {
        const age = now - (this.born[at + k] ?? 0)
        if (age > 0 || this.still) {
          ctx.fillStyle = "rgba(255, 236, 178, 0.75)"
          ctx.fillText(line[k], x + 2.5, 3.5)
          ctx.fillStyle = "#2a1403"
          ctx.fillText(line[k], x, 0)
          const hot = this.still ? 0 : clamp(1 - age / 850)
          if (hot) {
            ctx.save()
            ctx.shadowColor = `rgba(255, 150, 40, ${hot})`
            ctx.shadowBlur = 16
            ctx.fillStyle = `rgba(255, ${Math.round(140 + hot * 110)}, ${Math.round(hot * 150)}, ${hot})`
            ctx.fillText(line[k], x, 0)
            ctx.restore()
          }
        }
        x = ctx.measureText(line.slice(0, k + 1)).width
      }
      ctx.restore()
      at += line.length
    })
    ctx.restore()
  }

  /* ── Lock ────────────────────────────────────────── */

  private stepLock(dt: number) {
    if (this.still) {
      this.slide = this.to
      this.glow = this.to === 0 ? 1 : 0
      return false
    }
    const gap = this.to - this.slide
    // Quick, with a firm stop: speed builds, then falls off close to where it is going.
    const want = Math.sign(gap) * Math.min(7.5, Math.abs(gap) * 7 + 0.4)
    this.pushing += (want - this.pushing) * (1 - 0.0005 ** dt)
    this.slide = Math.abs(gap) < 0.012 ? this.to : this.slide + this.pushing * dt
    if ((this.to - this.slide) * gap < 0) this.slide = this.to
    const home = this.slide === 0 && this.to === 0
    if (home && this.glow === 0) {
      this.gleam = 0
      for (let i = 0; i < TEETH; i++) {
        for (let k = 0; k < 7; k++) {
          const angle = Math.random() * Math.PI
          const pace = 1 + Math.random() * 4
          const life = 0.3 + Math.random() * 0.5
          this.sparks.push({ x: toothX(i), y: SHEAR, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace, life, full: life, r: 0.012 + Math.random() * 0.022 })
        }
      }
    }
    this.glow = clamp(this.glow + (home ? dt * 4 : -dt * 5))
    return this.slide !== this.to || (this.glow > 0 && this.glow < 1) || this.busy
  }

  private drawLock() {
    const { ctx, art } = this
    this.place({ left: -5.35, right: 5.75, top: 4.5, bottom: -2.7 })
    const layer = (img: HTMLImageElement, x = 0, y = 0) => this.picture(img, 1300, 1000, LOCK_PX, LOCK_AT.x + x, LOCK_AT.y + y)
    ctx.save()
    ctx.shadowColor = "rgba(0, 0, 0, 0.45)"
    ctx.shadowBlur = this.canvas.width * 0.03
    ctx.shadowOffsetY = this.canvas.width * 0.02
    layer(art.back!)
    ctx.restore()
    const lit = this.glow * (this.busy ? 0.8 + 0.2 * Math.sin(this.last / 110) : 1)
    if (lit) {
      ctx.globalAlpha = lit
      layer(art.lit!)
      ctx.globalAlpha = 1
    }
    layer(art.key!, this.slide)
    for (let i = 0; i < TEETH; i++) {
      const x = toothX(i)
      const rise = Math.max(-0.1, edge(x - this.slide)) - (TOP - CUTS[i])
      // Each pin is a strip of the picture, moved up and down on its own.
      const strip = (img: HTMLImageElement, low: number, high: number, bottom: number, top: number) => {
        const px = (v: number) => 500 - (v - LOCK_AT.y) * LOCK_PX
        ctx.save()
        ctx.translate(x, 0)
        ctx.scale(1, -1)
        ctx.drawImage(img, 650 + (x - 0.24 - LOCK_AT.x) * LOCK_PX, px(high), 0.48 * LOCK_PX, (high - low) * LOCK_PX, -0.24, -top, 0.48, top - bottom)
        ctx.restore()
      }
      strip(art.pins!, -0.2, 1.84, -0.2 + rise, 1.84 + rise)
      strip(art.springs!, 1.8, 3.6, 1.8 + rise, 3.6)
    }
    if (lit) {
      ctx.save()
      ctx.globalCompositeOperation = "lighter"
      const light = ctx.createLinearGradient(0, SHEAR - 0.7, 0, SHEAR + 0.7)
      light.addColorStop(0, "rgba(255, 150, 40, 0)")
      light.addColorStop(0.46, `rgba(255, 165, 60, ${0.3 * lit})`)
      light.addColorStop(0.5, `rgba(255, 226, 160, ${0.85 * lit})`)
      light.addColorStop(0.54, `rgba(255, 165, 60, ${0.3 * lit})`)
      light.addColorStop(1, "rgba(255, 150, 40, 0)")
      ctx.fillStyle = light
      ctx.fillRect(-1, SHEAR - 0.7, 5.9, 1.4)
      ctx.restore()
    }
    layer(art.wall!)
  }

  private drawSparks() {
    const { ctx } = this
    ctx.save()
    ctx.globalCompositeOperation = "lighter"
    ctx.lineCap = "round"
    for (const spark of this.sparks) {
      const left = spark.life / spark.full
      ctx.strokeStyle = `rgba(255, ${Math.round(110 + left * 130)}, ${Math.round(left * 150)}, ${Math.min(1, left * 1.8)})`
      ctx.lineWidth = spark.r * 2
      ctx.beginPath()
      ctx.moveTo(spark.x, spark.y)
      ctx.lineTo(spark.x - spark.vx * 0.035, spark.y - spark.vy * 0.035)
      ctx.stroke()
    }
    ctx.restore()
  }

  stop() {
    this.gone = true
    cancelAnimationFrame(this.raf)
    this.size.disconnect()
  }
}
