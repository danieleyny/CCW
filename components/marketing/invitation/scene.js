import { shader } from "./shader"

// The scene only decorates existing, server-rendered content.
export function mount(root, sealed) {
  const controller = new AbortController()
  const listen = (target, name, fn) =>
    target.addEventListener(name, fn, { signal: controller.signal })
  const $ = (i) => root.querySelector("#" + i),
    cv = $("gl"),
    RM = matchMedia("(prefers-reduced-motion: reduce)")
  const HEAD = ["Full concierge,", "from first form to", "final interview."],
    HEADW = ["Full concierge, from first form", "to final interview."]
  const cl = (x, a = 0, b = 1) => Math.min(b, Math.max(a, x)),
    mix = (a, b, t) => a + (b - a) * t
  const seg = (t, a, b) => cl((t - a) / (b - a)),
    io = (x) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2),
    out = (x) => 1 - (1 - x) ** 4,
    sm = (x) => x * x * (3 - 2 * x)
  const spring = (x) =>
    x <= 0
      ? 0
      : 1 - Math.exp(-5.2 * x) * (Math.cos(4.1 * x) + 0.9 * Math.sin(4.1 * x)) // settles with one soft overshoot
  let gl,
    U = {},
    L = {},
    tex = {},
    W,
    H,
    dpr = 1,
    phase = "intro",
    t = 0,
    last = 0,
    rate = 1,
    face = sealed ? "paid" : "face",
    px = 0,
    py = 0,
    tx = 0,
    ty = 0,
    clock = 0,
    slow = 0,
    dead = false,
    raf = 0

  /* ---------- layout: the page's own HTML decides where everything sits; the scene is drawn to match ---------- */
  function layout() {
    W = root.clientWidth
    H = root.clientHeight
    const small = W < 700
    const cw = small
      ? Math.min(W - 54, 360, H * 0.58)
      : Math.min(W * 0.62, H * 0.66, 640)
    let top = small ? cl(H * 0.115, 70, 108) : cl(H * 0.075, 56, 90),
      X = small ? Math.min(cw * 0.5 + 24, W / 2 - 5) : cw * 0.5 + 62
    const law = $("law")
    law.style.maxWidth = X * 2 - 20 + "px"
    law.style.margin = "0 auto"
    const lh = law.offsetHeight,
      bot = small ? 20 : 34
    const notch = small ? 34 : 58
    let mouth = H - bot - lh - notch - (small ? 26 : 44),
      vis = mouth - top
    const extra = small ? 0 : Math.max(0, vis - cw * 1.2)
    top += extra * 0.42
    mouth -= extra * 0.58
    vis -= extra
    for (const [id, hid, lines] of [
      ["face", "head", small ? HEAD : HEADW],
      ["paid", "head2", ["Thank you."]],
    ]) {
      const f = $(id)
      if (!f) continue
      const h = $(hid),
        a = f.querySelector(".amt")
      if (h.dataset.n !== lines.join()) {
        h.replaceChildren(
          ...lines.map((text) => {
            const span = document.createElement("span")
            span.textContent = text
            return span
          }),
        )
        h.dataset.n = lines.join()
      }
      const k = Math.min(1, vis / (cw * (small ? 1.42 : 1.02)))
      f.style.width = cw + "px"
      a.style.fontSize = cw * 0.262 * Math.max(k, 0.82) + "px"
      h.style.cssText = `font-size:${cw * (small ? 0.099 : 0.062) * Math.max(k, 0.8)}px;line-height:1.12;margin-top:${cw * 0.115 * k}px`
      a.style.paddingTop = cw * (small ? 0.3 : 0.2) * k * k + "px"
      if (id === "face") {
        const c = $("cta")
        c.style.height = Math.max(54, cw * (small ? 0.185 : 0.115) * k) + "px"
        c.style.marginTop = cw * 0.095 * k + "px"
        if (!small) {
          c.style.width = "66%"
          c.style.marginInline = "auto"
        } else {
          c.style.width = "100%"
          c.style.marginInline = ""
        }
        f.querySelector(".sub").style.marginTop = (small ? 2 : 8) + "px"
      }
    }
    const r = $("cta") || {}
    L = {
      small,
      cw,
      ch: vis + notch + 60,
      top,
      X,
      notch,
      mouth,
      eh: Math.max(X * 1.28, H - mouth + 30),
      fl: X * 0.93,
      law: mouth + notch + (small ? 14 : 22),
      btn: sealed
        ? [0, 0, 0, 0]
        : [r.offsetLeft, r.offsetTop, r.offsetWidth, r.offsetHeight],
    }
    L.eh0 = X * 1.28
    L.home = H * 0.5 - L.eh0 * 0.5 + L.fl * 0.24
    L.endY = Math.max(small ? 84 : 78, H * 0.36 - L.eh0 * 0.5)
    law.style.top = L.law + "px"
    if (sealed)
      $("end").style.top =
        Math.min(L.endY + L.eh0 + (small ? 34 : 38), H - 210) + "px"
  }

  /* ---------- textures ---------- */
  function blur(d, w, h, r) {
    // three box passes on one channel
    let a = d,
      b = new Float32Array(d.length)
    for (let q = 0; q < 3; q++) {
      for (let y = 0; y < h; y++) {
        let s = 0,
          o = y * w
        for (let x = -r; x <= r; x++) s += a[o + cl(x, 0, w - 1)]
        for (let x = 0; x < w; x++) {
          b[o + x] = s / (2 * r + 1)
          s += a[o + Math.min(w - 1, x + r + 1)] - a[o + Math.max(0, x - r)]
        }
      }
      for (let x = 0; x < w; x++) {
        let s = 0
        for (let y = -r; y <= r; y++) s += b[cl(y, 0, h - 1) * w + x]
        for (let y = 0; y < h; y++) {
          a[y * w + x] = s / (2 * r + 1)
          s +=
            b[Math.min(h - 1, y + r + 1) * w + x] -
            b[Math.max(0, y - r) * w + x]
        }
      }
    }
    return a
  }
  const canvas = (w, h) => {
    const c = document.createElement("canvas")
    c.width = w
    c.height = h
    return [c, c.getContext("2d", { willReadFrequently: true })]
  }
  const chan = (c, w, h) => {
    const d = c.getImageData(0, 0, w, h).data,
      o = new Float32Array(w * h)
    for (let i = 0; i < o.length; i++) o[i] = d[i * 4] / 255
    return o
  }
  function put(unit, name, src, w, h, rep) {
    gl.activeTexture(gl.TEXTURE0 + unit)
    const x = tex[name] || (tex[name] = gl.createTexture())
    gl.bindTexture(gl.TEXTURE_2D, x)
    if (src instanceof Uint8Array)
      gl.texImage2D(
        gl.TEXTURE_2D,
        0,
        gl.RGBA,
        w,
        h,
        0,
        gl.RGBA,
        gl.UNSIGNED_BYTE,
        src,
      )
    else
      gl.texImage2D(gl.TEXTURE_2D, 0, gl.RGBA, gl.RGBA, gl.UNSIGNED_BYTE, src)
    const m = rep ? gl.REPEAT : gl.CLAMP_TO_EDGE
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_S, m)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_WRAP_T, m)
    gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MAG_FILTER, gl.LINEAR)
    if (rep) {
      gl.generateMipmap(gl.TEXTURE_2D)
      gl.texParameteri(
        gl.TEXTURE_2D,
        gl.TEXTURE_MIN_FILTER,
        gl.LINEAR_MIPMAP_LINEAR,
      )
    } else gl.texParameteri(gl.TEXTURE_2D, gl.TEXTURE_MIN_FILTER, gl.LINEAR)
  }
  function rosette(c, x, y, rx, ry, a, k, n, rot) {
    c.beginPath()
    for (let i = 0; i <= 5200; i++) {
      const q = (i / 5200) * Math.PI * 2 * n,
        m = 1 + a * Math.cos(q * k)
      c.lineTo(x + rx * m * Math.cos(q + rot), y + ry * m * Math.sin(q + rot))
    }
    c.stroke()
  }
  function cardTex(id) {
    // R gold foil, G printed ink, B pressed height
    const f = $(id),
      s = Math.min(Math.max(dpr, 1.5) * 1.5, 2000 / L.ch, 1500 / L.cw),
      w = Math.round(L.cw * s),
      h = Math.round(L.ch * s),
      out8 = new Uint8Array(w * h * 4),
      am = f.querySelector(".amt")
    const line = (c, el, y, lh) => {
      const st = getComputedStyle(el)
      c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`
      c.textAlign = "center"
      c.textBaseline = "alphabetic"
      const m = c.measureText("$H"),
        A = m.fontBoundingBoxAscent || parseFloat(st.fontSize) * 0.9,
        D = m.fontBoundingBoxDescent || parseFloat(st.fontSize) * 0.3
      c.fillText(el.textContent, L.cw / 2, y + (lh - A - D) / 2 + A)
    }
    const fresh = () => {
      const [, c] = canvas(w, h)
      c.scale(s, s)
      c.fillStyle = c.strokeStyle = "#fff"
      return c
    }
    const pad = parseFloat(getComputedStyle(am).paddingTop),
      ay = am.offsetTop + pad,
      ah = am.offsetHeight - pad
    let c = fresh()
    line(c, am, ay, ah)
    c.lineWidth = 1.5
    const i = L.small ? 11 : 17
    c.beginPath()
    c.roundRect(i, i, L.cw - 2 * i, L.ch - 2 * i, 2)
    c.stroke()
    c.lineWidth = 0.7
    c.beginPath()
    c.roundRect(i + 4.5, i + 4.5, L.cw - 2 * i - 9, L.ch - 2 * i - 9, 1)
    c.stroke()
    const foil = chan(c, w, h)
    c = fresh()
    for (const l of f.querySelectorAll("h1 span,h2 span"))
      line(c, l, l.offsetTop, l.offsetHeight)
    const ink = chan(c, w, h)
    c = fresh()
    c.lineWidth = 1.15
    for (let j = 0; j < 3; j++)
      rosette(
        c,
        L.cw / 2,
        ay + ah / 2,
        L.cw * (0.345 - 0.02 * j),
        Math.min(L.cw * (L.small ? 0.345 : 0.25), (ay + ah / 2 - 34) / 1.13) -
          L.cw * 0.02 * j,
        0.13,
        40 / 11,
        11,
        0.05 * j,
      )
    c.globalCompositeOperation = "destination-out"
    c.lineWidth = L.cw * 0.035
    c.lineJoin = "round"
    {
      const st = getComputedStyle(am)
      c.font = `${st.fontWeight} ${st.fontSize} ${st.fontFamily}`
      c.textAlign = "center"
      c.textBaseline = "alphabetic"
      const m = c.measureText("$H"),
        A = m.fontBoundingBoxAscent || 90,
        D = m.fontBoundingBoxDescent || 30
      c.strokeText(am.textContent, L.cw / 2, ay + (ah - A - D) / 2 + A)
      c.fillText(am.textContent, L.cw / 2, ay + (ah - A - D) / 2 + A)
    }
    const ros = blur(chan(c, w, h), w, h, 1),
      dep = blur(
        Float32Array.from(foil),
        w,
        h,
        Math.max(1, Math.round(s * 0.9)),
      ),
      dip = blur(Float32Array.from(ink), w, h, 1)
    for (let k = 0; k < foil.length; k++) {
      out8[k * 4] = foil[k] * 255
      out8[k * 4 + 1] = ink[k] * 255
      out8[k * 4 + 2] =
        cl(0.55 + 0.2 * ros[k] - 0.42 * dep[k] - 0.05 * dip[k]) * 255
      out8[k * 4 + 3] = 255
    }
    put(0, "card", out8, w, h)
  }
  function noiseTex() {
    const n = 256,
      v = new Float32Array(n * n)
    let sd = 7
    const r = () => (sd = (sd * 16807) % 2147483647) / 2147483647
    for (const [q, a] of [
      [16, 0.3],
      [32, 0.3],
      [64, 0.34],
      [128, 0.36],
      [256, 0.3],
    ]) {
      const g = Float32Array.from({ length: q * q }, r),
        s = q / n
      for (let y = 0; y < n; y++)
        for (let x = 0; x < n; x++) {
          const X = x * s,
            Y = y * s,
            i = X | 0,
            j = Y | 0,
            u = sm(X - i),
            w = sm(Y - j),
            e = (a, b) => g[(b % q) * q + (a % q)]
          v[y * n + x] +=
            a *
            (mix(
              mix(e(i, j), e(i + 1, j), u),
              mix(e(i, j + 1), e(i + 1, j + 1), u),
              w,
            ) -
              0.5)
        }
    }
    for (let k = 0; k < 520; k++) {
      let x = r() * n,
        y = r() * n,
        a = r() * 6.3
      const up = r() > 0.5 ? 0.22 : -0.2
      for (let i = 0; i < 26; i++) {
        v[(y & 255) * n + (x & 255)] += up
        a += (r() - 0.5) * 0.4
        x += Math.cos(a)
        y += Math.sin(a)
        if (x < 0) x += n
        if (y < 0) y += n
      }
    } // cotton fibres
    const o = new Uint8Array(n * n * 4),
      e = (x, y) => v[(y & 255) * n + (x & 255)]
    for (let y = 0; y < n; y++)
      for (let x = 0; x < n; x++) {
        const k = (y * n + x) * 4
        o[k] = 255 * cl(0.5 + (e(x - 1, y) - e(x + 1, y)) * 0.7)
        o[k + 1] = 255 * cl(0.5 + (e(x, y - 1) - e(x, y + 1)) * 0.7)
        o[k + 2] = 255 * cl(0.5 + e(x, y) * 0.6)
        o[k + 3] = 255
      }
    put(1, "noise", o, n, n, true)
  }
  function leafTex() {
    const n = 512,
      [, c] = canvas(n, n)
    c.fillStyle = "#000"
    c.fillRect(0, 0, n, n)
    c.fillStyle = c.strokeStyle = "#fff"
    c.lineWidth = 5
    c.beginPath()
    c.moveTo(0, n / 2)
    c.quadraticCurveTo(n * 0.5, n * 0.47, n * 0.95, n * 0.5)
    c.stroke()
    for (let i = 0; i < 13; i++) {
      const x = 40 + i * 35,
        s = i % 2 ? 1 : -1,
        l = 118 - Math.abs(i - 5) * 6,
        a = s * (0.95 - i * 0.035)
      c.save()
      c.translate(x, n * 0.49)
      c.rotate(a)
      c.beginPath()
      c.moveTo(0, 0)
      c.bezierCurveTo(l * 0.3, -l * 0.2, l * 0.75, -l * 0.17, l, 0)
      c.bezierCurveTo(l * 0.75, l * 0.17, l * 0.3, l * 0.2, 0, 0)
      c.fill()
      c.restore()
    }
    const a = blur(chan(c, n, n), n, n, 4),
      o = new Uint8Array(n * n * 4)
    for (let k = 0; k < a.length; k++) {
      const x = k % n,
        y = (k / n) | 0,
        f = Math.min(1, Math.min(n - 1 - x, y, n - 1 - y) / 12)
      o[k * 4] = o[k * 4 + 1] = o[k * 4 + 2] = a[k] * f * 255
      o[k * 4 + 3] = 255
    }
    put(2, "leaf", o, n, n)
  }
  function markTex() {
    // R foil for the flap, B relief for the seal
    const n = 512,
      [, c] = canvas(n, n),
      s = n / 48
    c.scale(s, s)
    c.fillStyle = c.strokeStyle = "#fff"
    const draw = (k, seal) => {
      for (const p of root.querySelectorAll(".top svg > path"))
        c.fill(new Path2D(p.getAttribute("d")))
      c.lineCap = "round"
      c.lineWidth = 2.4 * k
      for (const p of root.querySelectorAll(".top svg g:nth-of-type(1) path"))
        c.stroke(new Path2D(p.getAttribute("d")))
      c.lineWidth = 1.4 * k
      if (seal) {
        c.lineWidth = 2
        c.stroke(new Path2D("M24 17V31M17 24H31"))
        return
      }
      c.beginPath()
      c.arc(24, 24, 4.8, 0, 7)
      c.stroke()
      c.stroke(
        new Path2D(
          "M24 15.84V21.36M32.16 24H26.64M24 32.16V26.64M15.84 24H21.36",
        ),
      )
      c.beginPath()
      c.arc(24, 24, 1.2, 0, 7)
      c.fill()
    }
    draw(1)
    const foil = chan(c, n, n)
    c.clearRect(0, 0, 48, 48)
    c.save()
    c.translate(24, 24)
    c.scale(0.7, 0.7)
    c.translate(-24, -24)
    draw(1.35, true)
    c.restore()
    const rel = blur(chan(c, n, n), n, n, 2),
      o = new Uint8Array(n * n * 4)
    for (let k = 0; k < rel.length; k++) {
      o[k * 4] = o[k * 4 + 1] = foil[k] * 255
      o[k * 4 + 2] = rel[k] * 255
      o[k * 4 + 3] = 255
    }
    put(3, "mark", o, n, n)
  }

  /* ---------- the choreography: every value is a pure function of phase and time ---------- */
  const LEN = { intro: 3.5, open: 1e9, pay: 1.15, done: 4.1, end: 1e9 }
  function pose() {
    const { cw, top, X, mouth, home, fl, endY, eh, eh0 } = L,
      q = {
        cy: top,
        cz: 11,
        rot: 0,
        my: mouth,
        eh,
        flap: Math.PI,
        light: 1,
        foil: 1,
        ink: 1,
        btn: 1,
        press: 0,
        zoom: 1,
        gl: 2,
        sr: 0,
        sh: 0,
        sy: 0,
        zx: W / 2,
        zy: top + (mouth - top) * 0.52,
        txt: 1,
        law: 1,
      }
    const full = Math.max(
        (W / cw) * 1.16,
        ((q.zy + 40) / (q.zy - top)) * 1.12,
        ((H - q.zy + 60) / (mouth - q.zy)) * 1.04,
      ),
      hid = 26
    if (phase === "intro") {
      q.light = out(seg(t, 0, 1.5))
      q.flap = Math.PI * io(seg(t, 0.72, 1.72))
      const mv = io(seg(t, 1.25, 2.5))
      q.my = mix(home, mouth, mv)
      q.eh = mix(eh0, eh, mv)
      const r = spring(seg(t, 1.42, 3.3) * 1.15)
      q.cy = mix(q.my + hid, top, r)
      q.rot = 0.012 * Math.sin(seg(t, 1.4, 2.9) * Math.PI)
      q.cz = 11 + 15 * Math.sin(Math.PI * sm(seg(t, 1.45, 3.1)))
      q.foil = io(seg(t, 1.95, 2.95))
      q.gl = mix(-0.35, 1.5, seg(t, 2.15, 3.5))
      q.ink = sm(seg(t, 2.25, 2.95))
      q.btn = io(seg(t, 2.4, 3.0))
      q.txt = sm(seg(t, 2.7, 3.1))
      q.law = sm(seg(t, 2.6, 3.2))
      q.zoom =
        mix(L.small ? 0.84 : 0.8, 1, io(seg(t, 1.1, 2.75))) *
        mix(1.035, 1, out(seg(t, 0, 1.6)))
      q.zy = H * 0.42
    } else if (phase === "open") {
      q.gl = -1 + (t % 7.5) * 0.9
      q.press = hv
    } else if (phase === "pay") {
      const u = t,
        z = io(seg(u, 0.14, 1.1))
      q.press =
        phase === "pay"
          ? Math.max(sm(seg(t, 0, 0.07)) - sm(seg(t, 0.12, 0.34)), 0)
          : 0
      q.zoom = Math.exp(Math.log(full) * z)
      q.foil = q.ink = 1 - sm(seg(u, 0.2, 0.66))
      q.btn = 1 - sm(seg(u, 0.2, 0.6))
      q.txt = 1 - seg(u, 0.14, 0.36)
      q.law = q.txt
      q.gl = mix(-0.3, 1.4, seg(u, 0.0, 0.7))
      q.cz = 11 + 14 * z
    } else if (phase === "done" || phase === "end") {
      const u = phase === "end" ? 99 : t
      q.zoom = Math.exp(Math.log(full) * (1 - io(seg(u, 0, 0.85))))
      q.foil = io(seg(u, 0.35, 1.1))
      q.ink = sm(seg(u, 0.6, 1.2))
      q.btn = 0
      q.gl = mix(-0.3, 1.5, seg(u, 0.7, 1.7))
      q.txt = q.law = 0
      const d = io(seg(u, 1.75, 2.65))
      const mv = io(seg(u, 1.75, 2.6))
      q.my = mix(mix(mouth, home, mv), endY, io(seg(u, 2.55, 3.2)))
      q.eh = mix(eh, eh0, mv)
      q.cy = mix(top, q.my + hid, d)
      q.cz = mix(11, 9, d)
      q.flap = Math.PI * (1 - io(seg(u, 2.45, 3.2)))
      const s = seg(u, 3.12, 3.42),
        f = s * s * s
      q.sr = s > 0 ? X * 0.225 * mix(1.7, 1, f) : 0
      q.sh = 150 * (1 - f)
      q.sy = q.my + fl * 0.8
      const hit = u - 3.42
      if (hit > 0 && hit < 0.5)
        q.zoom *= 1 + 0.012 * Math.exp(-hit * 9) * Math.cos(hit * 34)
      if (hit > 0) q.gl = mix(-0.4, 1.6, seg(hit, 0.05, 0.9))
      q.zy = mix(q.zy, H * 0.4, d)
      q.zoom *= mix(1, L.small ? 0.88 : 0.86, d)
    }
    return q
  }
  let held = false,
    hv = 0
  function draw() {
    const q = pose()
    gl.uniform2f(U.R, W, H)
    gl.uniform1f(U.D, dpr)
    gl.uniform1f(U.T, clock)
    gl.uniform1f(U.G, q.eh)
    gl.uniform4f(U.E, W / 2, q.my, L.X, L.notch)
    gl.uniform4f(U.C, W / 2, q.cy, L.cw, L.ch)
    gl.uniform4f(U.K, q.rot, q.cz, q.foil, q.ink)
    gl.uniform4f(U.F, q.flap, L.fl, q.light, 0)
    gl.uniform4f(U.B, ...L.btn)
    gl.uniform4f(U.Q, q.press, q.zoom, q.gl, face === "face" ? q.btn : 0)
    gl.uniform4f(U.S, W / 2, q.sy, q.sr, q.sh)
    gl.uniform4f(U.Z, q.zx, q.zy, px, py)
    gl.drawArrays(gl.TRIANGLES, 0, 3)
    // keep the real, clickable HTML locked to the drawn card
    const f = $(face),
      y = (q.cy - q.zy) * q.zoom + q.zy
    f.style.transform = `translate(${W / 2 - L.cw / 2}px,${y}px) rotate(${-q.rot}rad) scale(${q.zoom})`
    if (sealed) return
    $("face").style.visibility =
      face === "face" && q.txt > 0.01 ? "visible" : "hidden"
    $("face")
      .querySelectorAll(".cta,.sub")
      .forEach((e) => {
        e.style.opacity = q.txt
      })
    $("cta").style.transform = q.press ? "translateY(1px)" : ""
    $("law").style.opacity = q.law
    $("law").style.visibility = q.law > 0.01 ? "visible" : "hidden"
  }

  function go(p) {
    phase = p
    t = 0
    rate = 1
    if (p === "end") $("end").classList.add("on")
  }
  function advance(dt) {
    clock += dt
    t += dt * rate
    if (RM.matches && LEN[phase] < 100) t = LEN[phase]
    px += (tx - px) * Math.min(1, dt * 4)
    py += (ty - py) * Math.min(1, dt * 4)
    hv += ((held ? 1 : 0) - hv) * Math.min(1, dt * 22)
    if (t >= LEN[phase]) go({ intro: "open", pay: "open", done: "end" }[phase])
  }
  function loop(n) {
    raf = 0
    if (dead || document.hidden) return
    const dt = Math.min(0.05, (n - last) / 1000 || 0.016)
    last = n
    advance(dt)
    draw()
    if (phase === "end") return
    if (RM.matches && LEN[phase] > 100) return
    if (dt > 0.024) slow++
    else slow = Math.max(0, slow - 0.5)
    if (slow > 24 && dpr > 1.1) {
      dpr = Math.max(1, dpr * 0.8)
      slow = 0
      resize(true)
    }
    raf = requestAnimationFrame(loop)
  }
  const wake = () => {
    if (!raf && !dead && !document.hidden) {
      last = performance.now()
      raf = requestAnimationFrame(loop)
    }
  }
  function resize(keep) {
    layout()
    if (!gl) return
    if (!keep) dpr = Math.min(devicePixelRatio || 1, W < 700 ? 2.25 : 2)
    cv.width = W * dpr
    cv.height = H * dpr
    gl.viewport(0, 0, cv.width, cv.height)
    cardTex(face)
  }
  function setup() {
    gl = cv.getContext("webgl", {
      antialias: false,
      alpha: false,
      powerPreference: "high-performance",
    })
    if (!gl) return false
    const sh = (k, s) => {
        const o = gl.createShader(k)
        gl.shaderSource(o, s)
        gl.compileShader(o)
        if (!gl.getShaderParameter(o, gl.COMPILE_STATUS))
          throw new Error(gl.getShaderInfoLog(o))
        return o
      },
      p = gl.createProgram()
    gl.attachShader(
      p,
      sh(
        gl.VERTEX_SHADER,
        "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}",
      ),
    )
    gl.attachShader(p, sh(gl.FRAGMENT_SHADER, shader))
    gl.linkProgram(p)
    if (!gl.getProgramParameter(p, gl.LINK_STATUS))
      throw new Error(gl.getProgramInfoLog(p))
    gl.useProgram(p)
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer())
    gl.bufferData(
      gl.ARRAY_BUFFER,
      new Float32Array([-1, -1, 3, -1, -1, 3]),
      gl.STATIC_DRAW,
    )
    gl.enableVertexAttribArray(0)
    gl.bindAttribLocation(p, 0, "a")
    const a = gl.getAttribLocation(p, "a")
    gl.enableVertexAttribArray(a)
    gl.vertexAttribPointer(a, 2, gl.FLOAT, false, 0, 0)
    for (const k of [
      "R",
      "D",
      "T",
      "E",
      "C",
      "K",
      "F",
      "B",
      "Q",
      "S",
      "G",
      "Z",
      "tC",
      "tN",
      "tL",
      "tM",
    ])
      U[k] = gl.getUniformLocation(p, k)
    ;["tC", "tN", "tL", "tM"].forEach((k, i) => gl.uniform1i(U[k], i))
    noiseTex()
    leafTex()
    markTex()
    return true
  }

  let rz
  function stop() {
    dead = true
    controller.abort()
    clearTimeout(rz)
    cancelAnimationFrame(raf)
    gl?.getExtension("WEBGL_lose_context")?.loseContext()
    root.classList.remove("gl")
    root
      .querySelectorAll("[style]")
      .forEach((el) => el.removeAttribute("style"))
  }
  try {
    if (RM.matches || !setup()) {
      stop()
      return
    }
    root.classList.add("gl")
    resize()
    let seen = false
    try {
      seen = sessionStorage.getItem("gln-invitation") === "1"
      if (!sealed) sessionStorage.setItem("gln-invitation", "1")
    } catch {}
    go(sealed ? "done" : seen ? "open" : "intro")
    draw()
    wake()
    if (!sealed) {
      listen($("cta"), "click", (e) => {
        if (!e.metaKey && !e.ctrlKey && !e.shiftKey && !e.altKey && !e.button)
          go("pay")
      })
      listen($("cta"), "pointerdown", () => {
        held = true
      })
      listen(window, "pointerup", () => {
        held = false
      })
      listen(window, "pointercancel", () => {
        held = false
      })
    }
    listen(window, "pointerdown", (e) => {
      if (phase === "intro" && !e.target.closest("button,a")) rate = 3.2
    }) // tap to skip ahead
    listen(
      window,
      "pointermove",
      (e) => {
        tx = (e.clientX / W) * 2 - 1
        ty = (e.clientY / H) * 2 - 1
      },
      { passive: true },
    )
    if (!("requestPermission" in (window.DeviceOrientationEvent || {})))
      listen(window, "deviceorientation", (e) => {
        if (e.gamma != null && matchMedia("(pointer:coarse)").matches) {
          tx = cl(e.gamma / 28, -1, 1)
          ty = cl((e.beta - 45) / 28, -1, 1)
        }
      })

    listen(document, "visibilitychange", wake)
    listen(window, "resize", () => {
      clearTimeout(rz)
      rz = setTimeout(() => {
        if (innerHeight <= 520) return stop()
        resize()
        wake()
      }, 120)
    })
    listen(cv, "webglcontextlost", stop)
    listen(RM, "change", stop)
  } catch {
    stop()
  }
  return stop
}
