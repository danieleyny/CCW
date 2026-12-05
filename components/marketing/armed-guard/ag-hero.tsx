import styles from "./armed-guard.module.css"

export function AgHero() {
  return <section className={`${styles.wrap} ${styles.hero}`}>
    <div className={styles.steps} aria-label="Enrollment overview"><span>1 · Are you ready?</span><span>2 · What you get</span><span>3 · Create account</span></div>
    <p className={styles.eyebrow}>Armed guard</p>
    <h1>Let&apos;s see if you&apos;re ready to <span>go armed.</span></h1>
    <p className={styles.lead}>Tick what you already have. We&apos;ll help you understand the next steps, then you can sign up. Agency and training timelines vary.</p>
  </section>
}
