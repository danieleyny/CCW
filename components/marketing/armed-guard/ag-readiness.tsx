"use client"
import { useState } from "react"
import Link from "next/link"
import { readinessQuestions } from "@/content/armed-guard"
import styles from "./armed-guard.module.css"

export function AgReadiness() {
  const [answers, setAnswers] = useState([false, false, false, false])
  const [guard, custodian, borough, workOnly] = answers
  let result = { tone: "neutral", title: "Tick what applies", body: "We'll show you questions to consider before you start.", href: "", link: "" }
  if (answers.some(Boolean)) {
    if (!guard) result = { tone: "amber", title: "Start with your guard registration", body: "Check that your registration and applicable training are current. Contact us if you're unsure where to begin.", href: "/contact", link: "Contact us" }
    else if (!custodian) result = { tone: "amber", title: "Ask your employer first", body: "Ask your supervisor about the company's NYPD gun custodian and required documents before you pay.", href: "/contact", link: "Contact us" }
    else if (!workOnly) result = { tone: "amber", title: "One thing first", body: "A Carry Guard license is work-related. Personal concealed carry is a separate application.", href: "/premises-vs-carry", link: "About concealed carry" }
    else if (!borough) result = { tone: "green", title: "Let's confirm your category", body: "If you live outside NYC, your existing license and residence may affect the appropriate category. We'll confirm it after intake.", href: "", link: "" }
    else result = { tone: "green", title: "You can start the conversation", body: "You have identified useful starting information. Your category and requirements still need to be confirmed.", href: "", link: "" }
  }
  return <section className={styles.check} aria-labelledby="readiness-title">
    <h2 id="readiness-title">Your readiness check</h2><p className={styles.checkLead}>Not saved or sent anywhere. It&apos;s just for you.</p>
    <div>{readinessQuestions.map((q, index) => <button key={q.title} type="button" role="checkbox" aria-checked={answers[index]} className={styles.question} onClick={() => setAnswers((current) => current.map((value, i) => i === index ? !value : value))}>
      <span className={styles.checkBox} data-checked={answers[index]} aria-hidden="true">{answers[index] ? "✓" : ""}</span>
      <span className={styles.questionText}><strong>{q.title}</strong><span>{q.detail}</span></span>
      <span className={styles.questionStatus} data-checked={answers[index]}>{answers[index] ? "HAVE IT" : "TAP IF YES"}</span>
    </button>)}</div>
    <div className={styles.result} data-tone={result.tone} aria-live="polite"><strong>{result.title}</strong><p>{result.body} {result.href && <Link href={result.href}>{result.link} →</Link>}</p></div>
    <p className={styles.resultFoot}>This informal check is not an eligibility determination or legal advice.</p>
  </section>
}
