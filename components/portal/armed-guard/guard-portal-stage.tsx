import Link from "next/link"
import type { ReactNode } from "react"
import { GuardStage } from "@/components/armed-guard/stage/guard-stage"
import { MorphBody } from "@/components/armed-guard/stage/morph-body"
import { AccountActions } from "@/components/auth/account-actions"
import { getMessages } from "@/lib/i18n"
import styles from "@/components/armed-guard/stage/stage.module.css"

export async function GuardPortalStage({ mode, children }: { mode: "pay" | "processing" | "done" | "review"; children: ReactNode }) {
  const t = await getMessages()
  const step = mode === "done" ? 3 : 2
  const heading = mode === "done" ? ["You're in. Start your", "intake."] : mode === "processing" ? ["Confirming your", "payment."] : ["Complete your armed guard", "enrollment."]
  const lede = mode === "done" ? "Next, your details, address history and employer. Our team takes it from there with you." : mode === "processing" ? "Hang tight. This page updates as soon as your payment is confirmed." : "One payment and you're in. After it's confirmed, you start your intake while our team reviews your employer paperwork."
  return <>
    <GuardStage step={step} headline={heading[0]} accent={heading[1]} lede={lede}
      headerRight={<><span>Questions? <Link href="/contact">Contact us</Link></span><AccountActions signOutOnly signOutLabel={t.common.signOut} /></>}>
      <MorphBody stateKey={mode}>{children}</MorphBody>
    </GuardStage>
    <p className={styles.disclaimer}>Gun License NYC is a private document-preparation and case-management service, not a law firm or government agency. You submit your own application; licensing authorities make all decisions.</p>
  </>
}
