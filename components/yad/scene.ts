import { FRAGMENT, VERTEX } from "./shader"
import {
  DOOR_PLATE,
  GOLD,
  LAMPS,
  RANGE,
  SWAY,
  WATER,
  picture,
  pictureFile,
  type PictureName,
  type Way,
} from "./pictures"

export type Step =
  | "land"
  | "place"
  | "live"
  | "kind"
  | "many"
  | "site"
  | "addr"
  | "form"
  | "done"
  | "ab1"
  | "ab2"
  | "ab3"

export interface SceneHost {
  root: HTMLElement
  /** The screen the page opens on, and its picture. */
  first: { step: Step; picture: PictureName }
  /** The detail to fly through in the outer picture. Depends on the answer. */
  way: (outer: PictureName) => Way
  /** The new screen can be read now. */
  onEnter: (step: Step) => void
  /** The flight is over and taps are welcome again. */
  onRest: (step: Step) => void
  houseNumber: () => string
  /** How many people stand in the last picture. */
  people: () => number
}

/** Where a picture sits: x, y is the screen spot of its center, r is pixels per unit. */
interface Camera {
  x: number
  y: number
  r: number
}
interface Rest extends Camera {
  picture: PictureName
  panel: number
  sun: number
}
interface View {
  r: number
  x: number
  y: number
}
interface Flight {
  inward: boolean
  outer: Rest
  inner: Rest
  magnify: number
  way: Way
  a: View
  b: View
  qx: number
  qy: number
  fx: number
  fy: number
}

/** How far past the screen the way in has grown when a flight ends. */
const REACH = 3.7
const MAX_TEXTURES = 5
/** Seconds to wait for a late picture before showing the question without it. */
const PATIENCE = 0.7
/** Share of a flight after which the next question can be read. */
const READABLE = 0.62
const DISSOLVE = 0.42

const clamp = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const mix = (a: number, b: number, t: number) => a + (b - a) * t
const part = (t: number, a: number, b: number) => clamp((t - a) / (b - a))
const smooth = (x: number, a: number, b: number) => {
  const t = part(x, a, b)
  return t * t * (3 - 2 * t)
}
const inOut = (x: number) => x * x * x * (x * (6 * x - 15) + 10)
const out = (x: number) => 1 - Math.pow(1 - x, 3)
/** A steady zoom with soft ends. */
const glide = (u: number) => {
  const a = 0.16
  if (u < a) return (u * u) / (2 * a * (1 - a))
  if (u > 1 - a) return 1 - ((1 - u) * (1 - u)) / (2 * a * (1 - a))
  return (u - a / 2) / (1 - a)
}
const rgb = (hex: string) => [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255)
/** The evening light, as the shader applies it to paper. */
const evening = (hex: string) => rgb(hex).map((v, i) => v * [0.8, 0.81, 0.87][i])
const SUNNY: readonly PictureName[] = ["start", "where", "manhattan", "brooklyn", "shore"]

