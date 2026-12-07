import Link from "next/link"
import styles from "./armed-guard.module.css"

export function AgWorkLicense({ compact = false }: { compact?: boolean }) {
  return <section className={compact ? styles.compactSection : `${styles.wrap} ${styles.section}`}><div className={styles.workBand}>
    <div>{!compact && <><p className={styles.eyebrow}>Know this before you start</p><h2>This is a work license, not personal carry.</h2></>}<p>Carry Guard licenses are restricted to the work and conditions listed on the license. Confirm any travel or storage rules with the NYPD. Personal concealed carry is a separate application.</p></div>
    <Link href="/premises-vs-carry">About concealed carry <span aria-hidden="true">→</span></Link>
  </div></section>
}
