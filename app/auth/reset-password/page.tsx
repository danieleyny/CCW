"use client"

import { useActionState, useEffect, useState } from "react"
import { updatePassword, type AuthFormState } from "@/app/auth/actions"
import { Aside, Heading, Note, Password, Submit, TextLink, useFormProgress } from "@/components/auth/workshop/fields"
import { useWorkshop } from "@/components/auth/workshop/Workshop"
import { resetTeeth } from "@/lib/auth-progress"

/**
 * Landing for the recovery link. The callback route (type=recovery) establishes
 * the recovery session before forwarding here, so updateUser({ password }) has a
 * session to act on. If it's missing/expired, the action returns a friendly
 * error and we point the user back to request a fresh link.
 */
export default function ResetPasswordPage() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(updatePassword, {})
  const [password, setPassword] = useState("")
  const [confirm, setConfirm] = useState("")
  const { cut } = useWorkshop()
  useFormProgress(pending, state)

  const teeth = resetTeeth(password, confirm)
  useEffect(() => cut(teeth), [cut, teeth])

  return (
    <>
      <Heading title="Cut a new key.">Choose a new password for your account.</Heading>
      <form action={formAction}>
        {state.error ? <Note>{state.error}</Note> : null}
        <Password name="password" label="New password" autoComplete="new-password" meter aria-invalid={Boolean(state.error)} value={password} onValue={setPassword} />
        <Password name="confirm" label="Confirm new password" autoComplete="new-password" aria-invalid={Boolean(state.error)} value={confirm} onValue={setConfirm} />
        <Submit pending={pending} waiting="Saving…">
          Save new password
        </Submit>
      </form>
      <Aside>
        <TextLink href="/auth/forgot-password">Request a new reset link</TextLink>
      </Aside>
    </>
  )
}
