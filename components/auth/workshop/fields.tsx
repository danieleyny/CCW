"use client"

import Link from "next/link"
import { useEffect, useRef, useState, type InputHTMLAttributes, type ReactNode } from "react"
import styles from "./workshop.module.css"
import { useWorkshop } from "./Workshop"

/** The heading, the form's error and the shared look of the account pages. */
export function Heading({ title, children }: { title: string; children: ReactNode }) {
  return (
    <header className={styles.heading}>
      <h1>{title}</h1>
      <p>{children}</p>
    </header>
  )
}

export function Note({ tone = "error", children }: { tone?: "error" | "ok" | "neutral"; children: ReactNode }) {
  return (
    <p className={styles.note} data-tone={tone} role={tone === "error" ? "alert" : "status"}>
      {children}
    </p>
  )
}

type FieldProps = Omit<InputHTMLAttributes<HTMLInputElement>, "onChange" | "value" | "id"> & {
  name: string
  label: string
  value: string
  onValue: (value: string) => void
  /** Sits across from the label. */
  aside?: ReactNode
}

export function Field({ name, label, value, onValue, aside, ...input }: FieldProps) {
  return (
    <div className={styles.field}>
      <div className={styles.label}>
        <label htmlFor={name}>{label}</label>
        {aside}
      </div>
      <input id={name} name={name} value={value} onChange={(event) => onValue(event.target.value)} {...input} />
    </div>
  )
}

/** 0 to 4, from length and variety of characters. */
function strength(password: string) {
  if (!password) return 0
  return [password.length >= 8, password.length >= 12, /[a-z]/.test(password) && /[A-Z]/.test(password), /\d|[^A-Za-z0-9]/.test(password)].filter(Boolean).length
}
const STRENGTH = ["Weak", "Weak", "Fair", "Good", "Strong"]

export function Password({ value, onValue, meter, ...field }: Omit<FieldProps, "type"> & { meter?: boolean }) {
  const [shown, setShown] = useState(false)
  const score = strength(value)
  return (
    <div className={styles.password}>
      <Field {...field} value={value} onValue={onValue} type={shown ? "text" : "password"} minLength={8} required />
      <button type="button" className={styles.show} aria-pressed={shown} aria-label={shown ? "Hide password" : "Show password"} onClick={() => setShown(!shown)}>
        {shown ? "Hide" : "Show"}
      </button>
      {meter ? (
        <div className={styles.meter} data-score={score}>
          <span aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          <small>{value.length >= 8 ? STRENGTH[score] : "Use at least 8 characters"}</small>
        </div>
      ) : null}
    </div>
  )
}

export function Submit({ pending, waiting, children }: { pending: boolean; waiting: string; children: ReactNode }) {
  return (
    <button type="submit" className={styles.submit} disabled={pending}>
      {pending ? waiting : children}
    </button>
  )
}

export function Aside({ children }: { children: ReactNode }) {
  return <p className={styles.aside}>{children}</p>
}

export function TextLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className={styles.link}>
      {children}
    </Link>
  )
}

/** Tells the picture when the form is being sent, and when it comes back with a problem. */
export function useFormProgress(pending: boolean, state: { error?: string }) {
  const { work, refuse } = useWorkshop()
  const sent = useRef(false)
  useEffect(() => {
    work(pending)
    if (sent.current && !pending && state.error) refuse()
    sent.current = pending
  }, [pending, state, work, refuse])
}
