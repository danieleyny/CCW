import Link from "next/link"
import { headers } from "next/headers"
import { redirect } from "next/navigation"
import { requireRole } from "@/lib/auth"
import { createClient } from "@/lib/supabase/server"
import { getMyCase } from "@/lib/portal"
import { resolveOnboardingRedirect } from "@/lib/portal/intake-gate"
import { portalOpen } from "@/lib/portal/paid-gate"
import { lockedRedirect, paymentHome } from "@/lib/portal/payment-lock"
import BrandLogo from "@/components/brand/BrandLogo"
import { PortalTopNav, PortalBottomNav } from "@/components/portal/portal-nav"
import { AccountActions } from "@/components/auth/account-actions"
import { NotificationBell } from "@/components/shared/notification-bell"
import { LocaleSwitcher } from "@/components/shared/locale-switcher"
import { getLocale, getMessages } from "@/lib/i18n"
import { PortalI18nProvider } from "@/components/shared/portal-i18n-provider"
import { PortalUserAvatarProvider } from "@/components/portal/portal-user-avatar-provider"
import { UserAvatar } from "@/components/shared/user-avatar"
import { getProfileAvatarUrl } from "@/lib/profile-avatar"
import "./portal-v2.css"
import { getRequestBrandKey } from "@/lib/brand/server"
import { OtherBrandGate } from "@/components/portal/other-brand-gate"
import type { BrandKey } from "@/config/brands"
import { hasPaidPackage } from "@/lib/packages"
import { isFirearmAppHost } from "@/lib/firearm-site"
import { guardCheckoutRedirect } from "@/lib/armed-guard/checkout-routing"
import { BackToAgreements } from "@/components/portal/signing-desk/BackToAgreements"
import { GuardCheckoutRedirect } from "@/components/portal/armed-guard/guard-checkout-redirect"

