import Link from "next/link"
import { AgPath } from "./ag-path"
import { AgWorkLicense } from "./ag-work-license"
import { AgGather } from "./ag-gather"
import { AgIncluded } from "./ag-included"
import { AgFaq } from "./ag-faq"
import styles from "./armed-guard.module.css"

export function AgDetails() {
  return <>
    <section className={`${styles.wrap} ${styles.detailsSection}`} aria-labelledby="guard-details-title">
      <h2 id="guard-details-title">Want the details first?</h2>
      <div className={styles.detailsList}>
        <details><summary>The path: every step, who issues it</summary><AgPath compact /></details>
        <details><summary>This is a work license, not personal carry</summary><AgWorkLicense compact /></details>
        <details><summary>What to gather</summary><AgGather compact /></details>
        <details><summary>What&apos;s included, and what only you can do</summary><AgIncluded compact /></details>
        <details><summary>Questions</summary><AgFaq compact /></details>
      </div>
      <p className={styles.detailsDisclaimer}>Gun License NYC is a private document-preparation and case-management service, not a law firm or government agency. You control and submit your own application; licensing authorities make all decisions.</p>
    </section>
    <footer className={styles.miniFooter}><span>© Gun License NYC</span><Link href="/privacy">Privacy</Link><Link href="/contact">Contact</Link></footer>
  </>
}
