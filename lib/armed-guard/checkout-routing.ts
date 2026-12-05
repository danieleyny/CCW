const ALLOWED = ["/portal/armed-guard", "/portal/privacy", "/portal/profile", "/portal/messages"]

/** Navigation aid only; server actions and data access retain their own checks. */
export function guardCheckoutRedirect(pathname: string, unpaid: boolean): string | null {
  if (!unpaid || !pathname || ALLOWED.some(p => pathname === p || pathname.startsWith(`${p}/`))) return null
  return pathname === "/portal" || pathname.startsWith("/portal/") ? "/portal/armed-guard" : null
}
