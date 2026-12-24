/**
 * THE marketing route registry — the single source of truth for every public
 * marketing URL. The sitemap, llms.txt "Key pages", the top nav, and the footer
 * all read from this one list, so a new page can never be orphaned (unlinked)
 * or missing from the sitemap: you add it here once.
 *
 * Plain data only (no `server-only`) so the client nav can import it too.
 *
 * The /partners directory is surfaced here ONLY once a partner is actually public — a
 * coming-soon partner must stay out of nav, footer, sitemap and llms.txt (it's derived
 * from `publishedPartners()`, a build-time config constant).
 *
 * `lastReviewed` is the honest date a human checked the page's factual claims.
 * `contentUpdated` is the separate date of a meaningful public edit and is the
 * only field used for sitemap lastmod. Neither is build or deployment time.
 */

import { publishedPartners } from "@/config/partners"

export type ChangeFreq = "weekly" | "monthly" | "yearly"
export type FooterGroup = "Service" | "Answers" | "Situations" | "Boroughs" | "Learn"

export interface MarketingRoute {
  /** Route path, "" for home. */
  path: string
  /** Human label for nav / footer / llms links. */
  label: string
  priority: number
  changeFrequency: ChangeFreq
  lastReviewed: string
  /** Meaningful public content edit; omit when no trustworthy date is known. */
  contentUpdated?: string
  /** Footer column placement (order within a group follows array order). */
  footerGroup?: FooterGroup
  /** Show in the top nav. */
  nav?: boolean
  /** Include in llms.txt "Key pages" with this one-line description. */
  llmsDescription?: string
}

const R = "2026-07-16" // baseline review date
const U = "2026-08-02" // pages touched in the Aug 2026 SEO pass

