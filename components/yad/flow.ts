import { brand } from "@/config/brand"
import {
  YAD_GROUPS,
  YAD_GROUP_LABEL,
  YAD_LOCATION,
  YAD_LOCATIONS,
  yadChoiceProblem,
  yadClientClassLabel,
  yadLivesOptions,
  yadLocationFrom,
  yadPriceCents,
  type YadGroup,
  type YadLives,
  type YadLocation,
  type YadNeed,
  type YadPlace,
} from "@/content/training/yad"
import { trackEvent, type ConversionEvent } from "@/lib/analytics"
import { WAYS, type PictureName, type Way } from "./pictures"
import { createScene, type Step } from "./scene"

interface Address {
  line1: string
  line2: string
  city: string
  state: string
  zip: string
}
interface Answers {
  place: YadPlace | null
  lives: YadLives | null
  need: YadNeed | null
  group: YadGroup | null
  location: YadLocation | null
  address: Address | null
}
interface Option<T extends string> {
  value: T
  label: string
  detail?: string
  price?: string
  note?: string
  quiet?: boolean
}

const PLACE_LABEL: Record<YadPlace, string> = { nyc: "New York City", nj: "New Jersey", both: "Both" }
const LIVES: Record<YadPlace, { question: string; labels: Partial<Record<YadLives, string>> }> = {
  nyc: {
    question: "Do you live in New York City?",
    labels: { in: "Yes, in the five boroughs", out: "No, outside the city" },
  },
  nj: { question: "Do you live in New Jersey?", labels: { in: "Yes, in New Jersey", out: "No, outside New Jersey" } },
  both: { question: "Where do you live?", labels: { nyc: "New York City", nj: "New Jersey", out: "Somewhere else" } },
}
const NEEDS: Record<YadPlace, Record<"first" | "renew", { label: string; detail: string }>> = {
  nyc: {
    first: { label: "A carry class", detail: "Your first license. 18 hours: 16 in class, 2 on the range." },
    renew: { label: "A renewal", detail: "You already have a license. 2 hours on the range." },
  },
  nj: {
    first: { label: "A carry class", detail: "Your first permit. About 4 hours: class and range." },
    renew: { label: "A renewal", detail: "You already have a permit. 2 hours on the range." },
  },
  both: {
    first: { label: "One class for both", detail: "Your first licenses. 16 hours in class, 2 or more on the range." },
    renew: { label: "Renewals", detail: "You already have both. 2 hours on the range for each." },
  },
}
const ABOUT: Partial<Record<Step, PictureName>> = { ab1: "academy", ab2: "gear", ab3: "map_ab" }
const LOCATION_PICTURE: Record<YadLocation, PictureName> = {
  fidi: "manhattan",
  midwood: "brooklyn",
  longbranch: "shore",
  yours: "inside",
}
const PEOPLE: Record<YadGroup, number> = { "1": 1, "2": 2, "3-4": 3, "5+": 5 }
const ENDPOINT = "/yad/request"

const usd = (cents: number) => `$${cents / 100}`

