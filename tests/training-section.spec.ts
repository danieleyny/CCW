import { expect, test } from "@playwright/test"
import AxeBuilder from "@axe-core/playwright"
import path from "node:path"

const pages = ["/", "/V1", "/V2", "/V3", "/V4", "/instructors"]
const viewports = [
  { label: "mobile", width: 390, height: 844 },
  { label: "desktop", width: 1440, height: 900 },
]

const scheduledClass = {
  id: "00000000-0000-4000-8000-000000000010",
  slug: "preview-january-class",
  title: "January concealed-carry class",
  sessions: [{ date: "2027-01-16", start: "09:00", end: "18:00", label: "Saturday" }],
  locationPublic: "Manhattan",
  hoursCopy: "18 hours total",
  priceCents: 60000,
  capacity: 12,
  seatsLeft: 8,
  status: "open",
  nextAfter: null,
  instructorName: "Certified NYS instructor",
}

function isAllowedPreviewNoise(message: string) {
  return message.includes("vercel.live")
}

test.describe("training section", () => {
  for (const routePath of ["/", "/V2", "/instructors"]) {
    for (const viewport of viewports) {
      test(`${routePath} designed empty state stays contained and keeps the waitlist at ${viewport.label}`, async ({ page }) => {
        await page.route("**/api/training/next", async (route) => {
          await route.fulfill({ contentType: "application/json", body: JSON.stringify({ class: null }) })
        })
        await page.setViewportSize(viewport)
        await page.goto(routePath, { waitUntil: "networkidle" })

        const training = page.locator("#training")
        const card = page.locator("#training-form")
        await training.scrollIntoViewIfNeeded()
        await expect(training.getByText("Your next class, announced soon.")).toBeVisible()
        await expect(training.getByText("lining up the next session", { exact: false })).toBeVisible()
        await expect(training.getByText("TBA", { exact: true })).toHaveCount(3)
        await expect(training.getByText("The required NYS course")).toBeVisible()
        await expect(training.getByRole("link", { name: /start your application/i })).toHaveAttribute("href", "/eligibility")
        if (routePath !== "/instructors")         await expect(page.locator('a[href="#training"]').filter({ hasText: "Next class:" }).first()).toContainText("announced soon")

        const cardBox = await card.boundingBox()
        const mainBox = await card.locator('[data-empty="true"]').first().boundingBox()
        expect(cardBox).not.toBeNull()
        expect(mainBox).not.toBeNull()
        expect(mainBox!.y + mainBox!.height).toBeLessThanOrEqual(cardBox!.y + cardBox!.height + 2)

        await training.getByRole("button", { name: /get notified about the next class/i }).click()
        await expect(training.getByText("Get first notice.")).toBeVisible()
      })
    }
  }

  test("scheduled class keeps the normal booking state unchanged", async ({ page }) => {
    await page.route("**/api/training/next", async (route) => {
      await route.fulfill({ contentType: "application/json", body: JSON.stringify({ class: scheduledClass }) })
    })
    await page.setViewportSize({ width: 1440, height: 900 })
    await page.goto("/", { waitUntil: "networkidle" })

    const training = page.locator("#training")
    await training.scrollIntoViewIfNeeded()
    await expect(training.getByText("One day. One certificate.")).toBeVisible()
    await expect(training.getByText("JAN · SAT")).toBeVisible()
    await expect(training.getByText("lining up the next session", { exact: false })).toHaveCount(0)
    await expect(training.getByText("$600", { exact: true })).toBeVisible()
    await expect(training.getByRole("button", { name: /request my seat/i })).toBeEnabled()
    await expect(page.locator('a[href="#training"]').filter({ hasText: "Next class:" }).first()).toContainText("Jan 16")
  })

  for (const route of pages) {
    for (const viewport of viewports) {
      test(`${route} ticket is readable and contained at ${viewport.label}`, async ({ page }) => {
        const errors: string[] = []
        page.on("console", (message) => {
          if (message.type() === "error" && !isAllowedPreviewNoise(message.text())) errors.push(message.text())
        })
        page.on("pageerror", (error) => errors.push(error.message))
        await page.setViewportSize(viewport)
        await page.goto(route, { waitUntil: "networkidle" })
        const training = page.locator("#training")
        const card = page.locator("#training-form")
        await training.scrollIntoViewIfNeeded()
        await expect(card).toBeVisible()
        await expect(card.getByText("NYS CCW Licensing Class")).toBeVisible()

        const axe = await new AxeBuilder({ page }).include("#training").withRules(["color-contrast"]).analyze()
        expect(axe.violations, `${route} ${viewport.label} contrast`).toEqual([])

        const bleed = await card.evaluate((element) => {
          const cardBox = element.getBoundingClientRect()
          return [...element.querySelectorAll<HTMLElement>("*")]
            .filter((node) => !node.closest("[data-allow-overflow]"))
            .map((node) => ({ node: node.tagName, box: node.getBoundingClientRect() }))
            .filter(({ box }) => box.width > 0 && box.height > 0)
            .filter(({ box }) => box.left < cardBox.left - 2 || box.right > cardBox.right + 2 || box.top < cardBox.top - 2 || box.bottom > cardBox.bottom + 2)
        })
        expect(bleed, `${route} ${viewport.label} card bleed`).toEqual([])

        const text = await training.innerText()
        expect(text).not.toMatch(/\b(null|undefined|NaN)\b/i)
        expect(text).not.toMatch(/\b(1[3-9]|2[0-3])[–-]\d+\s?PM/)
        expect(errors, `${route} ${viewport.label} console errors`).toEqual([])
        await card.screenshot({ path: path.join("test-results", "training", `${route === "/" ? "home" : route.slice(1).toLowerCase()}-${viewport.label}-ticket.png`) })
      })
    }
  }

  for (const viewport of viewports) {
    test("seat request " + viewport.label, async ({page}) => {
      await page.setViewportSize(viewport)
      await page.addInitScript(()=>sessionStorage.setItem("glnyc_training_draft","legacy"))
      await page.route("**/api/training/next",r=>r.fulfill({json:{class:{...scheduledClass,priceCents:57500}}}))
      await page.route("**/api/training/register",r=>r.fulfill({json:{ok:true}}))
      await page.goto(viewport.label==="mobile"?"/instructors":"/")
      const card = page.locator("#training-form")
      await expect(card).toContainText("$575, paid directly to the training provider")
      expect(await page.evaluate(()=>sessionStorage.getItem("glnyc_training_draft"))).toBeNull()
      const request = card.getByRole("button",{name:"Request my seat"})
      await request.click()
      await expect(card.locator("input")).toHaveCount(5)
      for(const [label,value] of [["First name","Test"],["Last name","Name"],["Email","lead@example.test"],["Mobile","2125550100"]]) await card.getByLabel(label).fill(value)
      await request.click()
      await expect(card.getByRole("status")).toContainText("Request received.")
    })
  }
})
