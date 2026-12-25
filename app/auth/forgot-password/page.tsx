"use client"

import { useActionState, useEffect, useState } from "react"
import { requestPasswordReset, type ResetRequestState } from "@/app/auth/actions"
import { Aside, Field, Heading, Note, Submit, TextLink, useFormProgress } from "@/components/auth/workshop/fields"
import { useWorkshop } from "@/components/auth/workshop/Workshop"
import { looksLikeEmail } from "@/lib/auth-progress"

export default function ForgotPasswordPage() {
  const [state, formAction, pending] = useActionState<ResetRequestState, FormData>(requestPasswordReset, {})
  const [email, setEmail] = useState("")
  const { cut } = useWorkshop()
  useFormProgress(pending, state)

  const teeth = looksLikeEmail(email) ? 3 : email ? 1 : 0
  useEffect(() => cut(teeth), [cut, teeth])

  // The same words whether or not the email has an account, so this never
  // reveals which addresses are registered.
  if (state.sent) {
    return (
      <>
        <Heading title="Check your email.">
          If an account exists for that email, we’ve sent a link to reset your password. The link expires shortly, so use it soon.
        </Heading>
        <Aside>
          <TextLink href="/auth/login">Back to sign in</TextLink>
        </Aside>
      </>
    )
  }

  return (
    <>
      <Heading title="Lost your key?">Enter your email and we’ll send you a link to set a new password.</Heading>
      <form action={formAction}>
        {state.error ? <Note>{state.error}</Note> : null}
        <Field
          name="email"
          label="Email"
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="email"
          required
          aria-invalid={Boolean(state.error)}
          value={email}
          onValue={setEmail}
        />
        <Submit pending={pending} waiting="Sending…">
          Send reset link
        </Submit>
      </form>
      <Aside>
        <TextLink href="/auth/login">Back to sign in</TextLink>
      </Aside>
    </>
  )
}
