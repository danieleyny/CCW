/** Gold dust hanging in the light. A door opening stirs it up. */
interface Mote {
  x: number
  y: number
  vx: number
  vy: number
  r: number
  phase: number
  life: number
}

export class Motes {
  private ctx: CanvasRenderingContext2D
  private motes: Mote[] = []
  private frame = 0
  private last = 0
  private seen = true
  private size: ResizeObserver
  private view: IntersectionObserver

  constructor(private canvas: HTMLCanvasElement, private room: HTMLElement) {
    this.ctx = canvas.getContext("2d")!
    this.size = new ResizeObserver(() => this.resize())
    this.size.observe(canvas)
    this.view = new IntersectionObserver(([entry]) => {
      this.seen = entry.isIntersecting
      if (this.seen) this.wake()
    })
    this.view.observe(canvas)
    this.resize()
    for (let i = 0; i < 26; i++) this.motes.push(this.drift(Math.random() * this.w))
    this.wake()
  }

  private get w() {
    return this.canvas.clientWidth
  }
  private get h() {
    return this.canvas.clientHeight
  }
  private resize() {
    const dpr = Math.min(2, devicePixelRatio)
    this.canvas.width = this.w * dpr
    this.canvas.height = this.h * dpr
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
  }
  private drift(x: number): Mote {
    return { x, y: Math.random() * this.h, vx: 4 + Math.random() * 7, vy: -3 - Math.random() * 6, r: 0.7 + Math.random() * 1.5, phase: Math.random() * 7, life: Infinity }
  }
  burst() {
    const box = this.room.querySelector("[data-wall]")!.getBoundingClientRect()
    const at = this.canvas.getBoundingClientRect()
    const x = box.left - at.left + box.width * 0.55
    const y = box.top - at.top + box.height * 0.49
    for (let i = 0; i < 90; i++) {
      const angle = Math.random() * Math.PI * 2
      const speed = 30 + Math.random() ** 2 * 330
      this.motes.push({ x: x + (Math.random() - 0.5) * box.width * 0.28, y: y + (Math.random() - 0.5) * box.height * 0.18, vx: Math.cos(angle) * speed, vy: Math.sin(angle) * speed * 0.75 - 40, r: 0.8 + Math.random() * 2.4, phase: Math.random() * 7, life: 1.6 + Math.random() * 2.4 })
    }
  }
  private wake() {
    cancelAnimationFrame(this.frame)
    this.last = performance.now()
    this.frame = requestAnimationFrame(this.tick)
  }
  private tick = (now: number) => {
    if (!this.seen) return
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    const { ctx, w, h } = this
    ctx.clearRect(0, 0, w, h)
    this.motes = this.motes.filter((m) => (m.life -= dt) > 0)
    for (const m of this.motes) {
      m.x += m.vx * dt
      m.y += m.vy * dt
      if (m.life === Infinity) {
        if (m.x > w + 5 || m.y < -5) Object.assign(m, this.drift(Math.random() * w * 0.7), { y: h * (0.5 + Math.random() * 0.5) })
      } else {
        const slow = 0.12 ** dt
        m.vx *= slow
        m.vy = m.vy * slow + 26 * dt
      }
      ctx.globalAlpha = (0.35 + 0.3 * Math.sin(now / 900 + m.phase)) * Math.min(1, m.life)
      ctx.fillStyle = "#ffe2a0"
      ctx.beginPath()
      ctx.arc(m.x, m.y, m.r, 0, 7)
      ctx.fill()
    }
    this.frame = requestAnimationFrame(this.tick)
  }
  stop() {
    cancelAnimationFrame(this.frame)
    this.size.disconnect()
    this.view.disconnect()
  }
}
