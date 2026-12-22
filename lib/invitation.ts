export const invitationPath = "/portal/enroll?package=full_concierge"

export function invitationSuffix(value: unknown) {
  return value === invitationPath
    ? "?redirect=" + encodeURIComponent(invitationPath)
    : ""
}

export function confirmedInvitation(
  payment: {
    status: string
    package_key: string | null
    type: string
    stripe_session_id: string | null
    amount_cents: number
  } | null,
  session: string | undefined,
) {
  return (
    !!session &&
    payment?.stripe_session_id === session &&
    payment.status === "paid" &&
    payment.package_key === "full_concierge" &&
    payment.type === "full" &&
    payment.amount_cents > 0
  )
}
