import styles from "./stage.module.css"

export function CardHead({ step }: { step: 1 | 2 | 3 }) {
  const labels = ["Create account", "Pay", "Start intake"]
  return <>
    <div className={styles.priceRow}>
      <div className={styles.price}><strong>$1,000</strong><span>Service fee<br />paid upfront</span></div>
      <ul className={styles.benefits}><li>Checklist, prep and review</li><li>Employer paperwork coordinated</li><li>Tracking through every step</li></ul>
    </div>
    <nav className={styles.progress} aria-label="Enrollment steps">
      {labels.map((label, index) => <span className={styles.progressItem} key={label}>
        {index > 0 && <i aria-hidden="true" data-complete={index < step} />}
        <span data-active={index + 1 === step} data-complete={index + 1 < step} aria-current={index + 1 === step ? "step" : undefined}>
          <b>{index + 1 < step ? "✓" : index + 1}</b>{label}
        </span>
      </span>)}
    </nav>
  </>
}
