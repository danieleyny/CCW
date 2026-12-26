import { z } from "zod"

/**
 * How a person found us: the search, app, site or campaign that brought them.
 *
 * The first answer and the latest one live in a first-party cookie the proxy
 * sets, and go into the record when the person gets in touch. We keep a label,
 * a campaign name, the first page they opened and the day. Never the address
 * they came from, an ad click id, or anything that identifies them.
 */
export const FOUND_COOKIE = "gln_found"
export const FOUND_MAX_AGE = 90 * 24 * 60 * 60

export const DIRECT = "Typed or saved link"

const touch = z.object({
  /** Google search, Instagram, a site's name… */
  through: z.string().min(1).max(40),
  campaign: z.string().max(80).optional(),
  /** The first page they opened. */
  page: z.string().max(120),
  day: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
})
const found = z.object({ first: touch, last: touch })

export type Touch = z.infer<typeof touch>
export type Found = z.infer<typeof found>

/** Names people type into campaign links, and the hosts that send visitors. */
const NAMES: [RegExp, string][] = [
  [/^(gbp|gmb|google[ _-]?business([ _-]?profile)?|google[ _-]?maps|maps)$|^maps\.google\./, "Google Business Profile"],
  [/^(mail\.google|outlook\.|mail\.yahoo|mail\.aol|mail\.proton)|com\.google\.android\.gm$|^(e-?mail|newsletter|resend|mailchimp)$/, "Email"],
  [/^gemini(\.google\.com)?$/, "Gemini"],
  [/^google$|(^|\.)google\.[a-z.]+$|com\.google\.android/, "Google search"],
  [/^copilot|copilot\.microsoft\.com$/, "Copilot"],
  [/^bing$|(^|\.)bing\.com$/, "Bing search"],
  [/^duckduckgo$|(^|\.)duckduckgo\.com$/, "DuckDuckGo search"],
  [/^yahoo$|(^|\.)yahoo\.com$/, "Yahoo search"],
  [/^brave$|^search\.brave\.com$/, "Brave search"],
  [/^chatgpt|(^|\.)(chatgpt|openai)\.com$/, "ChatGPT"],
  [/^perplexity|(^|\.)perplexity\.ai$/, "Perplexity"],
  [/^claude|(^|\.)claude\.ai$/, "Claude"],
  [/^(ig|insta|instagram)$|(^|\.)instagram\.com$|com\.instagram/, "Instagram"],
  [/^(fb|facebook|meta)$|(^|\.)(facebook\.com|fb\.me|fb\.com)$|com\.facebook/, "Facebook"],
  [/^tiktok$|(^|\.)tiktok\.com$/, "TikTok"],
  [/^(yt|youtube)$|(^|\.)(youtube\.com|youtu\.be)$/, "YouTube"],
  [/^reddit$|(^|\.)reddit\.com$|com\.reddit/, "Reddit"],
  [/^(x|twitter)$|^(t\.co|x\.com|twitter\.com)$/, "X"],
  [/^linkedin$|(^|\.)(linkedin\.com|lnkd\.in)$/, "LinkedIn"],
  [/^yelp$|(^|\.)yelp\.com$/, "Yelp"],
  [/^nextdoor$|(^|\.)nextdoor\.com$/, "Nextdoor"],
  [/^(sms|text)$/, "Text message"],
  [/^(www\.)?firearmlicensenyc\.com$/, "Firearm License NYC"],
  [/^(www\.)?yadtactical\.com$|^yad$/, "YAD Tactical"],
]

/** Sites people pass through in the middle of using ours. Not how they found us. */
const PASSING_THROUGH = /(^|\.)(stripe\.com|supabase\.co|calendly\.com)$|^accounts\.google\.com$|^appleid\.apple\.com$/

const OURS = new Set(["gunlicensenyc.com", "www.gunlicensenyc.com", "app.firearmlicensenyc.com"])

