import { SiteHeader } from "./site-header"
import { SiteFooter } from "./site-footer"
import { EligibilityNudge } from "./EligibilityNudge"
import { ChromeGate } from "./chrome-gate"

export function MarketingFrame({ children }: { children: React.ReactNode }) {
  return (
    <div className="mkt2">
      <ChromeGate><SiteHeader /></ChromeGate>
      <main id="top">{children}</main>
      <ChromeGate><SiteFooter /></ChromeGate>
      <ChromeGate><EligibilityNudge /></ChromeGate>
    </div>
  )
}