/** Runs the YAD questions inside the markup from yad-flow.tsx. Returns a clean-up. */
export function startFlow(root: HTMLElement): () => void {
  const $ = <T extends HTMLElement>(selector: string) => root.querySelector<T>(selector)!
  const all = <T extends HTMLElement>(selector: string) => [...root.querySelectorAll<T>(selector)]
  const life = new AbortController()
  const listen = { signal: life.signal }
  const calm = matchMedia("(prefers-reduced-motion: reduce)")
  const field = (id: string) => $<HTMLInputElement>(`#yad-${id}`)
  const addressForm = $<HTMLFormElement>("[data-s=addr] form")
  const detailsForm = $<HTMLFormElement>("[data-s=form] form")

  const empty: Answers = { place: null, lives: null, need: null, group: null, location: null, address: null }
  const answers: Answers = { ...empty }
  // Our own pages link here with the location already picked. It answers that
  // question once: after "Change" they are asked like anyone else.
  // They also skip the welcome screen: the page opens on the first question.
  let picked = yadLocationFrom(root.dataset.train)
  const first: Step = picked ? "place" : "land"
  let sending = false

  const track = (event: ConversionEvent, params?: Record<string, string>) => trackEvent(event, params)

  // ── Pictures ───────────────────────────────────────────────────────────────
  function pictureFor(step: Step): PictureName {
    const about = ABOUT[step]
    if (about) return about
    const place = answers.place ?? "nyc"
    switch (step) {
      case "land":
        return "start"
      case "place":
        return "where"
      case "live":
        return `home_${place}`
      case "kind":
        return `need_${place}`
      case "many":
        return "group"
      case "site":
        return "map"
      case "addr":
        return "door"
      default:
        return LOCATION_PICTURE[answers.location ?? "fidi"]
    }
  }
  /** Fly through the detail that matches what they tapped. */
  function wayThrough(outer: PictureName): Way {
    const ways = WAYS[outer] ?? {}
    const key =
      outer === "where"
        ? answers.place
        : outer.startsWith("home_")
          ? answers.lives
          : outer === "map"
            ? answers.location
            : outer.startsWith("need_") && answers.need === "renew"
              ? "renew"
              : "def"
    return ways[key ?? "def"] ?? ways.def ?? Object.values(ways)[0]
  }
  function mayNeed(step: Step): PictureName[] {
    const place = answers.place
    const where: PictureName = picked ? (picked === "yours" ? "door" : LOCATION_PICTURE[picked]) : "map"
    switch (step) {
      case "land":
        return ["where"]
      case "place":
        return ["home_nyc", "home_nj", "home_both"]
      case "live":
        return [`need_${place ?? "nyc"}`]
      case "kind":
        return ["group", where]
      case "many":
        return [where]
      case "site":
        return ["manhattan", "brooklyn", "shore", "door"]
      case "addr":
        return ["inside"]
      case "ab1":
        return ["gear", "map_ab"]
      default:
        return []
    }
  }

  // ── The path they took. It mirrors the browser's history. ──────────────────
  let stack: Step[] = [first]
  let position = 0
  let queued: number | null = null

  function mark(index: number, replace = false) {
    // Keep the router's own state, or it reloads the page on Back.
    const state = { ...history.state, yad: index }
    if (replace) history.replaceState(state, "")
    else history.pushState(state, "")
  }
  function forward(step: Step, options?: Parameters<typeof scene.fly>[2]) {
    if (scene.busy()) return
    stack = [...stack.slice(0, position + 1), step]
    position += 1
    mark(position)
    show(step, options)
  }
  function back() {
    if (!scene.open() || sending) return
    if (position > 0 || history.length > 1) return history.back()
    // Opened in a tab of its own: there is nothing behind it but our homepage.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination
    window.location.assign("/")
  }
  function follow(index: number) {
    if (index === position) return
    const left = stack[position]
    const step = stack[index]
    if (left === "done" || !step) {
      // Leave the finished request behind with a full page load.
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.href = "/"
      return
    }
    if (step === "done") return
    position = index
    show(step, ABOUT[left] || ABOUT[step] ? { simple: true } : undefined)
  }
  /** Back was pressed mid-flight or while sending. Follow it now. */
  function settleQueue() {
    if (queued === null || scene.busy()) return
    const index = queued
    queued = null
    follow(index)
  }
  function show(step: Step, options?: Parameters<typeof scene.fly>[2]) {
    prepare[step]?.()
    root.querySelector(".s.on")?.classList.remove("in")
    root.classList.toggle("no-about", step === "land" || Boolean(ABOUT[step]))
    if (ABOUT[step]) {
      const before = stack[position - 1]
      const label = before === "land" ? "Back" : before === "done" ? "Close" : "Back to my class"
      all(".abk").forEach((button) => (button.textContent = label))
    }
    scene.fly(step, pictureFor(step), options)
  }

  const scene = createScene({
    root,
    first: { step: first, picture: pictureFor(first) },
    way: wayThrough,
    houseNumber: () =>
      field("line1")
        .value.trim()
        .match(/^[0-9]{1,5}[A-Za-z]?/)?.[0] ?? "",
    people: () => (answers.group ? PEOPLE[answers.group] : 1),
    onEnter(step) {
      const screen = $(`[data-s=${step}]`)
      all(".s").forEach((other) => other !== screen && other.classList.remove("on", "in"))
      screen.classList.add("on")
      screen.scrollTop = 0
      screen
        .querySelectorAll<HTMLElement>(".pn > :not(.op), .hd > *, .op > *")
        .forEach((item, i) => item.style.setProperty("--i", String(i)))
      void screen.offsetWidth
      screen.classList.add("in")
      screen.querySelector<HTMLElement>("h1, h2")?.focus({ preventScroll: true })
    },
    onRest(step) {
      scene.prefetch([...mayNeed(step), "academy"])
      settleQueue()
    },
  })

  function askWhere() {
    if (!picked) return forward("site")
    answers.location = picked
    picked = null
    forward(answers.location === "yours" ? "addr" : "form")
  }

  // ── Questions ──────────────────────────────────────────────────────────────
  function options<T extends string>(box: string, list: Option<T>[], current: T | null, choose: (value: T) => void) {
    const text = (tag: string, value: string) => Object.assign(document.createElement(tag), { textContent: value })
    const here = position
    let chosen = false
    $(box).replaceChildren(
      ...list.map((option) => {
        const button = document.createElement("button")
        button.type = "button"
        button.className = [option.quiet ? "q" : "", option.value === current ? "cur" : ""].join(" ").trim()
        if (option.value === current) button.setAttribute("aria-current", "true")
        const words = document.createElement("span")
        words.append(text("b", option.label))
        if (option.detail) words.append(text("small", option.detail))
        button.append(words)
        if (option.price || option.note) {
          const price = document.createElement("em")
          if (option.price) price.append(option.price)
          if (option.note) price.append(text("small", option.note))
          button.append(price)
        }
        button.addEventListener("click", (event) => {
          if (chosen || !scene.open()) return
          chosen = true
          const area = button.getBoundingClientRect()
          button.style.setProperty("--x", `${event.clientX ? event.clientX - area.left : area.width / 2}px`)
          button.style.setProperty("--y", `${event.clientY ? event.clientY - area.top : area.height / 2}px`)
          button.classList.add("hit")
          scene.soon(calm.matches ? 0 : 0.12, () => {
            // Back was pressed first.
            if (position === here && !scene.busy()) choose(option.value)
          })
        })
        return button
      }),
    )
  }

  const prepare: Partial<Record<Step, () => void>> = {
    place() {
      const at = answers.location ?? picked
      $("#yad-at").textContent = !at ? "" : at === "yours" ? "Training at your place" : `Training in ${YAD_LOCATION[at].name}`
      const list = (Object.keys(PLACE_LABEL) as YadPlace[]).map((value) => ({ value, label: PLACE_LABEL[value] }))
      options("#yad-place", list, answers.place, (place) => {
        if (answers.place !== place) Object.assign(answers, { lives: null, need: null, group: null })
        answers.place = place
        track("yad_place", { place })
        forward("live")
      })
    },
    live() {
      const { question, labels } = LIVES[answers.place!]
      $("[data-s=live] h2").textContent = question
      const list = yadLivesOptions(answers.place!).map((value) => ({ value, label: labels[value]! }))
      options("#yad-live", list, answers.lives, (lives) => {
        answers.lives = lives
        track("yad_home", { lives })
        forward("kind")
      })
    },
    kind() {
      const place = answers.place!
      const { first, renew } = NEEDS[place]
      options<YadNeed>(
        "#yad-kind",
        [
          { value: "first", ...first, price: usd(yadPriceCents(place, "first", "1")!), note: "for one" },
          {
            value: "renew",
            ...renew,
            price: usd(yadPriceCents(place, "renew", null)!),
            note: place === "both" ? "each" : undefined,
          },
          { value: "unsure", label: "Not sure, call me", quiet: true },
        ],
        answers.need,
        (need) => {
          answers.need = need
          if (need !== "first") answers.group = null
          track("yad_need", { need })
          if (need === "first") forward("many")
          else askWhere()
        },
      )
    },
    many() {
      const list = YAD_GROUPS.map((value) => {
        const cents = yadPriceCents(answers.place!, "first", value)
        return {
          value,
          label: YAD_GROUP_LABEL[value],
          price: cents === null ? undefined : usd(cents),
          note: cents === null ? "YAD will quote you" : value === "1" ? undefined : "each",
        }
      })
      options("#yad-many", list, answers.group, (group) => {
        answers.group = group
        track("yad_group", { group })
        askWhere()
      })
    },
    site() {
      const list = YAD_LOCATIONS.filter((value) => YAD_LOCATION[value].enabled).map((value) => ({
        value,
        label: YAD_LOCATION[value].name,
        detail: YAD_LOCATION[value].detail,
      }))
      options("#yad-site", list, answers.location, (location) => {
        answers.location = location
        if (location !== "yours") answers.address = null
        track("yad_location", { location })
        forward(location === "yours" ? "addr" : "form")
      })
    },
    form() {
      const { place, need, group, location, address } = answers
      const cents = yadPriceCents(place!, need!, group)
      $("#yad-class").textContent = yadClientClassLabel(place!, need!)
      const price = $("#yad-price")
      price.replaceChildren(cents === null ? "" : usd(cents))
      const note =
        cents === null
          ? need === "unsure"
            ? ""
            : "YAD will quote you"
          : (group && group !== "1") || (place === "both" && need === "renew")
            ? "each"
            : ""
      if (note) price.append(Object.assign(document.createElement("small"), { textContent: note }))
      const where = address?.line1 ?? (location === "yours" ? "Your place" : YAD_LOCATION[location!].name)
      $("#yad-summary").textContent = [group ? YAD_GROUP_LABEL[group] : "", where]
        .filter(Boolean)
        .map((line) => `${line}.`)
        .join(" ")
      $("#yad-details-error").replaceChildren()
      detailsForm.querySelectorAll("[aria-invalid]").forEach((input) => input.removeAttribute("aria-invalid"))
      track("yad_form_viewed", { need: need! })
    },
  }

  // ── Forms ──────────────────────────────────────────────────────────────────
  type Check = [input: HTMLElement, wrong: boolean, message: string]
  function valid(checks: Check[], error: HTMLElement): boolean {
    checks.forEach(([input, wrong]) => input.setAttribute("aria-invalid", String(wrong)))
    const first = checks.find(([, wrong]) => wrong)
    error.textContent = first?.[2] ?? ""
    first?.[0].focus()
    return !first
  }
  const putAwayKeyboard = () => (document.activeElement as HTMLElement | null)?.blur()

  field("line1").addEventListener("input", () => scene.refresh(), listen)
  addressForm.addEventListener(
    "submit",
    (event) => {
      event.preventDefault()
      if (scene.busy()) return
      const [line1, zip, city] = [field("line1"), field("zip"), field("city")]
      const ok = valid(
        [
          [line1, line1.value.trim().length < 4, "Add the street address."],
          [zip, !/^\d{5}$/.test(zip.value.trim()), "Add a 5-digit ZIP code."],
          [city, city.value.trim().length < 2, "Add the city."],
        ],
        $("#yad-address-error"),
      )
      if (!ok) return
      putAwayKeyboard()
      answers.address = {
        line1: line1.value.trim(),
        line2: field("line2").value.trim(),
        city: city.value.trim(),
        state: $<HTMLSelectElement>("#yad-state").value,
        zip: zip.value.trim(),
      }
      forward("form")
    },
    listen,
  )

  /** Where they came from. Campaign tags only, never the full address of the page. */
  function campaign(): Record<string, string> {
    const found: Record<string, string> = {}
    for (const [key, value] of new URLSearchParams(location.search)) {
      if (/^utm_(source|medium|campaign|term|content)$/.test(key)) found[key] = value.slice(0, 300)
    }
    try {
      const from = new URL(document.referrer)
      if (from.host !== location.host) found.referrer = from.host
    } catch {
      // No referrer.
    }
    return found
  }
  function failed(message: string) {
    const error = $("#yad-details-error")
    const call = Object.assign(document.createElement("a"), {
      href: `tel:${brand.contact.phone.replace(/\D/g, "")}`,
      textContent: `call ${brand.contact.phone}`,
    })
    error.replaceChildren(`${message} Try again or `, call, ".")
  }

  detailsForm.addEventListener(
    "submit",
    async (event) => {
      event.preventDefault()
      if (scene.busy() || sending) return
      const [name, email, mobile, consent] = [field("name"), field("email"), field("mobile"), field("consent")]
      const ok = valid(
        [
          [name, name.value.trim().length < 2, "Add your name."],
          [email, !/^\S+@\S+\.\S{2,}$/.test(email.value.trim()), "Check your email address."],
          [mobile, mobile.value.replace(/\D/g, "").length < 10, "Add a mobile number with area code."],
          [consent, !consent.checked, "Tick the box so we can share this with YAD."],
        ],
        $("#yad-details-error"),
      )
      const { place, lives, need, group, location: where, address } = answers
      if (!ok || !place || !lives || !need || !where || yadChoiceProblem({ place, lives, need, group })) return
      const send = detailsForm.querySelector<HTMLButtonElement>("button.gd")!
      sending = true
      send.setAttribute("aria-disabled", "true")
      send.textContent = "Sending…"
      const request = new AbortController()
      const tooLong = setTimeout(() => request.abort(), 20_000)
      life.signal.addEventListener("abort", () => request.abort(), { once: true })
      try {
        const response = await fetch(ENDPOINT, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          signal: request.signal,
          body: JSON.stringify({
            place,
            lives,
            need,
            group,
            location: where,
            address,
            name: name.value.trim(),
            email: email.value.trim(),
            mobile: mobile.value.trim(),
            consent: consent.checked,
            utm: campaign(),
            website: field("website").value,
          }),
        })
        if (!response.ok) {
          const problem = (await response.json().catch(() => null)) as { error?: string } | null
          failed(response.status === 500 ? "That didn’t send." : (problem?.error ?? "That didn’t send."))
          return
        }
        track("yad_submitted", { place, need, location: where })
        putAwayKeyboard()
        $("[data-s=done] h2").textContent = `You’re all set, ${name.value.trim().split(/\s+/)[0]}.`
        forward("done", { seconds: 1.5, done: () => scene.celebrate() })
      } catch {
        if (!life.signal.aborted) failed("That didn’t send.")
      } finally {
        clearTimeout(tooLong)
        sending = false
        send.removeAttribute("aria-disabled")
        send.textContent = "Send my request"
        settleQueue()
      }
    },
    listen,
  )

  // ── Buttons, Back, and About YAD ───────────────────────────────────────────
  $("[data-start]").addEventListener("click", () => forward("place"), listen)
  all("[data-back]").forEach((button) => button.addEventListener("click", back, listen))
  all("[data-about]").forEach((button) =>
    button.addEventListener(
      "click",
      () => {
        if (!scene.open() || sending) return
        scene.soon(0, () => {
          if (scene.busy() || ABOUT[scene.step()] || sending) return
          track("yad_about_opened", { from: scene.step() })
          forward("ab1", { simple: true })
        })
      },
      listen,
    ),
  )
  function openTab(step: Step) {
    if (!scene.open()) return
    scene.soon(0, () => {
      if (scene.busy() || step === scene.step() || !ABOUT[scene.step()]) return
      stack[position] = step
      show(step, { simple: true })
    })
  }
  all("[data-tab]").forEach((button) =>
    button.addEventListener("click", () => openTab(button.dataset.tab as Step), listen),
  )
  addEventListener(
    "keydown",
    (event) => {
      if (event.key === "Escape" && ABOUT[scene.step()]) back()
    },
    listen,
  )

  let touch: { x: number; y: number } | null = null
  root.addEventListener(
    "touchstart",
    (event) => {
      touch = ABOUT[scene.step()] ? { x: event.touches[0].clientX, y: event.touches[0].clientY } : null
    },
    { ...listen, passive: true },
  )
  root.addEventListener(
    "touchend",
    (event) => {
      if (!touch) return
      const dx = event.changedTouches[0].clientX - touch.x
      const dy = event.changedTouches[0].clientY - touch.y
      touch = null
      if (Math.abs(dx) < 48 || Math.abs(dy) > Math.abs(dx)) return
      const tabs: Step[] = ["ab1", "ab2", "ab3"]
      const step = tabs[tabs.indexOf(scene.step()) + (dx < 0 ? 1 : -1)]
      if (step) openTab(step)
    },
    { ...listen, passive: true },
  )

  mark(0, true)
  addEventListener(
    "popstate",
    (event) => {
      const index = typeof event.state?.yad === "number" ? event.state.yad : null
      if (index === null) return
      if (scene.busy() || sending) queued = index
      else follow(index)
    },
    listen,
  )

  const notice = $<HTMLDetailsElement>("details")
  notice.addEventListener(
    "toggle",
    () => {
      notice.closest(".s")!.classList.toggle("tall", notice.open)
      if (notice.open) notice.scrollIntoView({ block: "nearest" })
    },
    listen,
  )

  track("yad_viewed")
  if (first === "place") {
    prepare.place!()
    scene.measure()
  }
  scene.prefetch([...mayNeed(first), "academy"])
  root.dataset.ready = "true"

  return () => {
    life.abort()
    scene.destroy()
  }
}