/** Letters, numbers and simple marks only, so a label is safe to print anywhere. */
const plain = (value: string | null, max: number) => (value ?? "").replace(/[^\p{L}\p{N} ._&'-]+/gu, " ").replace(/\s+/g, " ").trim().slice(0, max).trim()

const named = (value: string) => NAMES.find(([pattern]) => pattern.test(value.toLowerCase()))?.[1]

function hostOf(referrer: string | null): string {
  if (!referrer) return ""
  try {
    return new URL(referrer).hostname.toLowerCase()
  } catch {
    return ""
  }
}

function through(url: URL, from: string): string | null {
  const query = url.searchParams
  const source = plain(query.get("utm_source"), 40)
  const medium = plain(query.get("utm_medium"), 40).toLowerCase()
  const name = source ? (named(source) ?? source) : null

  if (["gclid", "gbraid", "wbraid"].some((key) => query.has(key))) return "Google ad"
  if (query.has("msclkid")) return "Bing ad"
  if (/^(cpc|ppc|cpm|paid|ads?|display|paid[ _-]?(search|social))$/.test(medium)) return `${(name ?? "Paid").replace(/ search$/, "")} ad`
  if (medium === "email" && !source) return "Email"
  if (name) return name
  if (from) return named(from) ?? plain(from.replace(/^www\./, ""), 40)
  // Some apps hide where the tap came from but leave their tag on the link.
  if (query.has("igsh") || query.has("igshid")) return "Instagram"
  if (query.has("fbclid")) return "Facebook or Instagram"
  if (query.has("ttclid")) return "TikTok"
  return null
}

/** What this visit says about how they found us. Null when it says nothing new. */
export function readTouch(url: URL, referrer: string | null, now = new Date()): Touch | null {
  const host = hostOf(referrer)
  const inside = !!host && (host === url.hostname.toLowerCase() || OURS.has(host))
  if (PASSING_THROUGH.test(host)) return null
  const name = through(url, inside ? "" : host)
  if (!name && inside) return null
  const campaign = plain(url.searchParams.get("utm_campaign"), 80)
  return {
    through: name ?? DIRECT,
    ...(campaign && name ? { campaign } : {}),
    page: url.pathname.slice(0, 120),
    day: now.toISOString().slice(0, 10),
  }
}

/** The cookie is the visitor's to edit, so it is read as untrusted. */
export function parseFound(raw: string | undefined | null): Found | null {
  if (!raw || raw.length > 2000) return null
  try {
    const parsed = found.safeParse(JSON.parse(raw))
    if (!parsed.success) return null
    const clean = (value: Touch): Touch => {
      const campaign = plain(value.campaign ?? null, 80)
      return {
        through: plain(value.through, 40) || DIRECT,
        ...(campaign ? { campaign } : {}),
        page: /^\/[\w\-./]*$/.test(value.page) ? value.page : "/",
        day: value.day,
      }
    }
    return { first: clean(parsed.data.first), last: clean(parsed.data.last) }
  } catch {
    return null
  }
}

/** The next cookie, or null when there is nothing to change. */
export function nextFound(raw: string | undefined | null, seen: Touch | null): string | null {
  if (!seen) return null
  const before = parseFound(raw)
  if (!before) return JSON.stringify({ first: seen, last: seen } satisfies Found)
  // Coming back by typing the address doesn't erase what brought them.
  if (seen.through === DIRECT) return null
  return JSON.stringify({ first: before.first, last: seen } satisfies Found)
}

/** The one that gets the credit: the first, unless we never learned what it was. */
export const credited = ({ first, last }: Found): Touch => (first.through === DIRECT ? last : first)

/** One line for staff. */
export function describeFound(value: Found): string {
  const { through: name, campaign, page } = credited(value)
  return `${name}${campaign ? ` (${campaign})` : ""}, first page ${page}`
}

/** Pages where a visit can begin. Private links and signed-in pages never count. */
export function canStartOn(path: string): boolean {
  if (path === "/auth/sign-up") return true
  return !/^\/(api|admin|auth|portal|dashboard|instructor|sponsor|invite|r|c|g|monitoring|og|style-guide|visual-test)(\/|$)/.test(path) && !/\.[a-z0-9]{2,5}$/i.test(path)
}
