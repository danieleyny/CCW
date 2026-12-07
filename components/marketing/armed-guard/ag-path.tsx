import { pathSteps } from "@/content/armed-guard"
import styles from "./armed-guard.module.css"

export function AgPath({ compact = false }: { compact?: boolean }) {
  return <section className={compact ? styles.compactSection : `${styles.wrap} ${styles.section}`}><div className={compact ? styles.compactPanel : styles.whitePanel}>
    {!compact && <><p className={styles.eyebrow}>The path</p><h2 className={styles.sectionTitle}>Every step, who issues it, and how we help.</h2></>}
    <div className={styles.pathGrid}>{pathSteps.map((step, index) => <article className={styles.pathCard} data-last={index === pathSteps.length - 1} key={step.number}>
      <span className={styles.number}>{step.number}</span><span className={styles.issuer}>{step.issuer}</span><h3>{step.title}</h3><p>{step.body}</p><div className={styles.help}>We help: {step.help}</div>
    </article>)}</div>
  </div></section>
}