export function createScene(host: SceneHost) {
  const { root } = host
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const canvas = $<HTMLCanvasElement>("[data-scene]")
  const overlay = $<HTMLCanvasElement>("[data-overlay]")
  const still = $<HTMLElement>("[data-still]")
  const stillArt = still.firstElementChild as HTMLElement
  const pen = overlay.getContext("2d")!
  const gl = canvas.getContext("webgl2", { antialias: false, alpha: false, powerPreference: "high-performance" })
  const calm = matchMedia("(prefers-reduced-motion: reduce)")
  const life = new AbortController()
  const displayFont = getComputedStyle($("h1")).fontFamily

  // "still" shows a fixed image of each picture: until the artwork arrives, and
  // for good on devices that can't draw the moving one.
  let mode: "still" | "moving" = "still"
  let drawable = false
  let hopeless = !gl
  let W = innerWidth
  let H = innerHeight
  let density = 1
  let quality = 1

  let step: Step = host.first.step
  let next: Step | null = null
  let shown: PictureName = host.first.picture
  let target: PictureName = shown
  let wanted: PictureName = shown
  let holding = false
  let clock = 0
  let since = 0
  let started = 0
  let seconds = 0
  let entered = false
  let from: Rest
  let to: Rest
  let flight: Flight | null = null
  let done: (() => void) | null = null
  let timers: [number, () => void][] = []
  const atRest: (() => void)[] = []
  /** The last frame, kept on top while it fades. Only for the simple change. */
  let dissolving = false
  const before = document.createElement("canvas")

  let cam: Camera = { x: 0, y: 0, r: 1 }
  let panel = 0
  let words = 1
  let sun = 0
  let shine = -4
  let peopleSince = 0
  let pointerX = 0
  let pointerY = 0
  let driftX = 0
  let driftY = 0

  const moving = () => !calm.matches
  const wide = () => (W >= 900 && H > 560) || (W > H && W >= 640)
  const panelOf = (name: Step) => $(`[data-s=${name}] .pn`)

  // ── Artwork ────────────────────────────────────────────────────────────────
  const images = new Map<string, HTMLImageElement>()
  const loading = new Map<string, Promise<void>>()
  const textures = new Map<string, { texture: WebGLTexture; used: number }>()
  const uniforms: Record<string, WebGLUniformLocation | null> = {}

  function load(name: PictureName): Promise<void> {
    const file = pictureFile(name)
    let job = loading.get(file)
    if (!job) {
      const image = new Image()
      image.src = `/yad/${file}.webp`
      job = image.decode().then(
        () => {
          images.set(file, image)
          if (life.signal.aborted) return
          // A picture that missed its flight steps in once everything is still.
          if (!next && wanted === name && shown !== name && mode === "moving") settle(name)
        },
        () => {
          loading.delete(file)
        },
      )
      loading.set(file, job)
    }
    return job
  }
  const has = (name: PictureName) => images.has(pictureFile(name))

  function settle(name: PictureName) {
    shown = target = name
    resize(true)
  }

  function textureFor(name: PictureName): WebGLTexture {
    const file = pictureFile(name)
    const held = textures.get(file)
    if (held) {
      held.used = clock
      return held.texture
    }
    if (textures.size >= MAX_TEXTURES) {
      const oldest = [...textures]
        .filter(([key]) => key !== pictureFile(shown) && key !== pictureFile(target))
        .sort((a, b) => a[1].used - b[1].used)[0]
      gl!.deleteTexture(oldest[1].texture)
      textures.delete(oldest[0])
    }
    const texture = gl!.createTexture()!
    gl!.activeTexture(gl!.TEXTURE2)
    gl!.bindTexture(gl!.TEXTURE_2D, texture)
    // The channels are data, not color. Keep the browser from adjusting them.
    gl!.pixelStorei(gl!.UNPACK_COLORSPACE_CONVERSION_WEBGL, gl!.NONE)
    gl!.texImage2D(gl!.TEXTURE_2D, 0, gl!.RGB8, gl!.RGB, gl!.UNSIGNED_BYTE, images.get(file)!)
    gl!.generateMipmap(gl!.TEXTURE_2D)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_MIN_FILTER, gl!.LINEAR_MIPMAP_LINEAR)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_S, gl!.CLAMP_TO_EDGE)
    gl!.texParameteri(gl!.TEXTURE_2D, gl!.TEXTURE_WRAP_T, gl!.CLAMP_TO_EDGE)
    textures.set(file, { texture, used: clock })
    return texture
  }

  let program: WebGLProgram | null = null
  let triangle: WebGLBuffer | null = null
  function prepare(): boolean {
    if (!gl || gl.isContextLost()) return false
    const compile = (type: number, source: string) => {
      const shader = gl.createShader(type)!
      gl.shaderSource(shader, source)
      gl.compileShader(shader)
      return shader
    }
    program = gl.createProgram()!
    const parts = [compile(gl.VERTEX_SHADER, VERTEX), compile(gl.FRAGMENT_SHADER, FRAGMENT)]
    parts.forEach((shader) => gl.attachShader(program!, shader))
    gl.linkProgram(program)
    parts.forEach((shader) => gl.deleteShader(shader))
    if (!gl.getProgramParameter(program, gl.LINK_STATUS)) return false
    gl.useProgram(program)
    triangle = gl.createBuffer()
    gl.bindBuffer(gl.ARRAY_BUFFER, triangle)
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW)
    const corner = gl.getAttribLocation(program, "p")
    gl.enableVertexAttribArray(corner)
    gl.vertexAttribPointer(corner, 2, gl.FLOAT, false, 0, 0)
    const count = gl.getProgramParameter(program, gl.ACTIVE_UNIFORMS) as number
    for (let i = 0; i < count; i++) {
      const { name } = gl.getActiveUniform(program, i)!
      uniforms[name.replace("[0]", "")] = gl.getUniformLocation(program, name)
    }
    gl.uniform1i(uniforms.uX, 0)
    gl.uniform1i(uniforms.uY, 1)
    return true
  }

  // ── Where pictures rest ────────────────────────────────────────────────────
  function rest(name: Step): Rest {
    const base = { picture: name === step && !next ? shown : target, sun: name === "done" ? 1 : 0 }
    if (wide()) {
      const edge = W * (W >= 900 ? 0.485 : 0.56)
      const r = Math.max((W - edge) / 2 / 1.06, H / 2.7)
      return { ...base, panel: edge, x: (edge + H * 0.06 + W) / 2, y: H * 0.5 - (name === "done" ? 0.02 * r : 0), r }
    }
    const heading = $(".land .hd")
    const form = name === "form" || name === "addr"
    const top = name === "land" ? heading.offsetTop + heading.offsetHeight + 6 : form ? 58 : 62
    const edge = panelOf(name).offsetTop - 16
    const about = name === "ab2" || name === "ab3"
    const units = { land: 1.4, form: 1.36, addr: 1.3, ab1: 1.5 }[name as string] ?? (about ? 1.62 : 1.75)
    const r = clamp((edge - top) / units, W / 2 / (name === "ab1" ? 1.95 : 1.24), W / 2 / 0.94)
    return { ...base, panel: edge, x: W / 2, y: edge - 0.77 * r, r }
  }

  /**
   * The outer picture holds the inner one inside a small detail. Write both ends
   * of the flight in the outer picture's units, then zoom about the one point
   * that stays still on the screen.
   */
  function plan(f: Rest, g: Rest): Flight | null {
    if (f.picture === g.picture) return null
    const inward = picture(g.picture).depth > picture(f.picture).depth
    const outer = inward ? f : g
    const inner = inward ? g : f
    const way = host.way(outer.picture)
    const magnify = REACH / way[3]
    const a = { r: outer.r, x: outer.x, y: -outer.y }
    const b = {
      r: inner.r * magnify,
      x: inner.x - way[1] * inner.r * magnify,
      y: -inner.y - way[2] * inner.r * magnify,
    }
    const qx = (b.x - a.x) / (a.r - b.r)
    const qy = (b.y - a.y) / (a.r - b.r)
    return { inward, outer, inner, magnify, way, a, b, qx, qy, fx: a.r * qx + a.x, fy: a.r * qy + a.y }
  }

  function place(u: number) {
    const e = inOut(u)
    cam = {
      x: mix(from.x, to.x, e),
      y: mix(from.y, to.y, e),
      r: Math.exp(mix(Math.log(from.r), Math.log(to.r), e)),
    }
    sun = mix(from.sun, to.sun, out(u))
    panel = flight ? (u < 0.5 ? from.panel : to.panel) : mix(from.panel, to.panel, e)
    words = flight ? 1 - smooth(u, 0.02, 0.2) + smooth(u, READABLE - 0.16, READABLE + 0.06) : 1
  }

  // ── Drawing ────────────────────────────────────────────────────────────────
  /** Small movements of the four layers: x, y, and how much the water rolls. */
  function sway(name: PictureName, weight: number): Float32Array {
    const layers = new Float32Array(16)
    if (!moving()) return layers
    const { motion, depth } = picture(name)
    const set = (layer: number, x: number, y = 0, roll = 0) => layers.set([x, y, 0, roll], layer * 4)
    const indoors = motion & (LAMPS | RANGE | GOLD) || name === "inside" || name === "door"
    if (!indoors) set(3, Math.sin(clock * 0.13 + depth) * 0.1 + Math.sin(clock * 0.05) * 0.05)
    if (motion & WATER) set(0, Math.sin(clock * 0.35) * 0.035 * weight, 0, weight)
    if (motion & SWAY) set(0, (Math.sin(clock * 0.9) * 0.01 + Math.sin(clock * 2.1) * 0.003) * weight)
    if (motion & LAMPS) set(2, Math.sin(clock * 1.1) * 0.03)
    if (name === "inside") set(2, Math.sin(clock * 0.8) * 0.012)
    if (motion & RANGE) {
      set(2, Math.sin(clock * 0.9) * 0.01 * weight)
      set(0, 0, Math.sin(clock * 1.2) * 0.006)
    }
    if (motion & GOLD) set(1, 0, Math.sin(clock * 1.7) * 0.014 * weight)
    return layers
  }
  function sunIn(name: PictureName): [number, number] {
    if (name === "start") return [-0.02, 0.3]
    if (name === "inside") return [mix(-0.02, 0.12, sun), 0.24]
    if (name === "shore") return [mix(-0.16, 0.18, sun), mix(0.3, 0.36, sun)]
    return [mix(0.02, 0.3, sun), mix(0.3, 0.4, sun)]
  }

  function drawPicture(u: number) {
    if (!gl) return
    let outer = shown
    let inner: PictureName | null = null
    let scale = cam.r * mix(1.12, 1, moving() ? out(part(since, 0, 2.2)) : 1)
    let x = cam.x
    let y = -cam.y
    let magnify = 1
    let fade = 0
    let rim = 0
    let nearOuter = 0
    let nearInner = 0
    let calmOuter = 1
    let calmInner = 1
    let way: Way = [0, 0, 0, 1, 1, 3]
    if (flight && next) {
      const e = glide(flight.inward ? u : 1 - u)
      outer = flight.outer.picture
      inner = flight.inner.picture
      way = flight.way
      scale = Math.exp(mix(Math.log(flight.a.r), Math.log(flight.b.r), e))
      x = flight.fx - scale * flight.qx
      y = flight.fy - scale * flight.qy
      const opening = scale * way[3]
      const closed = flight.a.r * way[3]
      fade = smooth(opening, Math.max(W * 0.045, closed * 1.12), Math.max(W * 0.24, closed * 1.9))
      rim = picture(outer).motion & GOLD ? 0 : smooth(e, 0.05, 0.2)
      magnify = flight.magnify * Math.pow(1.2 / REACH, 1 - smooth(e, 0.3, 1))
      nearOuter = Math.tanh(Math.log(scale / flight.a.r) * 0.55) * 1.9
      nearInner = Math.tanh(Math.log(scale / flight.b.r) * 0.7) * 1.15
      calmOuter = 1 - smooth(e, 0, 0.25)
      calmInner = smooth(e, 0.75, 1)
    }
    const second = inner ?? outer
    const P = picture(outer)
    const Q = picture(second)
    const textureA = textureFor(outer)
    const textureB = textureFor(second)
    gl.activeTexture(gl.TEXTURE0)
    gl.bindTexture(gl.TEXTURE_2D, textureA)
    gl.activeTexture(gl.TEXTURE1)
    gl.bindTexture(gl.TEXTURE_2D, textureB)
    const colors = (list: readonly string[]) => new Float32Array(list.flatMap(rgb))
    const U = uniforms
    const drift = moving() ? 1 : 0
    gl.viewport(0, 0, canvas.width, canvas.height)
    gl.uniform2f(U.uR, canvas.width, canvas.height)
    gl.uniform2f(U.uC, x * density, canvas.height + y * density)
    gl.uniform1f(U.uS, scale * density)
    gl.uniform2f(U.uPc, way[1], way[2])
    gl.uniform3f(U.uPs, way[3], way[4], way[0])
    gl.uniform1f(U.uM, magnify)
    gl.uniform1f(U.uFade, fade)
    gl.uniform1f(U.uRim, rim)
    gl.uniform1f(U.uT, moving() ? clock : 3)
    gl.uniform1f(U.uGl, shine)
    gl.uniform2f(
      U.uOff,
      (driftX * 0.16 + Math.sin(clock * 0.31) * 0.1 * drift) * calmOuter,
      (driftY * 0.1 + Math.cos(clock * 0.24) * 0.03 * drift) * calmOuter,
    )
    gl.uniform1iv(U.uSc, [P.motion, Q.motion])
    gl.uniform1i(U.uPl, way[5])
    gl.uniform3fv(U.uK, colors([...P.paper, ...Q.paper]))
    gl.uniform3fv(U.uQ, colors([...P.detail, ...Q.detail]))
    gl.uniform3fv(U.uSky, colors([...P.sky, ...Q.sky]))
    const motion = new Float32Array(32)
    motion.set(sway(outer, calmOuter))
    motion.set(sway(second, calmInner), 16)
    gl.uniform4fv(U.uMo, motion)
    gl.uniform2fv(U.uSun, [...sunIn(outer), ...sunIn(second)])
    gl.uniform3fv(U.uFp, [way[1], way[2], nearOuter, 0, -0.1, nearInner])
    gl.uniform1fv(U.uLit, [P.glow, Q.glow])
    gl.uniform2f(U.uWv, shade(u) * density, words)
    const paper = wide() ? rgb("#101E40") : evening(picture(u < 0.5 ? shown : target).paper[0])
    gl.uniform3fv(U.uPc3, paper)
    if (wide()) gl.uniform3f(U.uPan, 1, panel * density, density)
    else gl.uniform3f(U.uPan, 0, panel * density, 34 * density)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
  }

  /** How far down the soft shade behind the top bar reaches. Taller behind the first headline. */
  function shade(u: number) {
    if (wide()) return 120
    if (step !== "land" && next !== "land") return 104
    if (dissolving && next !== "land") return 104
    const heading = $(".land .hd")
    const here = !next || dissolving ? 1 : next === "land" ? smooth(u, 0.6, 1) : 1 - smooth(u, 0, 0.3)
    return mix(104, heading.offsetTop + heading.offsetHeight + 70, here)
  }

  function drawStill() {
    const swap = next && seconds ? part(clock, started, started + seconds) : 1
    const name = swap < 0.5 ? shown : target
    still.style.opacity = String(next && shown !== target ? Math.abs(swap * 2 - 1) : 1)
    still.style.inset = wide() ? `0 0 0 ${panel}px` : `0 0 ${Math.max(0, H - panel - 14)}px 0`
    const left = cam.x - cam.r * 1.5 - (wide() ? panel : 0)
    stillArt.style.transform = `translate(${left}px, ${cam.y - cam.r * 1.5}px)`
    stillArt.style.width = stillArt.style.height = `${cam.r * 3}px`
    if (stillArt.dataset.name !== name) {
      stillArt.dataset.name = name
      stillArt.style.backgroundImage = `url(/yad/stills/${pictureFile(name)}.webp)`
      root.style.setProperty("--ground", picture(name).paper[0])
    }
  }

  // ── Their house number, their group, birds and gold leaf ───────────────────
  function drawPlate() {
    const number = host.houseNumber()
    if (!number || next || shown !== "door") return
    const near = mode === "moving" ? 0.17 * cam.r : 0
    const drift = moving() ? 1 : 0
    pen.save()
    pen.fillStyle = "#14254A"
    pen.font = `600 ${Math.round(cam.r * 0.075)}px ${displayFont}`
    pen.textAlign = "center"
    pen.textBaseline = "middle"
    pen.fillText(
      number,
      cam.x + DOOR_PLATE[0] * cam.r + (Math.sin(clock * 0.31) * 0.1 * drift + driftX * 0.16) * near,
      cam.y - DOOR_PLATE[1] * cam.r + cam.r * 0.004 - (Math.cos(clock * 0.24) * 0.03 * drift + driftY * 0.1) * near,
    )
    pen.restore()
  }

  /** Height and hair for up to five people, seen from behind. */
  const PEOPLE = [
    [1, 0],
    [0.94, 1],
    [0.8, 2],
    [1.03, 3],
    [0.9, 0],
  ] as const
  function person(x: number, y: number, s: number, hair: number): Path2D[] {
    const head = y - 0.86 * s
    const shape = (draw: (p: Path2D) => void) => {
      const p = new Path2D()
      draw(p)
      return p
    }
    const parts = [
      shape((p) => p.arc(x, head, 0.088 * s, 0, 7)),
      shape((p) => p.rect(x - 0.036 * s, head + 0.05 * s, 0.072 * s, 0.12 * s)),
      shape((p) => {
        p.moveTo(x - 0.036 * s, head + 0.13 * s)
        p.bezierCurveTo(x - 0.12 * s, head + 0.145 * s, x - 0.2 * s, head + 0.16 * s, x - 0.215 * s, head + 0.3 * s)
        p.lineTo(x - 0.2 * s, y + 0.2 * s)
        p.lineTo(x + 0.2 * s, y + 0.2 * s)
        p.lineTo(x + 0.215 * s, head + 0.3 * s)
        p.bezierCurveTo(x + 0.2 * s, head + 0.16 * s, x + 0.12 * s, head + 0.145 * s, x + 0.036 * s, head + 0.13 * s)
      }),
    ]
    if (hair === 1)
      parts.push(
        shape((p) => {
          p.moveTo(x - 0.092 * s, head)
          p.bezierCurveTo(x - 0.1 * s, head - 0.13 * s, x + 0.1 * s, head - 0.13 * s, x + 0.092 * s, head)
          p.lineTo(x + 0.105 * s, head + 0.17 * s)
          p.quadraticCurveTo(x, head + 0.22 * s, x - 0.105 * s, head + 0.17 * s)
        }),
      )
    if (hair === 2) parts.push(shape((p) => p.arc(x, head - 0.105 * s, 0.045 * s, 0, 7)))
    if (hair === 3)
      parts.push(
        shape((p) => {
          p.moveTo(x - 0.097 * s, head)
          p.bezierCurveTo(x - 0.09 * s, head - 0.13 * s, x + 0.09 * s, head - 0.13 * s, x + 0.097 * s, head)
        }),
      )
    return parts
  }
  function drawPeople() {
    const rise = moving() ? out(part(clock - peopleSince, 0.55, 1.9)) : 1
    if (rise <= 0) return
    const count = host.people()
    const side = wide()
    const r = cam.r * (side ? 1.02 : 0.66)
    const gap = r * (count > 3 ? 0.31 : 0.42)
    const ground = side ? H + r * 0.02 : panel + r * 0.1
    const middle = cam.x + (side ? r * 0.03 : 0)
    pen.save()
    if (side) {
      pen.beginPath()
      pen.rect(panel + H * 0.045, 0, W, H)
      pen.clip()
    }
    const line = Array.from({ length: count }, (_, i) => ({
      i,
      x: middle + (i - (count - 1) / 2) * gap,
      size: PEOPLE[i % 5][0],
      hair: PEOPLE[i % 5][1],
    })).sort((a, b) => b.size - a.size)
    for (const { i, x, size, hair } of line) {
      const s = r * size
      const y = ground + (1 - rise) * r * (0.9 + i * 0.12) + (moving() ? Math.sin(clock * 1.1 + i) * r * 0.004 : 0)
      const parts = person(x, y, s, hair)
      const edge = Math.max(1.3, r * 0.011)
      const head = y - 0.86 * s
      const light = pen.createLinearGradient(0, head - 0.15 * s, 0, head + 0.5 * s)
      light.addColorStop(0, "#F2B877")
      light.addColorStop(0.45, "#B98264")
      light.addColorStop(1, "#0C1734")
      pen.fillStyle = light
      parts.forEach((p) => pen.fill(p))
      pen.save()
      pen.translate(x, head + edge)
      pen.scale(1 - (edge * 2) / (s * 0.42), 1)
      pen.translate(-x, -head)
      pen.fillStyle = "#0C1734"
      parts.forEach((p) => pen.fill(p))
      pen.restore()
    }
    if (!side) {
      // Let their feet sink into the paper that holds the words.
      const paper = evening(picture(shown).paper[0])
        .map((v) => Math.round(v * 255))
        .join()
      const fade = pen.createLinearGradient(0, panel - r * 0.1, 0, panel + r * 0.16)
      fade.addColorStop(0, `rgba(${paper},0)`)
      fade.addColorStop(1, `rgba(${paper},1)`)
      pen.fillStyle = fade
      pen.fillRect(0, panel - r * 0.1, W, r * 0.62)
    }
    pen.restore()
  }

  interface Bird {
    x: number
    y: number
    size: number
    beat: number
    speed: number
    seen: number
  }
  interface Leaf {
    x: number
    y: number
    vx: number
    vy: number
    size: number
    turn: number
    spin: number
    age: number
    life: number
  }
  let flock: Bird[] = []
  let leaves: Leaf[] = []
  let nextBirds = 2.5
  let overlayClock = 0
  function addBirds(count: number) {
    for (let i = 0; i < count; i++)
      flock.push({
        x: -1.3 - i * 0.12 - Math.random() * 0.06,
        y: 0.52 + Math.random() * 0.2 - Math.abs(i - count / 2) * 0.05,
        size: 0.034 + Math.random() * 0.016,
        beat: Math.random() * 6,
        speed: 0.19 + Math.random() * 0.015,
        seen: 1,
      })
  }
  function drawOverlay() {
    const dt = clamp(clock - overlayClock, 0, 0.05)
    overlayClock = clock
    pen.setTransform(density, 0, 0, density, 0, 0)
    pen.clearRect(0, 0, W, H)
    if (dissolving && next) {
      const u = clamp((clock - started) / seconds)
      pen.globalAlpha = 1 - u * u * (3 - 2 * u)
      pen.drawImage(before, 0, 0, W, H)
      pen.globalAlpha = 1
    }
    if (moving() && !next && (nextBirds -= dt) < 0) {
      nextBirds = 9 + Math.random() * 5
      if (SUNNY.includes(shown)) addBirds(4 + Math.floor(Math.random() * 3))
    }
    if (flock.length) {
      pen.save()
      if (wide()) {
        pen.beginPath()
        pen.rect(panel + H * 0.06, 0, W, H)
        pen.clip()
      }
      pen.lineCap = pen.lineJoin = "round"
      pen.strokeStyle = "#0F1C3C"
      for (const bird of flock) {
        if (next) bird.seen -= dt * 5
        bird.x += bird.speed * dt
        bird.y += Math.sin(clock * 0.8 + bird.beat) * 0.0006
        const s = bird.size * cam.r
        const x = cam.x + bird.x * cam.r
        const y = cam.y - bird.y * cam.r
        const wing = Math.sin(clock * 7 + bird.beat) * 0.55
        pen.globalAlpha = Math.max(0, bird.seen)
        pen.lineWidth = Math.max(1.4, s * 0.16)
        pen.beginPath()
        pen.moveTo(x - s, y - s * wing)
        pen.quadraticCurveTo(x - s * 0.45, y - s * (0.35 + wing * 0.5), x, y)
        pen.quadraticCurveTo(x + s * 0.45, y - s * (0.35 + wing * 0.5), x + s, y - s * wing)
        pen.stroke()
      }
      pen.restore()
      flock = flock.filter((bird) => bird.x < 1.6 && bird.seen > 0)
    }
    if (step === "addr") drawPlate()
    if ((step === "done" && !next) || (next === "done" && step === "form")) drawPeople()
    leaves = leaves.filter((leaf) => (leaf.age += dt) < leaf.life)
    for (const leaf of leaves) {
      leaf.vx *= 1 - 1.5 * dt
      leaf.vy = leaf.vy * (1 - 1.5 * dt) + 80 * dt
      leaf.x += leaf.vx * dt + Math.sin(leaf.age * 4 + leaf.turn) * 0.35
      leaf.y += leaf.vy * dt
      leaf.turn += leaf.spin * dt
      const face = Math.cos(leaf.turn * 1.7)
      pen.save()
      pen.translate(leaf.x, leaf.y)
      pen.rotate(leaf.turn)
      pen.scale(1, Math.max(0.12, Math.abs(face)))
      pen.globalAlpha = Math.min(1, (leaf.life - leaf.age) * 2)
      pen.fillStyle = face > 0.3 ? "#FFE6AE" : face > -0.3 ? "#DDA94B" : "#A97421"
      pen.fillRect(-leaf.size / 2, -leaf.size / 2, leaf.size, leaf.size * 0.8)
      pen.restore()
    }
  }

  function draw() {
    driftX += (pointerX - driftX) * 0.06
    driftY += (pointerY - driftY) * 0.06
    const u = next ? (seconds ? clamp((clock - started) / seconds) : 1) : 0
    if (mode === "moving") drawPicture(u)
    else drawStill()
    drawOverlay()
  }

  // ── Time ───────────────────────────────────────────────────────────────────
  let frame = 0
  let last = 0
  let frames = 0
  let slow = 0
  function advance(dt: number) {
    clock += dt
    since += dt
    shine += dt * 1.7
    if (next && !holding) {
      const u = seconds ? clamp((clock - started) / seconds) : 1
      place(u)
      if (!entered && u >= (flight ? READABLE : dissolving ? 0.3 : 0.5)) {
        entered = true
        host.onEnter(next)
      }
      if (u >= 1) {
        step = next
        shown = target
        next = null
        flight = null
        dissolving = false
        words = 1
        const after = done
        done = null
        after?.()
        if (wanted !== shown && has(wanted) && mode === "moving") settle(wanted)
        host.onRest(step)
        atRest.splice(0).forEach((run) => run())
      }
    }
    const due = timers.filter(([when]) => when <= clock)
    timers = timers.filter(([when]) => when > clock)
    due.forEach(([, run]) => run())
    draw()
  }
  function tick(now: number) {
    frame = 0
    const dt = Math.min(0.05, (now - last) / 1000 || 0.016)
    last = now
    advance(dt)
    // Lower the sharpness, never the smoothness, on slower phones.
    if (moving() && mode === "moving" && ++frames > 25) {
      slow = slow * 0.94 + (dt > 0.024 ? 0.06 : 0)
      if (slow > 0.55 && quality > 0.5) {
        quality *= 0.82
        slow = frames = 0
        resize(true)
      }
    }
    if (!document.hidden && (moving() || next || timers.length)) wake()
  }
  function wake() {
    if (!frame && !life.signal.aborted) frame = requestAnimationFrame(tick)
  }
  function after(delay: number, run: () => void) {
    if (!delay) return run()
    timers.push([clock + delay, run])
    wake()
  }

  function resize(force = false) {
    // A phone keyboard changes the height. Leave the picture alone while typing.
    const field = document.activeElement
    const typing =
      field instanceof HTMLSelectElement || (field instanceof HTMLInputElement && field.type !== "checkbox")
    if (!force && typing && innerWidth === W) return
    W = innerWidth
    H = innerHeight
    density = Math.min(devicePixelRatio || 1, 2) * quality
    for (const surface of [canvas, overlay]) {
      surface.width = Math.round(W * density)
      surface.height = Math.round(H * density)
    }
    const spot = rest(next ?? step)
    if (next && !holding) {
      to = spot
      if (flight) flight = plan(from, to)
      else if (dissolving) {
        from = to
        place(1)
      }
    } else if (!next) {
      from = to = spot
      place(1)
    }
    draw()
    wake()
  }

  function fallBack() {
    mode = "still"
    drawable = false
    hopeless = true
    root.classList.add("is-still")
    draw()
  }

  const on = <K extends keyof WindowEventMap>(type: K, run: (event: WindowEventMap[K]) => void) =>
    addEventListener(type, run, { signal: life.signal, passive: true })
  on("resize", () => resize())
  on("pointermove", (event) => {
    pointerX = (event.clientX / W) * 2 - 1
    pointerY = 1 - (event.clientY / H) * 2
  })
  on("deviceorientation", (event) => {
    if (event.gamma == null || event.beta == null) return
    pointerX = clamp(event.gamma / 26, -1, 1)
    pointerY = clamp((45 - event.beta) / 26, -1, 1)
  })
  document.addEventListener(
    "visibilitychange",
    () => {
      last = performance.now()
      wake()
    },
    { signal: life.signal },
  )
  calm.addEventListener("change", wake, { signal: life.signal })
  canvas.addEventListener(
    "webglcontextlost",
    (event) => {
      event.preventDefault()
      fallBack()
    },
    { signal: life.signal },
  )

  resize(true)
  last = performance.now()
  // The questions work from the first frame. The moving picture joins when ready.
  load(shown).then(() => {
    if (life.signal.aborted) return
    drawable = has(host.first.picture) && prepare()
    if (!drawable) {
      hopeless = true
      return
    }
    const join = () => {
      if (!drawable) return
      if (next || !has(shown)) {
        load(shown).then(() => after(0.2, join))
        return
      }
      mode = "moving"
      since = 0
      root.classList.remove("is-still")
      wake()
    }
    join()
  })

  return {
    after,
    /** Draw once more, for when nothing is moving. */
    refresh: wake,
    /** Fetch the pictures a visitor may need next. */
    prefetch(names: PictureName[]) {
      if (!hopeless) names.forEach((name) => void load(name))
    },
    busy: () => next !== null,
    /** The screen on show can be answered, even while its picture settles. */
    open: () => next === null || entered,
    /** Run after a moment, once the picture is still. */
    soon(delay: number, run: () => void) {
      after(delay, () => {
        if (next) atRest.push(run)
        else run()
      })
    },
    /** The words on the first screen changed size. */
    measure: () => resize(true),
    step: () => step,
    fly(name: Step, art: PictureName, options: { seconds?: number; simple?: boolean; done?: () => void } = {}) {
      if (next) return
      // Keep the last frame, to fade it over the next picture.
      const keep = Boolean(options.simple) && moving() && mode === "moving"
      if (keep) {
        before.width = canvas.width
        before.height = canvas.height
        const copy = before.getContext("2d")!
        draw()
        copy.drawImage(canvas, 0, 0)
        copy.drawImage(overlay, 0, 0)
      }
      from = { ...rest(step), ...cam }
      next = name
      wanted = art
      target = art
      entered = false
      done = options.done ?? null
      shine = -2.6
      const begin = () => {
        holding = false
        // Too slow to arrive: keep the picture they have and show the question.
        if (mode === "moving" && !has(art)) target = shown
        to = rest(name)
        if (keep && mode === "moving") return dissolve()
        flight = options.simple ? null : plan(from, to)
        started = clock
        const length = flight ? mix(0.95, 1.25, part(Math.log(flight.magnify), 2.5, 4.9)) : 0.6
        seconds = moving() ? (mode === "still" ? 0.45 : (options.seconds ?? length)) : 0
        if (name === "done") peopleSince = clock
        if (mode === "moving") textureFor(target)
        place(0)
        wake()
      }
      const dissolve = () => {
        dissolving = true
        shown = target
        from = to
        flight = null
        started = clock
        seconds = DISSOLVE
        since = 0.9
        place(1)
        wake()
      }
      if (mode === "still" || has(art)) return begin()
      holding = true
      let waiting = true
      const go = () => {
        if (!waiting || life.signal.aborted) return
        waiting = false
        begin()
      }
      load(art).then(go)
      after(PATIENCE, go)
    },
    celebrate() {
      shine = -2.2
      if (!moving()) return
      for (let i = 0; i < 80; i++) {
        const angle = Math.random() * Math.PI * 2
        const speed = 60 + Math.random() * 320
        leaves.push({
          x: cam.x + Math.cos(angle) * cam.r * 0.4,
          y: cam.y - cam.r * 0.3 + Math.sin(angle) * cam.r * 0.4,
          vx: Math.cos(angle) * speed,
          vy: Math.sin(angle) * speed - 60,
          size: 2 + Math.random() * 4.5,
          turn: Math.random() * 6,
          spin: (Math.random() - 0.5) * 9,
          age: 0,
          life: 1.6 + Math.random() * 2,
        })
      }
      if (SUNNY.includes(shown)) addBirds(7)
      nextBirds = 12
    },
    destroy() {
      life.abort()
      cancelAnimationFrame(frame)
      if (!gl) return
      textures.forEach(({ texture }) => gl.deleteTexture(texture))
      textures.clear()
      gl.deleteBuffer(triangle)
      gl.deleteProgram(program)
    },
  }
}

export type Scene = ReturnType<typeof createScene>
