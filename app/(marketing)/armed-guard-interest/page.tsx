import { getRequestBrandKey } from "@/lib/brand/server"
import { notFound } from "next/navigation"
import { AgHero } from "@/components/marketing/armed-guard/ag-hero"
import { AgReadiness } from "@/components/marketing/armed-guard/ag-readiness"
import { AgSignupCard } from "@/components/marketing/armed-guard/ag-signup-card"
import { AgPath } from "@/components/marketing/armed-guard/ag-path"
import { AgWorkLicense } from "@/components/marketing/armed-guard/ag-work-license"
import { AgGather } from "@/components/marketing/armed-guard/ag-gather"
import { AgIncluded } from "@/components/marketing/armed-guard/ag-included"
import { AgFaq } from "@/components/marketing/armed-guard/ag-faq"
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
      <AgHero />
      <div className={`${styles.wrap} ${styles.readinessGrid}`}><AgReadiness /><AgSignupCard /></div>
      <AgPath /><AgWorkLicense /><AgGather /><AgIncluded /><AgFaq /><AgMobileBar />
    </div>
  )
}
