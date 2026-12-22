import "server-only"
import { createHmac, timingSafeEqual } from "node:crypto"

export const YAD_COOKIE = "gln_yad_preview"
const MAX_AGE = 60 * 60 * 4

function safeEqual(a: string, b: string) {
  const aa = Buffer.from(a), bb = Buffer.from(b)
  return aa.length === bb.length && timingSafeEqual(aa, bb)
}

function signingKey() {
  const secret = process.env.YAD_PREVIEW_SESSION_SECRET
  return secret && secret.length >= 32 ? secret : null
}

export function checkPin(pin: string) {
  const expected = process.env.YAD_PREVIEW_PIN
  return Boolean(expected && /^\d{4}$/.test(expected) && /^\d{4}$/.test(pin) && safeEqual(pin, expected))
}

export function makePreviewCookie(now = Date.now()) {
  const key = signingKey()
  if (!key) return null
  const payload = `v1.${Math.floor(now / 1000) + MAX_AGE}`
  return `${payload}.${createHmac("sha256", key).update(payload).digest("base64url")}`
}

export function validPreviewCookie(token: string | undefined, now = Date.now()) {
  const key = signingKey()
  if (!key || !token) return false
  const parts = token.split(".")
  if (parts.length !== 3 || parts[0] !== "v1" || !/^\d{10,12}$/.test(parts[1])) return false
  const expiry = Number(parts[1])
  const seconds = Math.floor(now / 1000)
  if (expiry <= seconds || expiry > seconds + MAX_AGE) return false
  const expected = createHmac("sha256", key).update(`${parts[0]}.${parts[1]}`).digest("base64url")
  return safeEqual(parts[2], expected)
}
