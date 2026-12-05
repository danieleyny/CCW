"use client"

import { useEffect } from "react"
import { usePathname, useRouter } from "next/navigation"
import { guardCheckoutRedirect } from "@/lib/armed-guard/checkout-routing"

/** Layouts can be reused across client navigations; enforce the same navigation
 * decision after a client-side transition as on a full server request. */
export function GuardCheckoutRedirect() {
  const pathname = usePathname()
  const router = useRouter()
  useEffect(() => {
    const destination = guardCheckoutRedirect(pathname, true)
    if (destination) router.replace(destination)
  }, [pathname, router])
  return null
}
