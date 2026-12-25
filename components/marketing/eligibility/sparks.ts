/** Gold sparks: off the bolts as they land, out of the doorway, and off the pen. */
type Spark = { x: number; y: number; vx: number; vy: number; r: number; life: number; full: number }

export class Sparks {
  private ctx: CanvasRenderingContext2D
  private sparks: Spark[] = []
  private raf = 0
  private last = 0

  constructor(private canvas: HTMLCanvasElement) {
    this.ctx = canvas.getContext("2d")!
  }

  /** x and y are places on the screen. */
  burst(x: number, y: number, count: number, speed: number, life = 0.7) {
    if (matchMedia("(prefers-reduced-motion: reduce)").matches) return
    const box = this.canvas.getBoundingClientRect()
    const dpr = Math.min(2, devicePixelRatio)
    if (this.canvas.width !== Math.round(box.width * dpr) || this.canvas.height !== Math.round(box.height * dpr)) {
      this.canvas.width = Math.round(box.width * dpr)
      this.canvas.height = Math.round(box.height * dpr)
    }
    this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0)
    for (let i = 0; i < count; i++) {
      const angle = Math.random() * Math.PI * 2
      const pace = speed * (0.2 + Math.random() ** 2)
      const full = life * (0.5 + Math.random() * 0.8)
      this.sparks.push({ x: x - box.left, y: y - box.top, vx: Math.cos(angle) * pace, vy: Math.sin(angle) * pace - speed * 0.2, r: 0.6 + Math.random() * 1.7, life: full, full })
    }
    if (!this.raf) {
      this.last = performance.now()
      this.raf = requestAnimationFrame(this.tick)
    }
  }

  private tick = (now: number) => {
    const dt = Math.min(0.05, (now - this.last) / 1000)
    this.last = now
    this.ctx.clearRect(0, 0, this.canvas.width, this.canvas.height)
    this.sparks = this.sparks.filter((spark) => (spark.life -= dt) > 0)
    for (const spark of this.sparks) {
      const drag = 0.08 ** dt
      spark.vx *= drag
      spark.vy = spark.vy * drag + 130 * dt
      spark.x += spark.vx * dt
      spark.y += spark.vy * dt
      this.ctx.globalAlpha = Math.min(1, (spark.life / spark.full) * 1.6)
      this.ctx.fillStyle = spark.life / spark.full > 0.6 ? "#fff3cf" : "#f3bf58"
      this.ctx.beginPath()
      this.ctx.arc(spark.x, spark.y, spark.r, 0, 7)
      this.ctx.fill()
    }
    this.raf = this.sparks.length ? requestAnimationFrame(this.tick) : 0
  }

  stop() {
    cancelAnimationFrame(this.raf)
  }
}
