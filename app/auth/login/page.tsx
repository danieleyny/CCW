"use client"

import Link from "next/link"
import { Suspense, useActionState, useEffect, useState } from "react"
import { useSearchParams } from "next/navigation"
import { login, type AuthFormState } from "@/app/auth/actions"
import { Aside, Field, Heading, Note, Password, Submit, TextLink, useFormProgress } from "@/components/auth/workshop/fields"
import { useWorkshop } from "@/components/auth/workshop/Workshop"
import { keyDepth } from "@/lib/auth-progress"

export default function LoginPage() {
  return (
    <Suspense>
      <LoginForm />
    </Suspense>
  )
}

function LoginForm() {
  const [state, formAction, pending] = useActionState<AuthFormState, FormData>(login, {})
  const [email, setEmail] = useState("")
  const [password, setPassword] = useState("")
  const params = useSearchParams()
  const { insert } = useWorkshop()
  useFormProgress(pending, state)

  // The picture hears that a password is being typed, never what it is.
  const passwordLength = password.length
  useEffect(() => insert(keyDepth({ email, passwordLength })), [insert, email, passwordLength])
  // The wrong key slides back out, until they type again.
  useEffect(() => {
    if (state.error) insert(1)
  }, [state, insert])

  return (
    <>
      <Heading title="Welcome back.">Your key still fits. Sign in to see your next step.</Heading>
      <form action={formAction}>
        <input type="hidden" name="redirect" value={params.get("redirect") ?? "/dashboard"} />
        {params.get("loggedout") === "1" && !state.error ? <Note tone="ok">You’ve been signed out.</Note> : null}
        {params.get("switch") === "1" && !state.error ? <Note tone="neutral">Sign in with a different account.</Note> : null}
        {state.error ? (
          <Note>
            {state.error} Try again, or <Link href="/auth/forgot-password">reset your password</Link>.
          </Note>
        ) : null}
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
        <Password
          name="password"
          label="Password"
          autoComplete="current-password"
          aria-invalid={Boolean(state.error)}
          value={password}
          onValue={setPassword}
          aside={<TextLink href="/auth/forgot-password">Forgot password?</TextLink>}
        />
        <Submit pending={pending} waiting="Signing in…">
          Sign in
        </Submit>
      </form>
      <Aside>
        New here? <TextLink href="/auth/sign-up">Create an account</TextLink>
      </Aside>
    </>
  )
}
