"use client"

import { useActionState, useEffect, useState } from "react"
import { signUp, type AuthFormState } from "@/app/auth/actions"
import { Aside, Field, Heading, Note, Password, Submit, TextLink, useFormProgress } from "@/components/auth/workshop/fields"
import { useWorkshop } from "@/components/auth/workshop/Workshop"
import { SIGNUP_PREFILL_KEY } from "@/components/marketing/lead-form"
import { HoneypotField } from "@/components/shared/honeypot-field"
import { looksLikeEmail, signUpTeeth } from "@/lib/auth-progress"

export default function SignUpPage() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(signUp, {})
  const [name, setName] = useState("")
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const { cut, engrave } = useWorkshop()
  useFormProgress(pending, state)

  // Filled in from the eligibility check or a lead form, so nobody types it twice.
  useEffect(() => {
    try {
      const saved = JSON.parse(sessionStorage.getItem(SIGNUP_PREFILL_KEY) ?? "null") as { name?: string; email?: string } | null
      if (!saved) return
      /* eslint-disable react-hooks/set-state-in-effect -- one-time restore from sessionStorage */
      if (saved.name) setName(saved.name)
      if (saved.email) setEmail(saved.email)
      /* eslint-enable react-hooks/set-state-in-effect */
      sessionStorage.removeItem(SIGNUP_PREFILL_KEY)
    } catch {
      // Storage is blocked; the form starts blank.
    }
  }, [])

  // The picture hears how far along they are, never what the password is.
  const teeth = signUpTeeth({ name, email, passwordLength: password.length })
  useEffect(() => cut(teeth), [cut, teeth])
  useEffect(() => engrave(name), [engrave, name])

  return (
    <>
      <Heading title="Let’s cut your key.">Create your account to open your file.</Heading>
      <form action={formAction}>
        <HoneypotField />
        {state.error ? <Note>{state.error}</Note> : null}
        <Field name="fullName" label="Full name" autoComplete="name" autoCapitalize="words" spellCheck={false} required value={name} onValue={setName} />
        <Field
          name="email"
          label="Email"
          type="email"
          inputMode="email"
          autoCapitalize="none"
          autoComplete="email"
          required
          aria-invalid={Boolean(state.error) && !looksLikeEmail(email)}
          value={email}
          onValue={setEmail}
        />
        <Password name="password" label="Password" autoComplete="new-password" meter value={password} onValue={setPassword} />
        <Submit pending={pending} waiting="Creating your account…">
          Create my account
        </Submit>
      </form>
      <Aside>
        Already have an account? <TextLink href="/auth/login">Sign in</TextLink>
      </Aside>
      <Aside>No card needed. You always file your own application.</Aside>
    </>
  )
}