export const MARKETING_ROUTES: MarketingRoute[] = [
  {
    path: "",
    label: "Home",
    priority: 1.0,
    changeFrequency: "weekly",
    lastReviewed: U,
    contentUpdated: "2026-11-22",
    llmsDescription: "What the NYC gun-license process involves and how we run it as one tracked case.",
  },
  // ── Answers / money pages ────────────────────────────────────────────────
  { path: "/how-it-works", label: "How it works", priority: 0.8, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Service", nav: true, llmsDescription: "The full process, stage by stage, from eligibility to licensure." },
  { path: "/cost", label: "What it costs", priority: 0.8, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Answers" },
  { path: "/fees", label: "Government fees", priority: 0.7, changeFrequency: "monthly", lastReviewed: "2026-08-03", footerGroup: "Answers", llmsDescription: "The current NYPD and NYS government fees, each with the agency that sets it and the date last verified — read live from our records." },
  { path: "/timeline", label: "How long it takes", priority: 0.8, changeFrequency: "monthly", lastReviewed: R, footerGroup: "Answers" },
  { path: "/requirements", label: "What's required", priority: 0.8, changeFrequency: "monthly", lastReviewed: R, contentUpdated: "2026-11-22", footerGroup: "Answers" },
  { path: "/premises-vs-carry", label: "Premises vs carry", priority: 0.7, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Answers" },
  { path: "/disqualifiers", label: "What disqualifies you", priority: 0.7, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Answers" },
  { path: "/checklist", label: "Free checklist", priority: 0.8, changeFrequency: "monthly", lastReviewed: R, footerGroup: "Answers", nav: true, llmsDescription: "A free, no-account checklist of the documents required, personalized to your situation." },
  { path: "/do-i-need-a-lawyer", label: "Do I need a lawyer?", priority: 0.7, changeFrequency: "monthly", lastReviewed: R, contentUpdated: "2026-11-22", footerGroup: "Answers" },
  // ── Situations ───────────────────────────────────────────────────────────
  { path: "/non-resident-business", label: "Non-residents & business", priority: 0.7, changeFrequency: "monthly", lastReviewed: R, footerGroup: "Situations" },
  { path: "/reciprocity", label: "Reciprocity", priority: 0.7, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Situations" },
  { path: "/retired-leo", label: "Retired law enforcement", priority: 0.6, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Situations" },
  { path: "/renewal", label: "Renewal", priority: 0.7, changeFrequency: "monthly", lastReviewed: R, footerGroup: "Situations" },
  { path: "/denied-appeal", label: "If you're denied", priority: 0.7, changeFrequency: "monthly", lastReviewed: R, footerGroup: "Situations" },
  { path: "/resources", label: "Official sources", priority: 0.6, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Situations", nav: true, llmsDescription: "Links to the primary sources — NYPD License Division, fees, DCJS, CCIA training, recertification, safe storage. Each link is dated with the day we last verified it." },
  // ── Service / conversion ─────────────────────────────────────────────────
  { path: "/pricing", label: "Pricing", priority: 0.8, changeFrequency: "monthly", lastReviewed: U, contentUpdated: "2026-11-22", footerGroup: "Service", nav: true, llmsDescription: "Our membership tiers and what each includes." },
  { path: "/eligibility", label: "Eligibility quiz", priority: 0.8, changeFrequency: "monthly", lastReviewed: R, footerGroup: "Service", llmsDescription: "A two-minute check of whether you likely qualify." },
  { path: "/book", label: "Book a consult", priority: 0.6, changeFrequency: "yearly", lastReviewed: R, footerGroup: "Service" },
  { path: "/about", label: "About us", priority: 0.7, changeFrequency: "monthly", lastReviewed: R, contentUpdated: "2026-11-22", footerGroup: "Service" },
  // Surfaced only when a partner is public — a coming-soon partner stays hidden.
  ...(publishedPartners().length > 0
    ? [{ path: "/partners", label: "Our Partners", priority: 0.6, changeFrequency: "monthly" as const, lastReviewed: "2026-09-06", contentUpdated: "2026-11-22", footerGroup: "Service" as const, nav: true, llmsDescription: "Independent New York-licensed attorneys we refer applicants to when a case needs legal judgment we can't give — retaining one creates an attorney–client relationship with their firm alone, and we take no share of their fees." }]
    : []),
  // ── Boroughs (hub + spokes) ──────────────────────────────────────────────
  { path: "/gun-license", label: "By borough — overview", priority: 0.7, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Boroughs" },
  { path: "/gun-license/manhattan", label: "Manhattan", priority: 0.6, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Boroughs" },
  { path: "/gun-license/brooklyn", label: "Brooklyn", priority: 0.6, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Boroughs" },
  { path: "/gun-license/queens", label: "Queens", priority: 0.6, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Boroughs" },
  { path: "/gun-license/bronx", label: "The Bronx", priority: 0.6, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Boroughs" },
  { path: "/gun-license/staten-island", label: "Staten Island", priority: 0.6, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Boroughs" },
  // ── Learn / supporting ───────────────────────────────────────────────────
  { path: "/blog", label: "Guides", priority: 0.6, changeFrequency: "weekly", lastReviewed: U, footerGroup: "Learn", llmsDescription: "In-depth guides to the NYC gun-license process." },
  { path: "/instructors", label: "Carry classes", priority: 0.6, changeFrequency: "weekly", lastReviewed: "2026-12-23", contentUpdated: "2026-12-23", footerGroup: "Learn", nav: true, llmsDescription: "The 18-hour NYC concealed-carry course: what it includes and where to take it." },
  { path: "/yad", label: "Private carry classes", priority: 0.7, changeFrequency: "monthly", lastReviewed: "2026-12-23", contentUpdated: "2026-12-23", footerGroup: "Learn", llmsDescription: "NYC and New Jersey carry classes and renewals with YAD Tactical Academy, in Manhattan, Brooklyn, Long Branch or at your home or office. Clients book with YAD and pay YAD directly." },
  { path: "/glossary", label: "Glossary", priority: 0.5, changeFrequency: "monthly", lastReviewed: "2026-08-03", footerGroup: "Learn", llmsDescription: "Plain-language definitions of the NYC gun-license terms, each linked to the page that explains it in full." },
  { path: "/faq", label: "FAQ", priority: 0.6, changeFrequency: "monthly", lastReviewed: U, footerGroup: "Learn", nav: true, llmsDescription: "Common questions about the NYC gun-license process." },
  { path: "/contact", label: "Contact", priority: 0.6, changeFrequency: "yearly", lastReviewed: R, contentUpdated: "2026-11-22", footerGroup: "Learn", llmsDescription: "Reach the team." },
  { path: "/privacy", label: "Privacy", priority: 0.3, changeFrequency: "yearly", lastReviewed: R, footerGroup: "Learn" },
]

/** Footer columns in display order, each with its routes (registry order). */
export const FOOTER_GROUP_ORDER: FooterGroup[] = ["Service", "Answers", "Situations", "Boroughs", "Learn"]

export function footerColumns(): { title: FooterGroup; links: { href: string; label: string }[] }[] {
  return FOOTER_GROUP_ORDER.map((title) => ({
    title,
    links: MARKETING_ROUTES.filter((r) => r.footerGroup === title).map((r) => ({ href: r.path || "/", label: r.label })),
  }))
}

/** Top-nav links, in registry order. */
export const NAV_ROUTES = MARKETING_ROUTES.filter((r) => r.nav).map((r) => ({ href: r.path || "/", label: r.label }))

/** llms.txt "Key pages" entries, in registry order. */
export const LLMS_KEY_PAGES = MARKETING_ROUTES.filter((r) => r.llmsDescription).map((r) => ({
  path: r.path || "/",
  label: r.label,
  description: r.llmsDescription!,
}))
