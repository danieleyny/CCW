import Link from "next/link"
import { GuardStage } from "@/components/armed-guard/stage/guard-stage"
import { AgSignupCard } from "./ag-signup-card"

export function AgCheckoutHero() {
  return <GuardStage step={1} headline="Start your armed guard" accent="application."
    lede="Create your account, pay, and start your intake today. Our team takes it from there with you."
    headerRight={<span>Have an account? <Link href="/auth/login?redirect=%2Fportal%2Farmed-guard">Sign in</Link></span>}>
    <AgSignupCard />
  </GuardStage>
}