export default async function PortalLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const { profile } = await requireRole(["client"])

  // Soft intake gate — carry a brand-new applicant into intake before they can
  // wander a half-empty portal. Gentle: only early-stage + intake-incomplete
  // cases, and intake/profile/privacy + attorney-review cases are exempt.
  const requestHeaders = await headers()
  const pathname = requestHeaders.get("x-pathname") ?? ""
  const [myCase, requestBrand] = await Promise.all([getMyCase(), getRequestBrandKey()])
  if (myCase && (myCase.brand as BrandKey) !== requestBrand) {
    return <OtherBrandGate caseBrand={myCase.brand as BrandKey} />
  }
  const supabase = await createClient()
  const { data: guardEnrollment } = myCase
    ? await supabase.from("armed_guard_enrollments").select("status").eq("case_id", myCase.id)
      .order("created_at", { ascending: false }).limit(1).maybeSingle()
    : { data: null }
  const guardCheckoutMode = !!guardEnrollment && guardEnrollment.status !== "paid"
  const guardWorkspaceMode = !!guardEnrollment && guardEnrollment.status === "paid"
  const guardStageMode = guardCheckoutMode && pathname === "/portal/armed-guard"
  const guardRedirect = guardCheckoutRedirect(pathname, guardCheckoutMode)
  if (guardRedirect) redirect(guardRedirect)
  // Pay first: until the service fee is in, there is no menu and no way past the
  // payment page. Each page and action checks this too (lib/portal/paid-gate).
  const locked = !myCase || !(await portalOpen(myCase.id, myCase.stage))
  const lockRedirect = myCase && locked ? lockedRedirect(pathname, myCase.application_type) : null
  if (lockRedirect) redirect(lockRedirect)
  // The first signing comes before the menu too. Someone who has signed before,
  // and is asked again because the wording changed, keeps their menu.
  let unsigned = false
  if (myCase && !locked && !guardEnrollment && myCase.service_mode === "concierge" && myCase.brand !== "fl") {
    const { data, error } = await supabase.from("case_agreements").select("kind").eq("case_id", myCase.id).limit(1)
    unsigned = !error && !data.length
  }
  // No menu, bell or tabs: one thing to do, not a portal.
  const bare = guardCheckoutMode || locked || unsigned
  if (myCase && !bare) {
    const onboardingRedirect = await resolveOnboardingRedirect(pathname, myCase)
    if (onboardingRedirect) redirect(onboardingRedirect)
  }

  // Unread count for the bottom-nav "More" pill (Messages lives there on mobile).
  // RLS-scoped to this user, same source the NotificationBell reads.
  const assistantAvailable = Boolean(
    myCase &&
    isFirearmAppHost(requestHeaders.get("host")) &&
    ((await hasPaidPackage(supabase, myCase.id, "self_guided")) ||
      (await hasPaidPackage(supabase, myCase.id, "full_concierge")))
  )
  const { count: unread } = await supabase
    .from("notifications")
    .select("id", { count: "exact", head: true })
    .eq("read", false)

  const [locale, t, avatarUrl] = await Promise.all([
    getLocale(),
    getMessages(),
    profile.avatar_kind === "upload" ? getProfileAvatarUrl(profile.avatar_path) : null,
  ])
  // CONCIERGE QA Phase 4 — the done-for-you path gets its own nav (no checklist).
  const isConcierge = myCase?.service_mode === "concierge"
  const avatar = {
    kind: profile.avatar_kind === "animal" || profile.avatar_kind === "upload" ? profile.avatar_kind : null,
    key: profile.avatar_key,
    path: profile.avatar_path,
    url: avatarUrl,
  } as const

  return (
    <PortalI18nProvider locale={locale} messages={t}>
    <PortalUserAvatarProvider userId={profile.id} fullName={profile.full_name} initialAvatar={avatar}>
    <div
      lang={locale}
      className="portal-v2 flex min-h-svh flex-col bg-background text-foreground"
      // The tab bar's height, exposed so pages with their own sticky action bar
      // (intake) can extend their bottom padding past it.
      style={{ "--shell-bottom": bare ? "0px" : "calc(60px + env(safe-area-inset-bottom))", ...(guardStageMode ? { backgroundColor: "#091128" } : {}) } as React.CSSProperties}
    >
      {guardCheckoutMode && <GuardCheckoutRedirect />}
      {!guardStageMode && <header
        className="portal-v2-header sticky top-0 z-40 border-b border-hairline"
        style={{ paddingTop: "env(safe-area-inset-top)" }}
      >
        <div className="portal-v2-header-inner mx-auto flex w-full max-w-[1120px] items-center justify-between gap-4 px-4 sm:px-6 lg:px-8">
          {/* The wordmark never wraps: at 390px the language selector squeezed
              it onto three lines, so the lockup shrinks a step instead. */}
          <BrandLogo href={guardCheckoutMode || guardWorkspaceMode ? "/portal/armed-guard" : locked ? paymentHome(myCase?.application_type ?? null) : "/portal"} tone="ink" size="sm" accessibleLabel={null} />
          <div className="portal-v2-header-actions flex shrink-0 items-center gap-1.5 sm:gap-2">
            {bare ? <>
              {unsigned && <BackToAgreements />}
              <span className="text-xs sm:text-sm"><span className="hidden sm:inline">Questions? </span><Link href="/contact" className="font-semibold underline">Contact us</Link></span>
              <UserAvatar name={profile.full_name} avatar={avatar} size={32} />
              <AccountActions signOutOnly signOutLabel={t.common.signOut} />
            </> : <>
            <LocaleSwitcher current={locale} label={t.common.language} />
            <NotificationBell locale={locale} messages={t.ui} />
            <Link
              href="/portal/profile"
              className="portal-v2-avatar md:hidden"
            >
              <UserAvatar name={profile.full_name} avatar={avatar} size={32} />
              <span className="sr-only">{profile.full_name || t.common.account} · {t.common.profile}</span>
            </Link>
            <Link
              href="/portal/profile"
              className="hidden items-center gap-2 text-sm font-medium text-muted-foreground hover:text-foreground md:flex"
            >
              <UserAvatar name={profile.full_name} avatar={avatar} size={32} />
              {profile.full_name}
            </Link>
            <div className="hidden md:block">
              <AccountActions signOutLabel={t.common.signOut} switchLabel={t.ui.switchAccount} />
            </div>
            </>}
          </div>
        </div>
            {!bare && <PortalTopNav
              concierge={isConcierge}
              brand={(myCase?.brand as BrandKey | undefined) ?? requestBrand}
              assistantAvailable={assistantAvailable}
              guard={guardWorkspaceMode}
            />}
      </header>}

      {/* Single bottom pad: clear the tab bar (var --shell-bottom) plus breathing
          room. The old layout applied pb-24 on BOTH main and footer, doubling it.
          On intake the tab bar is hidden and the wizard's own sticky action bar
          carries the safe area, so we don't reserve tab-bar space there. */}
      <main
        className={guardStageMode ? "w-full flex-1" : `mx-auto w-full ${guardCheckoutMode ? "max-w-[1280px]" : "max-w-[1120px]"} flex-1 px-4 py-8 sm:px-6 md:pb-10 lg:px-8 lg:py-11 ${
          pathname.startsWith("/portal/intake") ? "pb-0" : "pb-[calc(var(--shell-bottom)+24px)]"
        }`}
      >
        {children}
      </main>

      {/* Desktop only — on mobile these live in the More sheet (Profile & your data). */}
      {!bare && <footer className="mx-auto hidden w-full max-w-[1120px] gap-4 px-6 pb-7 text-xs text-text-low md:flex lg:px-8">
        <Link href="/portal/profile" className="underline hover:text-text-mid">
          {t.common.profile}
        </Link>
        <Link href="/portal/privacy" className="underline hover:text-text-mid">
          {t.portal.yourData}
        </Link>
      </footer>}

      {/* Intake is a focused task flow with its own sticky action bar — two
          stacked bottom bars is one too many. The soft intake gate already keeps
          a new applicant here, and the wizard has a "Save & exit" out. */}
      {!bare && !pathname.startsWith("/portal/intake") && (
        <PortalBottomNav
          unread={unread ?? 0}
          concierge={isConcierge}
          brand={(myCase?.brand as BrandKey | undefined) ?? requestBrand}
          assistantAvailable={assistantAvailable}
          guard={guardWorkspaceMode}
        />
      )}
    </div>
    </PortalUserAvatarProvider>
    </PortalI18nProvider>
  )
}
