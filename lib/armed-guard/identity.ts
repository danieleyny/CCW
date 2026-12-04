/** Whether a verified Supabase JWT has a recent one-time login ceremony. */
export function hasRecentOtp(amr: unknown, nowSeconds = Math.floor(Date.now() / 1000)): boolean {
  if (!Array.isArray(amr)) return false
  return amr.some((entry) => {
    if (!entry || typeof entry !== "object") return false
    const value = entry as { method?: unknown; timestamp?: unknown }
    return value.method === "otp" && typeof value.timestamp === "number" &&
      value.timestamp <= nowSeconds && nowSeconds - value.timestamp <= 15 * 60
  })
}
