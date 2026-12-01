import { createAdminClient } from "@/lib/supabase/admin"
import BrandLogo from "@/components/brand/BrandLogo"
import { safeguardTokenActive, findSafeguardInviteByToken } from "@/lib/safeguard/invite"
import { SafeguardFlow } from "@/components/public/safeguard-flow"
import { BrandProvider } from "@/components/brand/brand-provider"
import type { BrandKey } from "@/config/brands"
import { resolveFacts } from "@/lib/facts/resolve"
import { safeguardResidencyIssue } from "@/lib/safeguard/residency"

export const metadata = { title: "Safeguarding acknowledgement", robots: { index: false, follow: false } }

export default async function SafeguardPage({ params }: { params: Promise<{ token: string }> }) {
  const { token } = await params
  const admin = createAdminClient()

  const invite = await findSafeguardInviteByToken(async () => {
    const { data } = await admin
      .from("safeguard_invites")
      .select("id, case_id, status, token_expires_at, token_revoked_at, opened_at")
      .eq("token", token)
      .maybeSingle()
    return data
  })

  if (!invite || !safeguardTokenActive(invite)) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold">We couldn&apos;t open this link just now</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          If you just received it, wait a moment and refresh this page. If it still doesn&apos;t open, the
          link may have expired or been mistyped — please ask the applicant to resend it.
        </p>
      </Shell>
    )
  }

  const residencyIssue = safeguardResidencyIssue((await resolveFacts(admin, invite.case_id))["safeguard.state"])
  if (residencyIssue) {
    return (
      <Shell>
        <h1 className="text-xl font-semibold">The applicant needs to update this safeguard request</h1>
        <p className="mt-2 text-sm text-muted-foreground">
          NYPD requires the designated safeguard person to be a New York State resident. Ask the applicant to
          confirm your New York State address and resend the link before you complete this form.
        </p>
      </Shell>
    )
  }

  const { data: kase } = await admin.from("cases").select("brand, clients(full_name)").eq("id", invite.case_id).single()
  const applicant = (kase?.clients as unknown as { full_name: string } | null)?.full_name ?? "the applicant"

  if (!invite.opened_at) {
    await admin.from("safeguard_invites").update({ opened_at: new Date().toISOString() }).eq("id", invite.id)
  }

  return (
    <Shell brandKey={kase?.brand}>
      <h1 className="text-xl font-semibold tracking-tight">Safeguarding acknowledgement</h1>
      <p className="mt-1 text-sm text-muted-foreground">
        {applicant}{" "}designated you to safeguard and surrender their firearm(s) if they die or become
        incapacitated. Complete NYPD&apos;s short acknowledgement — no account needed. We build it from what
        they told us; you sign it in front of a witness and upload it.
      </p>
      <SafeguardFlow token={token} applicant={applicant} initialStatus={invite.status} />
    </Shell>
  )
}

function Shell({ children, brandKey }: { children: React.ReactNode; brandKey?: BrandKey }) {
  const content = (
    <div className="mx-auto min-h-svh w-full max-w-xl px-4 py-10">
      <BrandLogo href={null} className="mb-6" />
      {children}
    </div>
  )
  return (
    <>
      {/* Shown to a THIRD PARTY from an emailed link — kept branded so it doesn't read
          as phishing. The acknowledgement PDF they sign is the official NYPD form. */}
      {brandKey ? <BrandProvider brandKey={brandKey}>{content}</BrandProvider> : content}
    </>
  )
}
