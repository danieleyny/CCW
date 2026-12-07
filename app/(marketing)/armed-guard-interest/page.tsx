import { getRequestBrandKey } from "@/lib/brand/server"
import { notFound } from "next/navigation"
import { AgCheckoutHero } from "@/components/marketing/armed-guard/ag-checkout-hero"
import { AgDetails } from "@/components/marketing/armed-guard/ag-details"
import { AgMobileBar } from "@/components/marketing/armed-guard/ag-mobile-bar"
import styles from "@/components/marketing/armed-guard/armed-guard.module.css"

export const metadata = {
  title: "Armed Guard Enrollment · Gun License NYC",
  description: "Private enrollment for NYC armed security guards: the NYPD Carry Guard path, what you and your employer need, and what's included.",
  robots: { index: false, follow: false },
}

export default async function ArmedGuardInterestPage() {
  if ((await getRequestBrandKey()) !== "gln") notFound()
  return (
    <div className={styles.page}>
      <AgCheckoutHero />
      <AgDetails /><AgMobileBar />
    </div>
  )
}
