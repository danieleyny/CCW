/**
 * V3-P0 — minimal in-memory sliding-window rate limiter for public,
 * unauthenticated entry points (token flows, lead capture, signup/login).
 *
 * Production uses an atomic shared database bucket, with HMACed keys so the
 * database never stores raw emails, IP addresses, or capability tokens. Local
 * development and unit tests retain the in-memory implementation below.
 */

import { createHmac } from "node:crypto"
import { createAdminClient } from "@/lib/supabase/admin"

const buckets = new Map<string, number[]>()
const MAX_KEYS = 10_000 // memory backstop

/**
 * SEC-05 — bounded, per-key eviction. The old code called `buckets.clear()` on
 * overflow, which an attacker could trigger by spraying unique keys to RESET
 * everyone else's window (including a victim they were brute-forcing). Instead,
 * drop only keys whose entire window has expired; if still over the cap, evict
 * the least-recently-hit keys. One key's flood can no longer clear another's.
 */
function evictIfNeeded(now: number, windowMs: number): void {
  if (buckets.size <= MAX_KEYS) return
  for (const [key, hits] of buckets) {
    const last = hits[hits.length - 1] ?? 0
    if (last <= now - windowMs) buckets.delete(key)
  }
  if (buckets.size <= MAX_KEYS) return
  // Still over: evict oldest-last-hit first until back under the cap.
  const byAge = [...buckets.entries()].sort(
    (a, b) => (a[1][a[1].length - 1] ?? 0) - (b[1][b[1].length - 1] ?? 0)
  )
  for (const [key] of byAge) {
    if (buckets.size <= MAX_KEYS) break
    buckets.delete(key)
  }
}

/** Record a hit for `key`; returns false when over `limit` per `windowMs`. */
function localRateLimit(key: string, limit = 20, windowMs = 60_000): boolean {
  const now = Date.now()
  const cutoff = now - windowMs

  evictIfNeeded(now, windowMs)

  const hits = (buckets.get(key) ?? []).filter((t) => t > cutoff)
  if (hits.length >= limit) {
    buckets.set(key, hits)
    return false
  }
  hits.push(now)
  buckets.set(key, hits)
  return true
}

type RateLimitRpc = {
  rpc(name: "consume_security_rate_limit", args: {
    p_key_hash: string; p_limit: number; p_window_ms: number
  }): PromiseLike<{ data: boolean | null; error: unknown }>
}

/** Production fails closed if the shared limiter or its secret is unavailable. */
export async function rateLimit(key: string, limit = 20, windowMs = 60_000): Promise<boolean> {
  if (process.env.VERCEL_ENV !== "production") return localRateLimit(key, limit, windowMs)
  const secret = process.env.CRON_SECRET
  if (!secret) {
    console.error("[rate-limit] shared limiter secret is not configured")
    return false
  }
  try {
    const keyHash = createHmac("sha256", secret).update(key).digest("hex")
    // Security-only RPC; service role is required because ordinary users may
    // neither read nor tamper with other visitors' rate-limit buckets.
    const db = createAdminClient() as unknown as RateLimitRpc
    const { data, error } = await db.rpc("consume_security_rate_limit", {
      p_key_hash: keyHash, p_limit: limit, p_window_ms: windowMs,
    })
    if (error || typeof data !== "boolean") {
      console.error("[rate-limit] shared limiter unavailable")
      return false
    }
    return data
  } catch {
    console.error("[rate-limit] shared limiter unavailable")
    return false
  }
}

/**
 * Best-effort client IP from proxy headers.
 *
 * SEC-05 — do NOT trust the leftmost `x-forwarded-for` entry: a client can send
 * their own `X-Forwarded-For`, and the platform APPENDS the real address, so the
 * leftmost value is attacker-controlled (letting them mint unlimited rate-limit
 * keys). Prefer `x-real-ip` (a single value the platform sets), then fall back to
 * the RIGHTMOST forwarded entry (the hop the trusted proxy actually added).
 */
export function clientIpFrom(headers: Headers): string {
  const real = headers.get("x-real-ip")?.trim()
  if (real) return real
  const fwd = headers.get("x-forwarded-for")
  if (fwd) {
    const parts = fwd.split(",").map((p) => p.trim()).filter(Boolean)
    if (parts.length) return parts[parts.length - 1]!
  }
  return "unknown"
}
