"use client"

import { useId, type InputHTMLAttributes, type TextareaHTMLAttributes } from "react"
import Link from "next/link"
import type { Contact } from "./Desk"
import styles from "./desk.module.css"

type Shared = { label: string; optional?: boolean; onText: (text: string) => void }

export function Field({ label, optional, onText, ...input }: Shared & InputHTMLAttributes<HTMLInputElement>) {
  const id = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label} {optional && <small>optional</small>}
      </label>
      <input id={id} required={!optional} onChange={(event) => onText(event.target.value)} {...input} />
    </div>
  )
}

export function Area({ label, optional, onText, ...area }: Shared & TextareaHTMLAttributes<HTMLTextAreaElement>) {
  const id = useId()
  return (
    <div className={styles.field}>
      <label htmlFor={id}>
        {label} {optional && <small>optional</small>}
      </label>
      <textarea id={id} required={!optional} onChange={(event) => onText(event.target.value)} {...area} />
    </div>
  )
}

export const telephone = (contact: Contact) => <a href={`tel:${contact.phone.replace(/\D/g, "")}`}>{contact.phone}</a>
export const email = (contact: Contact) => <a href={`mailto:${contact.email}`}>{contact.email}</a>

/** What to do while they wait to hear from us. */
export function Meanwhile() {
  return (
    <p className={styles.meanwhile}>
      Until then, <Link href="/eligibility">check if you qualify</Link>. It takes two minutes.
    </p>
  )
}
