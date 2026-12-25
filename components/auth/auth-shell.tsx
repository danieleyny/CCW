import BrandLogo from "@/components/brand/BrandLogo"
import { Workshop } from "@/components/auth/workshop/Workshop"
import styles from "@/components/auth/workshop/workshop.module.css"
import { getRequestBrand } from "@/lib/brand/server"

/** The frame around sign-up, sign-in and password reset. */
export async function AuthShell({ children }: { children: React.ReactNode }) {
  const brand = await getRequestBrand()

  return (
    <Workshop
      logo={<BrandLogo tone="light" size="sm" href="/" />}
      footer={
        <footer className={styles.footer}>
          <nav aria-label="Legal">
            <span>
              © {new Date().getFullYear()} {brand.displayName}
            </span>
            <a href={brand.legalLinks.privacy}>Privacy</a>
            {brand.legalLinks.terms ? <a href={brand.legalLinks.terms}>Terms</a> : null}
          </nav>
          <details>
            <summary>About our service</summary>
            <p>{brand.disclaimer}</p>
          </details>
        </footer>
      }
    >
      {children}
    </Workshop>
  )
}
