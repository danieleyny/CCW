"use client"

import Link from "next/link"
import { usePathname } from "next/navigation"

/** The way back for someone who followed a link elsewhere before signing, while the menu is hidden. */
export function BackToAgreements() {
  if (usePathname() === "/portal/concierge") return null
  return (
    <Link href="/portal/concierge" className="text-xs font-semibold underline sm:text-sm">
      Agreements
    </Link>
  )
}
