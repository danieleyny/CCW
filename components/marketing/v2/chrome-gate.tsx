"use client"

import { usePathname } from "next/navigation"

export function ChromeGate({ children }: { children: React.ReactNode }) {
  const pathname = usePathname()
  if (pathname === "/pricing" || pathname === "/armed-guard-interest" || pathname.startsWith("/armed-guard-interest/")) return null
  return children
}
